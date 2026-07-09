const express = require('express');
const { body, param, query } = require('express-validator');
const conversationController = require('../controllers/conversationController');
const messageController = require('../controllers/messageController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Conversations
router.get('/', conversationController.getConversations);
router.get('/:id', param('id').isMongoId(), conversationController.getConversation);

router.post('/direct',
  body('targetUserId').isMongoId().withMessage('Valid user ID required'),
  conversationController.startDirect
);

router.post('/group',
  body('name').trim().isLength({ min: 1, max: 100 }).withMessage('Group name required'),
  body('participantIds').isArray({ min: 1 }).withMessage('At least one participant required'),
  body('participantIds.*').isMongoId(),
  conversationController.createGroup
);

router.post('/:id/members',
  param('id').isMongoId(),
  body('userIds').isArray({ min: 1 }),
  body('userIds.*').isMongoId(),
  conversationController.addMembers
);

router.delete('/:id/members/:memberId',
  param('id').isMongoId(),
  param('memberId').isMongoId(),
  conversationController.removeMember
);

router.get('/:id/search',
  param('id').isMongoId(),
  query('q').trim().isLength({ min: 1 }),
  conversationController.searchMessages
);

// Messages
router.get('/:id/messages',
  param('id').isMongoId(),
  messageController.getMessages
);

router.post('/:id/messages',
  param('id').isMongoId(),
  body('content').if(body('type').equals('text')).trim().isLength({ min: 1, max: 10000 }),
  body('type').optional().isIn(['text', 'image', 'video', 'audio', 'file', 'voice', 'location', 'sticker']),
  messageController.sendMessage
);

module.exports = router;
