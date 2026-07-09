const { validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const User = require('../models/User');
const otpService = require('../services/otpService');
const { generateTokenPair, verifyRefreshToken, blacklistToken, isTokenBlacklisted, storeRefreshToken, getStoredRefreshToken, deleteRefreshToken } = require('../utils/jwt');
const logger = require('../utils/logger');

class AuthController {
  async sendOTP(req, res) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });
    const { phone } = req.body;
    try {
      const existingUser = await User.findOne({ phone }).select('isProfileComplete displayName');
      const result = await otpService.sendOTP(phone);
      if (!result.success) {
        const statusMap = { RESEND_COOLDOWN: 429, TOO_MANY_ATTEMPTS: 429 };
        return res.status(statusMap[result.error] || 400).json({ success: false, error: result.error, retryAfter: result.retryAfter, message: getErrorMessage(result.error) });
      }
      return res.json({ success: true, isNewUser: !existingUser, expiresIn: result.expiresIn, message: `Code sent to ${maskPhone(phone)}` });
    } catch (error) {
      logger.error('sendOTP error:', error);
      return res.status(500).json({ success: false, message: 'Failed to send OTP. Please try again.' });
    }
  }

  async verifyOTP(req, res) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });
    const { phone, otp, deviceId: clientDeviceId, deviceName, platform } = req.body;
    try {
      const result = await otpService.verifyOTP(phone, otp);
      if (!result.success) {
        const statusMap = { INVALID_OTP: 400, OTP_EXPIRED_OR_NOT_SENT: 400, MAX_ATTEMPTS_REACHED: 429, TOO_MANY_ATTEMPTS: 429 };
        return res.status(statusMap[result.error] || 400).json({ success: false, error: result.error, attemptsRemaining: result.attemptsRemaining, retryAfter: result.retryAfter, message: getErrorMessage(result.error) });
      }
      let user = await User.findOne({ phone });
      const isNewUser = !user;
      if (!user) { user = await User.create({ phone, phoneVerified: true }); logger.info(`New user: ${phone.slice(0,6)}****`); }
      else { user.phoneVerified = true; }
      const deviceId = clientDeviceId || uuidv4();
      const ipAddress = req.ip || req.connection.remoteAddress;
      const userAgent = req.headers['user-agent'] || '';
      const { accessToken, refreshToken, refreshJti } = generateTokenPair(user, deviceId);
      await storeRefreshToken(user._id.toString(), deviceId, refreshJti, refreshToken);
      const existingDevice = user.devices.find(d => d.deviceId === deviceId);
      if (existingDevice) { existingDevice.refreshToken = refreshJti; existingDevice.lastActive = new Date(); existingDevice.ipAddress = ipAddress; }
      else { user.addDevice({ deviceId, deviceName: deviceName || 'Unknown Device', platform: platform || 'web', refreshToken: refreshJti, ipAddress, userAgent }); }
      user.lastSeen = new Date();
      await user.save();
      return res.json({ success: true, isNewUser, needsProfileSetup: !user.isProfileComplete, accessToken, refreshToken, deviceId, user: sanitizeUser(user) });
    } catch (error) {
      logger.error('verifyOTP error:', error);
      return res.status(500).json({ success: false, message: 'Authentication failed. Please try again.' });
    }
  }

  async refreshToken(req, res) {
    const { refreshToken } = req.body;
    if (!refreshToken) return res.status(401).json({ success: false, message: 'Refresh token required' });
    try {
      const { valid, decoded, error } = verifyRefreshToken(refreshToken);
      if (!valid) return res.status(401).json({ success: false, message: 'Invalid or expired refresh token', error });
      const blacklisted = await isTokenBlacklisted(decoded.jti);
      if (blacklisted) return res.status(401).json({ success: false, message: 'Token has been revoked' });
      const stored = await getStoredRefreshToken(decoded.userId, decoded.deviceId);
      if (!stored || stored.jti !== decoded.jti) return res.status(401).json({ success: false, message: 'Token rotation detected. Please login again.' });
      const user = await User.findById(decoded.userId).select('-devices');
      if (!user || !user.isActive) return res.status(401).json({ success: false, message: 'User not found or deactivated' });
      const { accessToken, refreshToken: newRefreshToken, refreshJti: newRefreshJti } = generateTokenPair(user, decoded.deviceId);
      await blacklistToken(decoded.jti, decoded.exp - Math.floor(Date.now() / 1000));
      await storeRefreshToken(user._id.toString(), decoded.deviceId, newRefreshJti, newRefreshToken);
      const userDoc = await User.findById(decoded.userId);
      userDoc.updateDeviceActivity(decoded.deviceId);
      const device = userDoc.devices.find(d => d.deviceId === decoded.deviceId);
      if (device) device.refreshToken = newRefreshJti;
      await userDoc.save();
      return res.json({ success: true, accessToken, refreshToken: newRefreshToken });
    } catch (error) {
      logger.error('refreshToken error:', error);
      return res.status(500).json({ success: false, message: 'Token refresh failed' });
    }
  }

  async logout(req, res) {
    try {
      const { userId, deviceId, jti } = req.user;
      await blacklistToken(jti, 15 * 60);
      await deleteRefreshToken(userId, deviceId);
      const user = await User.findById(userId);
      if (user) { user.removeDevice(deviceId); user.isOnline = false; user.lastSeen = new Date(); await user.save(); }
      return res.json({ success: true, message: 'Logged out successfully' });
    } catch (error) {
      logger.error('logout error:', error);
      return res.status(500).json({ success: false, message: 'Logout failed' });
    }
  }

  async logoutAll(req, res) {
    try {
      const { userId, jti } = req.user;
      const user = await User.findById(userId);
      if (!user) return res.status(404).json({ success: false, message: 'User not found' });
      for (const device of user.devices) await deleteRefreshToken(userId, device.deviceId);
      await blacklistToken(jti, 15 * 60);
      user.removeAllDevices(); user.isOnline = false; user.lastSeen = new Date();
      await user.save();
      return res.json({ success: true, message: 'Logged out from all devices' });
    } catch (error) {
      logger.error('logoutAll error:', error);
      return res.status(500).json({ success: false, message: 'Logout failed' });
    }
  }

  async getSessions(req, res) {
    try {
      const user = await User.findById(req.user.userId);
      const sessions = user.devices.map(d => ({ deviceId: d.deviceId, deviceName: d.deviceName, platform: d.platform, lastActive: d.lastActive, ipAddress: maskIP(d.ipAddress), isCurrent: d.deviceId === req.user.deviceId }));
      return res.json({ success: true, sessions });
    } catch (error) {
      logger.error('getSessions error:', error);
      return res.status(500).json({ success: false, message: 'Failed to get sessions' });
    }
  }

  async revokeSession(req, res) {
    try {
      const { deviceId } = req.params;
      const { userId } = req.user;
      if (deviceId === req.user.deviceId) return res.status(400).json({ success: false, message: 'Use /logout to end current session' });
      await deleteRefreshToken(userId, deviceId);
      const user = await User.findById(userId);
      user.removeDevice(deviceId); await user.save();
      return res.json({ success: true, message: 'Session revoked' });
    } catch (error) {
      logger.error('revokeSession error:', error);
      return res.status(500).json({ success: false, message: 'Failed to revoke session' });
    }
  }

  async setupProfile(req, res) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });
    try {
      const { displayName, username, bio } = req.body;
      const { userId } = req.user;
      if (username) { const existing = await User.findOne({ username, _id: { $ne: userId } }); if (existing) return res.status(409).json({ success: false, message: 'Username already taken' }); }
      const user = await User.findByIdAndUpdate(userId, { displayName, username, bio, isProfileComplete: true }, { new: true, runValidators: true });
      return res.json({ success: true, user: sanitizeUser(user) });
    } catch (error) {
      logger.error('setupProfile error:', error);
      return res.status(500).json({ success: false, message: 'Profile setup failed' });
    }
  }
}

function sanitizeUser(user) { const obj = user.toObject(); delete obj.devices; delete obj.failedLoginAttempts; delete obj.lockUntil; return obj; }
function maskPhone(phone) { return phone.slice(0, 4) + '****' + phone.slice(-3); }
function maskIP(ip) { if (!ip) return 'Unknown'; const parts = ip.split('.'); if (parts.length === 4) return `${parts[0]}.${parts[1]}.*.*`; return ip.slice(0, 8) + '***'; }
function getErrorMessage(error) {
  const messages = { RESEND_COOLDOWN: 'Please wait before requesting another code', TOO_MANY_ATTEMPTS: 'Too many failed attempts. Please wait', INVALID_OTP: 'Invalid verification code', OTP_EXPIRED_OR_NOT_SENT: 'Code expired or not sent. Request a new one', MAX_ATTEMPTS_REACHED: 'Too many failed attempts. Account temporarily locked' };
  return messages[error] || 'Verification failed';
}

module.exports = new AuthController();
