const { getRedis } = require('../config/redis');
const logger = require('../utils/logger');
const OTP_EXPIRY = parseInt(process.env.OTP_EXPIRY_MINUTES || '5') * 60;
const MAX_ATTEMPTS = parseInt(process.env.OTP_MAX_ATTEMPTS || '3');
const RESEND_COOLDOWN = parseInt(process.env.OTP_RESEND_COOLDOWN_SECONDS || '60');
class OTPService {
  generateOTP() { return Math.floor(100000 + Math.random() * 900000).toString(); }
  otpKey(phone) { return `otp:${phone}`; }
  attemptsKey(phone) { return `otp_attempts:${phone}`; }
  cooldownKey(phone) { return `otp_cooldown:${phone}`; }
  blockKey(phone) { return `otp_block:${phone}`; }
  async sendOTP(phone) {
    const redis = getRedis();
    if (await redis.exists(this.blockKey(phone))) { const ttl = await redis.ttl(this.blockKey(phone)); return { success: false, error: 'TOO_MANY_ATTEMPTS', retryAfter: ttl }; }
    if (await redis.exists(this.cooldownKey(phone))) { const ttl = await redis.ttl(this.cooldownKey(phone)); return { success: false, error: 'RESEND_COOLDOWN', retryAfter: ttl }; }
    const otp = this.generateOTP(); const hashedOtp = await this.hashOTP(otp);
    await redis.set(this.otpKey(phone), hashedOtp, { EX: OTP_EXPIRY });
    await redis.set(this.cooldownKey(phone), '1', { EX: RESEND_COOLDOWN });
    await redis.del(this.attemptsKey(phone));
    await this.sendSMS(phone, otp);
    logger.info(`OTP sent to ${phone.slice(0, 6)}****`);
    return { success: true, expiresIn: OTP_EXPIRY };
  }
  async verifyOTP(phone, userOtp) {
    const redis = getRedis();
    if (await redis.exists(this.blockKey(phone))) { const ttl = await redis.ttl(this.blockKey(phone)); return { success: false, error: 'TOO_MANY_ATTEMPTS', retryAfter: ttl }; }
    const storedHash = await redis.get(this.otpKey(phone));
    if (!storedHash) return { success: false, error: 'OTP_EXPIRED_OR_NOT_SENT' };
    const isValid = await this.compareOTP(userOtp, storedHash);
    if (!isValid) {
      const attempts = await redis.incr(this.attemptsKey(phone));
      await redis.expire(this.attemptsKey(phone), OTP_EXPIRY);
      if (attempts >= MAX_ATTEMPTS) { await redis.set(this.blockKey(phone), '1', { EX: 1800 }); await redis.del(this.otpKey(phone)); await redis.del(this.attemptsKey(phone)); return { success: false, error: 'MAX_ATTEMPTS_REACHED', retryAfter: 1800 }; }
      return { success: false, error: 'INVALID_OTP', attemptsRemaining: MAX_ATTEMPTS - attempts };
    }
    await redis.del(this.otpKey(phone)); await redis.del(this.attemptsKey(phone)); await redis.del(this.cooldownKey(phone));
    return { success: true };
  }
  async hashOTP(otp) { const bcrypt = require('bcryptjs'); return bcrypt.hash(otp, 6); }
  async compareOTP(otp, hash) { const bcrypt = require('bcryptjs'); return bcrypt.compare(otp, hash); }
  async sendSMS(phone, otp) {
    if (process.env.NODE_ENV !== 'production') { logger.info(`[DEV] OTP for ${phone}: ${otp}`); return; }
    try { const twilio = require('twilio'); const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN); await client.messages.create({ body: `Your Nexus code: ${otp}. Expires in 5 minutes.`, from: process.env.TWILIO_PHONE_NUMBER, to: phone }); }
    catch (error) { logger.error('SMS send failed:', error); throw new Error('Failed to send OTP'); }
  }
}
module.exports = new OTPService();
