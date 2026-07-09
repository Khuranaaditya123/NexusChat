const express = require('express');
const { body } = require('express-validator');
const rateLimit = require('express-rate-limit');
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// Strict rate limit for OTP endpoints
const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 5,
  message: { success: false, message: 'Too many OTP requests. Try again in 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { success: false, message: 'Too many requests. Please try again later.' },
});

// Validation rules
const phoneValidation = body('phone')
  .trim()
  .matches(/^\+[1-9]\d{7,14}$/)
  .withMessage('Valid E.164 phone number required (e.g. +14155552671)');

const otpValidation = body('otp')
  .trim()
  .isLength({ min: 6, max: 6 })
  .isNumeric()
  .withMessage('OTP must be a 6-digit number');

// Routes
router.post('/send-otp', otpLimiter, phoneValidation, authController.sendOTP);

router.post('/verify-otp', otpLimiter,
  phoneValidation,
  otpValidation,
  body('deviceName').optional().trim().isLength({ max: 100 }),
  body('platform').optional().isIn(['web', 'ios', 'android', 'desktop']),
  authController.verifyOTP
);

router.post('/refresh', authLimiter,
  body('refreshToken').notEmpty().withMessage('Refresh token required'),
  authController.refreshToken
);

router.post('/logout', authenticate, authController.logout);
router.post('/logout-all', authenticate, authController.logoutAll);
router.get('/sessions', authenticate, authController.getSessions);
router.delete('/sessions/:deviceId', authenticate, authController.revokeSession);

router.put('/setup-profile', authenticate,
  body('displayName').trim().isLength({ min: 1, max: 50 }).withMessage('Display name required (max 50 chars)'),
  body('username').optional().trim().isLength({ min: 3, max: 30 })
    .matches(/^[a-zA-Z0-9_\.]+$/).withMessage('Username: letters, numbers, dots, underscores only'),
  body('bio').optional().trim().isLength({ max: 200 }),
  authController.setupProfile
);

module.exports = router;
