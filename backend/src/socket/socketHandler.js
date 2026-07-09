const { authenticateSocket } = require('../middleware/auth');
const User = require('../models/User');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Call = require('../models/Call');
const logger = require('../utils/logger');

const onlineUsers = new Map();

const initializeSocket = (io) => {
  io.use(authenticateSocket);

  io.on('connection', async (socket) => {
    const userId = socket.userId;
    const user = socket.user;
    logger.info(`Socket connected: ${userId} (${socket.id})`);

    if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set());
    onlineUsers.get(userId).add(socket.id);
    await User.findByIdAndUpdate(userId, { isOnline: true, lastSeen: new Date() });
    socket.join(`user:${userId}`);

    const conversations = await Conversation.find({ 'participants': { $elemMatch: { user: userId, isActive: true } }, isActive: true }).select('_id');
    for (const conv of conversations) socket.join(conv._id.toString());

    broadcastPresence(io, userId, true, onlineUsers);

    socket.on('typing:start', ({ conversationId }) => {
      socket.to(conversationId).emit('typing:start', { conversationId, userId, user: { displayName: user.displayName, avatar: user.avatar, avatarColor: user.avatarColor } });
    });
    socket.on('typing:stop', ({ conversationId }) => {
      socket.to(conversationId).emit('typing:stop', { conversationId, userId });
    });

    socket.on('message:send', async ({ conversationId, content, type, replyTo, tempId }, callback) => {
      try {
        const conversation = await Conversation.findById(conversationId);
        if (!conversation || !conversation.isParticipant(userId)) return callback && callback({ error: 'Access denied' });
        let replyToSnapshot;
        if (replyTo) { const replyMsg = await Message.findById(replyTo).populate('sender', 'displayName'); if (replyMsg) replyToSnapshot = { sender: replyMsg.sender.displayName, content: replyMsg.content && replyMsg.content.slice(0, 100), type: replyMsg.type }; }
        const message = await Message.create({ conversation: conversationId, sender: userId, type: type || 'text', content, replyTo, replyToSnapshot });
        await message.populate('sender', 'displayName username avatar avatarColor');
        await Conversation.findByIdAndUpdate(conversationId, { lastMessage: { message: message._id, content: type === 'text' ? content : `[${type}]`, type: type || 'text', sender: userId, senderName: user.displayName, timestamp: message.createdAt }, updatedAt: new Date() });
        io.to(conversationId).emit('message:new', { message, conversationId, tempId });
        const activeParticipants = conversation.getActiveParticipants();
        for (const p of activeParticipants) { const uid = p.user.toString(); if (uid !== userId) io.to(`user:${uid}`).emit('conversation:updated', { conversationId, lastMessage: message }); }
        callback && callback({ success: true, messageId: message._id });
      } catch (error) {
        logger.error('Socket message:send error:', error);
        callback && callback({ error: 'Failed to send message' });
      }
    });

    socket.on('message:read', async ({ conversationId, messageIds }) => {
      try {
        await Message.updateMany({ _id: { $in: messageIds }, conversation: conversationId, 'readBy.user': { $ne: userId } }, { $push: { readBy: { user: userId, readAt: new Date() } } });
        await Conversation.updateOne({ _id: conversationId, 'participants.user': userId }, { $set: { 'participants.$.lastReadMessage': messageIds[messageIds.length - 1], 'participants.$.lastReadAt': new Date() } });
        socket.to(conversationId).emit('messages:read', { conversationId, messageIds, readBy: userId, readAt: new Date() });
      } catch (error) { logger.error('Socket message:read error:', error); }
    });

    socket.on('message:react', async ({ messageId, emoji }, callback) => {
      try {
        const message = await Message.findById(messageId);
        if (!message) return callback && callback({ error: 'Message not found' });
        const reactionIndex = message.reactions.findIndex(r => r.emoji === emoji);
        let action;
        if (reactionIndex > -1) {
          const userIndex = message.reactions[reactionIndex].users.findIndex(u => u.toString() === userId);
          if (userIndex > -1) { message.reactions[reactionIndex].users.splice(userIndex, 1); if (message.reactions[reactionIndex].users.length === 0) message.reactions.splice(reactionIndex, 1); action = 'removed'; }
          else { message.reactions[reactionIndex].users.push(userId); action = 'added'; }
        } else { message.reactions.push({ emoji, users: [userId] }); action = 'added'; }
        await message.save();
        io.to(message.conversation.toString()).emit('message:reaction', { messageId, reactions: message.reactions, userId, emoji, action });
        callback && callback({ success: true });
      } catch (error) { callback && callback({ error: 'Failed to react' }); }
    });

    socket.on('call:initiate', async ({ conversationId, type, targetUserId }) => {
      try {
        const call = await Call.create({ conversation: conversationId, initiator: userId, type, callType: targetUserId ? 'direct' : 'group', participants: [{ user: userId, status: 'accepted', joinedAt: new Date() }, ...(targetUserId ? [{ user: targetUserId, status: 'ringing' }] : [])] });
        if (targetUserId) io.to(`user:${targetUserId}`).emit('call:incoming', { callId: call._id, caller: { userId, displayName: user.displayName, avatar: user.avatar, avatarColor: user.avatarColor }, type, conversationId });
        socket.emit('call:initiated', { callId: call._id });
      } catch (error) { socket.emit('call:error', { error: 'Failed to initiate call' }); }
    });

    socket.on('call:accept', async ({ callId }) => {
      try {
        const call = await Call.findById(callId);
        if (!call) return;
        const participant = call.participants.find(p => p.user.toString() === userId);
        if (participant) { participant.status = 'accepted'; participant.joinedAt = new Date(); }
        call.status = 'active'; call.startedAt = new Date(); await call.save();
        io.to(`user:${call.initiator.toString()}`).emit('call:accepted', { callId, userId });
      } catch (error) { logger.error('call:accept error:', error); }
    });

    socket.on('call:reject', async ({ callId }) => {
      try {
        const call = await Call.findById(callId);
        if (!call) return;
        const participant = call.participants.find(p => p.user.toString() === userId);
        if (participant) participant.status = 'rejected';
        call.status = 'ended'; call.endedAt = new Date(); call.endReason = 'rejected'; await call.save();
        io.to(`user:${call.initiator.toString()}`).emit('call:rejected', { callId, userId });
      } catch (error) { logger.error('call:reject error:', error); }
    });

    socket.on('call:end', async ({ callId }) => {
      try {
        const call = await Call.findById(callId);
        if (!call) return;
        call.status = 'ended'; call.endedAt = new Date(); call.duration = Math.floor((call.endedAt - (call.startedAt || call.createdAt)) / 1000); call.endReason = 'completed'; await call.save();
        for (const p of call.participants) io.to(`user:${p.user.toString()}`).emit('call:ended', { callId, duration: call.duration });
      } catch (error) { logger.error('call:end error:', error); }
    });

    socket.on('webrtc:offer', ({ targetUserId, callId, offer }) => { io.to(`user:${targetUserId}`).emit('webrtc:offer', { callId, offer, fromUserId: userId }); });
    socket.on('webrtc:answer', ({ targetUserId, callId, answer }) => { io.to(`user:${targetUserId}`).emit('webrtc:answer', { callId, answer, fromUserId: userId }); });
    socket.on('webrtc:ice-candidate', ({ targetUserId, callId, candidate }) => { io.to(`user:${targetUserId}`).emit('webrtc:ice-candidate', { callId, candidate, fromUserId: userId }); });
    socket.on('conversation:join', ({ conversationId }) => { socket.join(conversationId); });
    socket.on('conversation:leave', ({ conversationId }) => { socket.leave(conversationId); });

    socket.on('disconnect', async () => {
      logger.info(`Socket disconnected: ${userId} (${socket.id})`);
      const userSockets = onlineUsers.get(userId);
      if (userSockets) {
        userSockets.delete(socket.id);
        if (userSockets.size === 0) {
          onlineUsers.delete(userId);
          const lastSeen = new Date();
          await User.findByIdAndUpdate(userId, { isOnline: false, lastSeen });
          broadcastPresence(io, userId, false, onlineUsers, lastSeen);
        }
      }
    });
  });
};

async function broadcastPresence(io, userId, isOnline, onlineUsers, lastSeen) {
  try {
    const user = await User.findById(userId).select('contacts');
    if (!user || !user.contacts || !user.contacts.length) return;
    for (const contact of user.contacts) {
      const contactId = contact.user.toString();
      if (onlineUsers.has(contactId)) io.to(`user:${contactId}`).emit('presence:update', { userId, isOnline, lastSeen: lastSeen || new Date() });
    }
  } catch (error) { logger.error('broadcastPresence error:', error); }
}

module.exports = { initializeSocket };
