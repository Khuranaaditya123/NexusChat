const mongoose = require('mongoose');

const ParticipantSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  role: { type: String, enum: ['admin','moderator','member'], default: 'member' },
  joinedAt: { type: Date, default: Date.now },
  leftAt: { type: Date },
  isActive: { type: Boolean, default: true },
  mutedUntil: { type: Date },
  lastReadMessage: { type: mongoose.Schema.Types.ObjectId, ref: 'Message' },
  lastReadAt: { type: Date },
}, { _id: true });

const LastMessageSchema = new mongoose.Schema({
  message: { type: mongoose.Schema.Types.ObjectId, ref: 'Message' },
  content: String,
  type: String,
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  senderName: String,
  timestamp: Date,
}, { _id: false });

const ConversationSchema = new mongoose.Schema({
  type: { type: String, enum: ['direct','group','channel','ai_assistant'], required: true, index: true },
  name: { type: String, trim: true, maxlength: 100 },
  description: { type: String, maxlength: 500 },
  avatar: { type: String, default: null },
  avatarColor: { type: String, default: () => { const c=['#6C63FF','#FF6584','#43D9AD','#FFB547','#4FC3F7']; return c[Math.floor(Math.random()*c.length)]; } },
  participants: [ParticipantSchema],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  lastMessage: { type: LastMessageSchema, default: () => ({}) },
  settings: { onlyAdminsCanSend: { type: Boolean, default: false }, onlyAdminsCanAddMembers: { type: Boolean, default: false }, onlyAdminsCanEditInfo: { type: Boolean, default: false }, maxParticipants: { type: Number, default: 256 } },
  pinnedMessages: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Message' }],
  directParticipants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  isActive: { type: Boolean, default: true },
  messageCount: { type: Number, default: 0 },
}, { timestamps: true, toJSON: { virtuals: true } });

ConversationSchema.index({ 'participants.user': 1, updatedAt: -1 });
ConversationSchema.index({ directParticipants: 1 });
ConversationSchema.index({ 'lastMessage.timestamp': -1 });

ConversationSchema.statics.findOrCreateDirect = async function(userId1, userId2) {
  const existing = await this.findOne({ type: 'direct', directParticipants: { $all: [userId1, userId2], $size: 2 } });
  if (existing) return { conversation: existing, isNew: false };
  const conversation = await this.create({ type: 'direct', directParticipants: [userId1, userId2], participants: [{ user: userId1, role: 'member' }, { user: userId2, role: 'member' }], createdBy: userId1 });
  return { conversation, isNew: true };
};

ConversationSchema.methods.getActiveParticipants = function() { return this.participants.filter(p => p.isActive); };
const participantUserId = (p) => (p.user && p.user._id ? p.user._id : p.user).toString();
ConversationSchema.methods.isParticipant = function(userId) { return this.participants.some(p => participantUserId(p) === userId.toString() && p.isActive); };
ConversationSchema.methods.getUserRole = function(userId) { const p = this.participants.find(p => participantUserId(p) === userId.toString() && p.isActive); return p ? p.role : null; };

module.exports = mongoose.model('Conversation', ConversationSchema);
