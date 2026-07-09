const { validationResult } = require('express-validator');
const Conversation = require('../models/Conversation');
const User = require('../models/User');
const Message = require('../models/Message');
const logger = require('../utils/logger');

class ConversationController {
  async getConversations(req, res) {
    try {
      const { userId } = req.user;
      const { limit = 30, skip = 0 } = req.query;
      const conversations = await Conversation.find({ 'participants': { $elemMatch: { user: userId, isActive: true } }, isActive: true })
        .populate('participants.user', 'displayName username avatar avatarColor isOnline lastSeen phone')
        .populate('lastMessage.sender', 'displayName')
        .sort({ 'lastMessage.timestamp': -1, updatedAt: -1 })
        .skip(parseInt(skip)).limit(Math.min(parseInt(limit), 50)).lean();
      const conversationsWithUnread = await Promise.all(conversations.map(async (conv) => {
        const participant = conv.participants.find(p => p.user._id.toString() === userId);
        let unreadCount = 0;
        if (participant && participant.lastReadMessage) {
          unreadCount = await Message.countDocuments({ conversation: conv._id, _id: { $gt: participant.lastReadMessage }, sender: { $ne: userId }, isDeletedForEveryone: false });
        } else {
          unreadCount = await Message.countDocuments({ conversation: conv._id, sender: { $ne: userId }, isDeletedForEveryone: false });
        }
        return { ...conv, unreadCount };
      }));
      return res.json({ success: true, conversations: conversationsWithUnread });
    } catch (error) {
      logger.error('getConversations error:', error);
      return res.status(500).json({ success: false, message: 'Failed to get conversations' });
    }
  }

