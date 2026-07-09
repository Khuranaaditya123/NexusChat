const express = require('express');
const { body, param, query } = require('express-validator');
const { authenticate } = require('../middleware/auth');
const User = require('../models/User');
const logger = require('../utils/logger');

const router = express.Router();
router.use(authenticate);

// GET /users/me - Get current user profile
router.get('/me', async (req, res) => {
  try {
    const user = await User.findById(req.user.userId)
      .select('-devices -failedLoginAttempts -lockUntil')
      .populate('contacts.user', 'displayName username avatar avatarColor isOnline lastSeen phone');
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    return res.json({ success: true, user });
  } catch (e) {
    return res.status(500).json({ success: false, message: 'Failed to get profile' });
  }
});

// PUT /users/me - Update profile
router.put('/me',
  body('displayName').optional().trim().isLength({ min: 1, max: 50 }),
  body('username').optional().trim().isLength({ min: 3, max: 30 })
    .matches(/^[a-zA-Z0-9_\.]+$/),
  body('bio').optional().trim().isLength({ max: 200 }),
  async (req, res) => {
    try {
      const { displayName, username, bio } = req.body;
      const { userId } = req.user;

      if (username) {
        const existing = await User.findOne({ username, _id: { $ne: userId } });
        if (existing) return res.status(409).json({ success: false, message: 'Username taken' });
      }

      const user = await User.findByIdAndUpdate(
        userId,
        { ...(displayName && { displayName }), ...(username && { username }), ...(bio !== undefined && { bio }) },
        { new: true, runValidators: true }
      ).select('-devices -failedLoginAttempts -lockUntil');

      return res.json({ success: true, user });
    } catch (e) {
      return res.status(500).json({ success: false, message: 'Failed to update profile' });
    }
  }
);

// PUT /users/me/settings - Update privacy/notification settings
router.put('/me/settings', async (req, res) => {
  try {
    const { privacy, notifications, ai } = req.body;
    const update = {};
    if (privacy) update.privacySettings = privacy;
    if (notifications) update.notificationSettings = notifications;
    if (ai) update.aiSettings = ai;

    const user = await User.findByIdAndUpdate(req.user.userId, update, { new: true })
      .select('privacySettings notificationSettings aiSettings');
    return res.json({ success: true, user });
  } catch (e) {
    return res.status(500).json({ success: false, message: 'Failed to update settings' });
  }
});

// GET /users/search?q=term - Search users by username or phone
router.get('/search',
  query('q').trim().isLength({ min: 2 }),
  async (req, res) => {
    try {
      const { q } = req.query;
      const { userId } = req.user;

      const users = await User.find({
        _id: { $ne: userId },
        isActive: true,
        $or: [
          { username: { $regex: q, $options: 'i' } },
          { displayName: { $regex: q, $options: 'i' } },
          { phone: q.startsWith('+') ? q : undefined },
        ].filter(Boolean),
      })
        .select('displayName username avatar avatarColor phone isOnline lastSeen bio')
        .limit(20);

      return res.json({ success: true, users });
    } catch (e) {
      return res.status(500).json({ success: false, message: 'Search failed' });
    }
  }
);

// GET /users/:id - Get user public profile
router.get('/:id', param('id').isMongoId(), async (req, res) => {
  try {
    const user = await User.findById(req.params.id)
      .select('displayName username avatar avatarColor bio isOnline lastSeen privacySettings');
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    // Apply privacy filters
    const profile = {
      _id: user._id,
      displayName: user.displayName,
      username: user.username,
      avatar: user.avatar,
      avatarColor: user.avatarColor,
    };

    const privacy = user.privacySettings;
    const currentUser = await User.findById(req.user.userId);
    const isContact = currentUser.contacts.some(c => c.user.toString() === req.params.id);
    const canSeeLastSeen = privacy.lastSeenVisibility === 'everyone' ||
      (privacy.lastSeenVisibility === 'contacts' && isContact);
    const canSeeBio = privacy.aboutVisibility === 'everyone' ||
      (privacy.aboutVisibility === 'contacts' && isContact);

    if (canSeeLastSeen) {
      profile.isOnline = user.isOnline;
      profile.lastSeen = user.lastSeen;
    }
    if (canSeeBio) profile.bio = user.bio;

    return res.json({ success: true, user: profile });
  } catch (e) {
    return res.status(500).json({ success: false, message: 'Failed to get user' });
  }
});

// POST /users/contacts/sync - Match phone contacts against registered users
// Body: { phones: ["+15551234567", ...] } - raw numbers from the device's contact list
router.post('/contacts/sync',
  body('phones').isArray({ min: 1, max: 2000 }),
  async (req, res) => {
    try {
      const { userId } = req.user;
      const rawPhones = req.body.phones;

      // Normalize to E.164-ish: keep leading + and digits only
      const normalized = [...new Set(
        rawPhones
          .map((p) => String(p).replace(/[^\d+]/g, ''))
          .filter((p) => p.length >= 8)
      )];

      if (normalized.length === 0) {
        return res.json({ success: true, matched: [] });
      }

      const matchedUsers = await User.find({
        phone: { $in: normalized },
        _id: { $ne: userId },
        isActive: true,
      }).select('displayName username avatar avatarColor phone isOnline lastSeen');

      const user = await User.findById(userId);
      let added = 0;
      for (const match of matchedUsers) {
        const already = user.contacts.some((c) => c.user.toString() === match._id.toString());
        if (!already) {
          user.contacts.push({ user: match._id });
          added += 1;
        }
      }
      if (added > 0) await user.save();

      return res.json({ success: true, matched: matchedUsers, addedCount: added });
    } catch (e) {
      logger.error('contacts sync error:', e);
      return res.status(500).json({ success: false, message: 'Failed to sync contacts' });
    }
  }
);

// POST /users/contacts - Add contact
router.post('/contacts',
  body('userId').isMongoId(),
  body('nickname').optional().trim().isLength({ max: 30 }),
  async (req, res) => {
    try {
      const { userId: contactId, nickname } = req.body;
      const { userId } = req.user;

      if (contactId === userId) {
        return res.status(400).json({ success: false, message: 'Cannot add yourself' });
      }

      const targetUser = await User.findById(contactId).select('_id displayName');
      if (!targetUser) return res.status(404).json({ success: false, message: 'User not found' });

      const user = await User.findById(userId);
      const alreadyContact = user.contacts.some(c => c.user.toString() === contactId);

      if (!alreadyContact) {
        user.contacts.push({ user: contactId, nickname });
        await user.save();
      }

      return res.json({ success: true, contact: targetUser });
    } catch (e) {
      return res.status(500).json({ success: false, message: 'Failed to add contact' });
    }
  }
);

// POST /users/block/:id - Block a user
router.post('/block/:id', param('id').isMongoId(), async (req, res) => {
  try {
    const user = await User.findById(req.user.userId);
    if (!user.blockedUsers.includes(req.params.id)) {
      user.blockedUsers.push(req.params.id);
      await user.save();
    }
    return res.json({ success: true });
  } catch (e) {
    return res.status(500).json({ success: false, message: 'Failed to block user' });
  }
});

// DELETE /users/block/:id - Unblock a user
router.delete('/block/:id', param('id').isMongoId(), async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user.userId, {
      $pull: { blockedUsers: req.params.id },
    });
    return res.json({ success: true });
  } catch (e) {
    return res.status(500).json({ success: false, message: 'Failed to unblock user' });
  }
});

module.exports = router;
