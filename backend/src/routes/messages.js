const express = require('express');
const { body, param } = require('express-validator');
const messageController = require('../controllers/messageController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.post('/:id/react',
  param('id').isMongoId(),
  body('emoji').trim().isLength({ min: 1, max: 10 }),
  messageController.reactToMessage
);

router.put('/:id',
  param('id').isMongoId(),
  body('content').trim().isLength({ min: 1, max: 10000 }),
  messageController.editMessage
);

router.delete('/:id',
  param('id').isMongoId(),
  messageController.deleteMessage
);

module.exports = router;