  async startDirect(req, res) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });
    try {
      const { targetUserId } = req.body;
      const { userId } = req.user;
      if (targetUserId === userId) return res.status(400).json({ success: false, message: 'Cannot start conversation with yourself' });
      const targetUser = await User.findById(targetUserId).select('displayName username avatar blockedUsers');
      if (!targetUser) return res.status(404).json({ success: false, message: 'User not found' });
      const currentUser = await User.findById(userId);
      if (currentUser.isBlocked(targetUserId) || targetUser.isBlocked(userId)) return res.status(403).json({ success: false, message: 'Cannot start conversation' });
      const isContact = currentUser.contacts.some(c => c.user.toString() === targetUserId);
      if (!isContact) return res.status(403).json({ success: false, message: 'You can only message people saved in your contacts. Sync your contacts first.' });
      const { conversation, isNew } = await Conversation.findOrCreateDirect(userId, targetUserId);
      const populated = await conversation.populate([{ path: 'participants.user', select: 'displayName username avatar avatarColor isOnline lastSeen phone' }]);
      if (isNew) { const io = req.app.get('io'); if (io) io.to(`user:${targetUserId}`).emit('conversation:new', { conversation: populated }); }
      return res.status(isNew ? 201 : 200).json({ success: true, conversation: populated, isNew });
    } catch (error) {
      logger.error('startDirect error:', error);
      return res.status(500).json({ success: false, message: 'Failed to start conversation' });
    }
  }

  async createGroup(req, res) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });
    try {
      const { name, description, participantIds } = req.body;
      const { userId } = req.user;
      const uniqueIds = [...new Set([userId, ...participantIds])];
      if (uniqueIds.length < 2) return res.status(400).json({ success: false, message: 'Group needs at least 2 members' });
      if (uniqueIds.length > 256) return res.status(400).json({ success: false, message: 'Maximum 256 members allowed' });
      const participants = uniqueIds.map(uid => ({ user: uid, role: uid === userId ? 'admin' : 'member' }));
      const conversation = await Conversation.create({ type: 'group', name, description, participants, createdBy: userId });
      await Message.create({ conversation: conversation._id, sender: userId, type: 'system', content: `Group "${name}" created`, systemEventType: 'group_created' });
      const populated = await conversation.populate([{ path: 'participants.user', select: 'displayName username avatar avatarColor isOnline' }]);
      const io = req.app.get('io');
      if (io) { for (const uid of uniqueIds) { if (uid !== userId) io.to(`user:${uid}`).emit('conversation:new', { conversation: populated }); } }
      return res.status(201).json({ success: true, conversation: populated });
    } catch (error) {
      logger.error('createGroup error:', error);
      return res.status(500).json({ success: false, message: 'Failed to create group' });
    }
  }

  async getConversation(req, res) {
    try {
      const { id } = req.params;
      const { userId } = req.user;
      const conversation = await Conversation.findById(id).populate('participants.user', 'displayName username avatar avatarColor isOnline lastSeen phone bio').populate('pinnedMessages');
      if (!conversation || !conversation.isParticipant(userId)) return res.status(403).json({ success: false, message: 'Access denied' });
      return res.json({ success: true, conversation });
    } catch (error) {
      logger.error('getConversation error:', error);
      return res.status(500).json({ success: false, message: 'Failed to get conversation' });
    }
  }

  async addMembers(req, res) {
    try {
      const { id } = req.params;
      const { userIds } = req.body;
      const { userId } = req.user;
      const conversation = await Conversation.findById(id);
      if (!conversation || conversation.type !== 'group') return res.status(404).json({ success: false, message: 'Group not found' });
      const userRole = conversation.getUserRole(userId);
      if (!userRole || (conversation.settings.onlyAdminsCanAddMembers && userRole === 'member')) return res.status(403).json({ success: false, message: 'Insufficient permissions' });
      const newMembers = [];
      for (const uid of userIds) { if (!conversation.isParticipant(uid)) { conversation.participants.push({ user: uid, role: 'member' }); newMembers.push(uid); } }
      await conversation.save();
      await conversation.populate('participants.user', 'displayName username avatar avatarColor');
      const io = req.app.get('io');
      if (io) { io.to(id).emit('group:members:updated', { conversationId: id, participants: conversation.participants }); for (const uid of newMembers) io.to(`user:${uid}`).emit('conversation:new', { conversation }); }
      return res.json({ success: true, conversation });
    } catch (error) {
      logger.error('addMembers error:', error);
      return res.status(500).json({ success: false, message: 'Failed to add members' });
    }
  }

  async removeMember(req, res) {
    try {
      const { id, memberId } = req.params;
      const { userId } = req.user;
      const conversation = await Conversation.findById(id);
      if (!conversation || conversation.type !== 'group') return res.status(404).json({ success: false, message: 'Group not found' });
      const userRole = conversation.getUserRole(userId);
      const isSelf = memberId === userId;
      if (!isSelf && userRole !== 'admin') return res.status(403).json({ success: false, message: 'Only admins can remove members' });
      const memberParticipant = conversation.participants.find(p => p.user.toString() === memberId && p.isActive);
      if (!memberParticipant) return res.status(404).json({ success: false, message: 'Member not found' });
      memberParticipant.isActive = false; memberParticipant.leftAt = new Date();
      await conversation.save();
      const io = req.app.get('io');
      if (io) { io.to(id).emit('group:member:removed', { conversationId: id, memberId, removedBy: userId }); io.to(`user:${memberId}`).emit('conversation:left', { conversationId: id }); }
      return res.json({ success: true });
    } catch (error) {
      logger.error('removeMember error:', error);
      return res.status(500).json({ success: false, message: 'Failed to remove member' });
    }
  }

  async searchMessages(req, res) {
    try {
      const { id } = req.params;
      const { q, limit = 20 } = req.query;
      const { userId } = req.user;
      const conversation = await Conversation.findById(id);
      if (!conversation || !conversation.isParticipant(userId)) return res.status(403).json({ success: false, message: 'Access denied' });
      const messages = await Message.find({ conversation: id, content: { $regex: q, $options: 'i' }, isDeletedForEveryone: false, deletedFor: { $ne: userId } })
        .sort({ createdAt: -1 }).limit(parseInt(limit)).populate('sender', 'displayName avatar avatarColor');
      return res.json({ success: true, messages });
    } catch (error) {
      logger.error('searchMessages error:', error);
      return res.status(500).json({ success: false, message: 'Search failed' });
    }
  }
}

module.exports = new ConversationController();
