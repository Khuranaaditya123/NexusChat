const { verifyAccessToken, isTokenBlacklisted } = require('../utils/jwt');
const User = require('../models/User');
const logger = require('../utils/logger');

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Access token required', code: 'TOKEN_MISSING' });
    }
    const token = authHeader.split(' ')[1];
    const { valid, decoded, error } = verifyAccessToken(token);
    if (!valid) {
      const isExpired = error && error.includes('expired');
      return res.status(401).json({ success: false, message: isExpired ? 'Access token expired' : 'Invalid access token', code: isExpired ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID' });
    }
    const blacklisted = await isTokenBlacklisted(decoded.jti);
    if (blacklisted) return res.status(401).json({ success: false, message: 'Token has been revoked', code: 'TOKEN_REVOKED' });
    const user = await User.findById(decoded.userId).select('isActive isBanned phoneVerified');
    if (!user) return res.status(401).json({ success: false, message: 'User not found', code: 'USER_NOT_FOUND' });
    if (!user.isActive || user.isBanned) return res.status(403).json({ success: false, message: 'Account suspended', code: 'ACCOUNT_SUSPENDED' });
    req.user = { userId: decoded.userId, phone: decoded.phone, deviceId: decoded.deviceId, jti: decoded.jti };
    next();
  } catch (error) {
    logger.error('Auth middleware error:', error);
    return res.status(500).json({ success: false, message: 'Authentication error' });
  }
};

const authenticateSocket = async (socket, next) => {
  try {
    const token = socket.handshake.auth && socket.handshake.auth.token
      || (socket.handshake.headers && socket.handshake.headers.authorization && socket.handshake.headers.authorization.split(' ')[1]);
    if (!token) return next(new Error('Authentication required'));
    const { valid, decoded } = verifyAccessToken(token);
    if (!valid) return next(new Error('Invalid token'));
    const blacklisted = await isTokenBlacklisted(decoded.jti);
    if (blacklisted) return next(new Error('Token revoked'));
    const user = await User.findById(decoded.userId).select('displayName username avatar avatarColor phone isActive');
    if (!user || !user.isActive) return next(new Error('User not found'));
    socket.userId = decoded.userId;
    socket.deviceId = decoded.deviceId;
    socket.user = user;
    next();
  } catch (error) {
    logger.error('Socket auth error:', error);
    next(new Error('Authentication failed'));
  }
};

module.exports = { authenticate, authenticateSocket };
