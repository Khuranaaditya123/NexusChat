const { validationResult } = require('express-validator');
const Message = require('../models/Message');
const Conversation = require('../models/Conversation');
const logger = require('../utils/logger');

class MessageController {
  async getMessages(req, res) {
    try {
      const { id: conversationId } = req.params;
      const { before, limit = 50 } = req.query;
      const { userId } = req.user;
      const conversation = await Conversation.findById(conversationId);
      if (!conversation || !conversation.isParticipant(userId)) return res.status(403).json({ success: false, message: 'Access denied' });
      const query = { conversation: conversationId, isDeletedForEveryone: false, deletedFor: { $ne: userId } };
      if (before) { const beforeMsg = await Message.findById(before); if (beforeMsg) query.createdAt = { $lt: beforeMsg.createdAt }; }
      const messages = await Message.find(query).sort({ createdAt: -1 }).limit(Math.min(parseInt(limit), 100))
        .populate('sender', 'displayName username avatar avatarColor').populate('replyTo', 'content type sender').lean();
      const unreadIds = messages.filter(m => m.sender._id.toString() !== userId && !(m.readBy || []).some(r => r.user.toString() === userId)).map(m => m._id);
      if (unreadIds.length > 0) {
        await Message.updateMany({ _id: { $in: unreadIds } }, { $addToSet: { readBy: { user: userId, readAt: new Date() } } });
        const io = req.app.get('io');
        if (io) io.to(conversationId).emit('messages:read', { conversationId, messageIds: unreadIds.map(id => id.toString()), readBy: userId, readAt: new Date() });
      }
      return res.json({ success: true, messages: messages.reverse(), hasMore: messages.length === parseInt(limit) });
    } catch (error) {
      logger.error('getMessages error:', error);
      return res.status(500).json({ success: false, message: 'Failed to get messages' });
    }
  }

  async sendMessage(req, res) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });
    try {
      const { id: conversationId } = req.params;
      const { content, type = 'text', replyTo, location, poll, attachments } = req.body;
      const { userId } = req.user;
      const conversation = await Conversation.findById(conversationId).populate('participants.user', '_id');
      if (!conversation || !conversation.isParticipant(userId)) return res.status(403).json({ success: false, message: 'Access denied' });
      if (conversation.type === 'group' && conversation.settings.onlyAdminsCanSend && conversation.getUserRole(userId) === 'member')
        return res.status(403).json({ success: false, message: 'Only admins can send messages in this group' });
      let replyToSnapshot;
      if (replyTo) { const replyMsg = await Message.findById(replyTo).populate('sender', 'displayName'); if (replyMsg) replyToSnapshot = { sender: replyMsg.sender.displayName, content: replyMsg.content && replyMsg.content.slice(0, 100), type: replyMsg.type }; }
      const message = await Message.create({ conversation: conversationId, sender: userId, type, content, replyTo, replyToSnapshot, location, poll, attachments: Array.isArray(attachments) ? attachments : [] });
      await message.populate('sender', 'displayName username avatar avatarColor');
      await Conversation.findByIdAndUpdate(conversationId, { lastMessage: { message: message._id, content: type === 'text' ? content : `[${type}]`, type, sender: userId, senderName: message.sender.displayName, timestamp: message.createdAt }, $inc: { messageCount: 1 }, updatedAt: new Date() });
      const io = req.app.get('io');
      if (io) {
        io.to(conversationId).emit('message:new', { message, conversationId });
        const activeParticipants = conversation.getActiveParticipants();
        for (const participant of activeParticipants) {
          if (participant.user._id.toString() !== userId) io.to(`user:${participant.user._id}`).emit('conversation:updated', { conversationId, lastMessage: message });
        }
      }
      return res.status(201).json({ success: true, message });
    } catch (error) {
      logger.error('sendMessage error:', error);
      return res.status(500).json({ success: false, message: 'Failed to send message' });
    }
  }

  async reactToMessage(req, res) {
    try {
      const { id: messageId } = req.params;
      const { emoji } = req.body;
      const { userId } = req.user;
      const message = await Message.findById(messageId);
      if (!message) return res.status(404).json({ success: false, message: 'Message not found' });
      const reactionIndex = message.reactions.findIndex(r => r.emoji === emoji);
      let action;
      if (reactionIndex > -1) {
        const userIndex = message.reactions[reactionIndex].users.findIndex(u => u.toString() === userId);
        if (userIndex > -1) { message.reactions[reactionIndex].users.splice(userIndex, 1); if (message.reactions[reactionIndex].users.length === 0) message.reactions.splice(reactionIndex, 1); action = 'removed'; }
        else { message.reactions[reactionIndex].users.push(userId); action = 'added'; }
      } else { message.reactions.push({ emoji, users: [userId] }); action = 'added'; }
      await message.save();
      const io = req.app.get('io');
      if (io) io.to(message.conversation.toString()).emit('message:reaction', { messageId, reactions: message.reactions, userId, emoji, action });
      return res.json({ success: true, reactions: message.reactions, action });
    } catch (error) {
      logger.error('reactToMessage error:', error);
      return res.status(500).json({ success: false, message: 'Failed to react to message' });
    }
  }

  async editMessage(req, res) {
    try {
      const { id: messageId } = req.params;
      const { content } = req.body;
      const { userId } = req.user;
      const message = await Message.findOne({ _id: messageId, sender: userId, type: 'text', isDeletedForEveryone: false });
      if (!message) return res.status(404).json({ success: false, message: 'Message not found or cannot be edited' });
      const hoursSince = (Date.now() - message.createdAt) / (1000 * 60 * 60);
      if (hoursSince > 24) return res.status(400).json({ success: false, message: 'Cannot edit messages older than 24 hours' });
      message.editHistory.push({ content: message.content }); message.content = content; message.isEdited = true; message.editedAt = new Date();
      await message.save();
      const io = req.app.get('io');
      if (io) io.to(message.conversation.toString()).emit('message:edited', { messageId, content, isEdited: true, editedAt: message.editedAt });
      return res.json({ success: true, message });
    } catch (error) {
      logger.error('editMessage error:', error);
      return res.status(500).json({ success: false, message: 'Failed to edit message' });
    }
  }

  async deleteMessage(req, res) {
    try {
      const { id: messageId } = req.params;
      const { forEveryone = false } = req.body;
      const { userId } = req.user;
      const message = await Message.findById(messageId);
      if (!message) return res.status(404).json({ success: false, message: 'Message not found' });
      const isSender = message.sender.toString() === userId;
      if (forEveryone && isSender) { message.isDeletedForEveryone = true; message.content = ''; message.attachments = []; message.deletedAt = new Date(); }
      else { if (!message.deletedFor.includes(userId)) message.deletedFor.push(userId); }
      await message.save();
      if (forEveryone && isSender) { const io = req.app.get('io'); if (io) io.to(message.conversation.toString()).emit('message:deleted', { messageId, deletedForEveryone: true }); }
      return res.json({ success: true });
    } catch (error) {
      logger.error('deleteMessage error:', error);
      return res.status(500).json({ success: false, message: 'Failed to delete message' });
    }
  }
}

module.exports = new MessageController();
