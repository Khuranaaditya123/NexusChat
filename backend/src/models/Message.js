const mongoose = require('mongoose');

const MessageSchema = new mongoose.Schema({
  conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true, index: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, enum: ['text','image','video','audio','file','voice','location','contact','sticker','system','poll'], default: 'text' },
  content: { type: String, maxlength: 10000, default: '' },
  replyTo: { type: mongoose.Schema.Types.ObjectId, ref: 'Message', default: null },
  replyToSnapshot: { sender: String, content: String, type: String },
  forwardedFrom: { type: mongoose.Schema.Types.ObjectId, ref: 'Message', default: null },
  attachments: [{
    fileId: { type: String },
    fileName: { type: String },
    fileSize: { type: Number },
    mimeType: { type: String },
    url: { type: String },
    thumbnailUrl: { type: String },
    duration: { type: Number },
    dimensions: { width: Number, height: Number },
  }],
  reactions: [{ emoji: { type: String, required: true }, users: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }] }],
  readBy: [{ user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, readAt: { type: Date, default: Date.now } }],
  deliveredTo: [{ user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, deliveredAt: { type: Date, default: Date.now } }],
  location: { latitude: Number, longitude: Number, address: String, placeName: String },
  poll: { question: String, options: [{ text: String, votes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }] }], isMultipleChoice: { type: Boolean, default: false }, expiresAt: Date },
  isEdited: { type: Boolean, default: false },
  editedAt: { type: Date },
  editHistory: [{ content: String, editedAt: { type: Date, default: Date.now } }],
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Date },
  deletedFor: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  isDeletedForEveryone: { type: Boolean, default: false },
  isPinned: { type: Boolean, default: false },
  pinnedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  systemEventType: { type: String, enum: ['user_joined','user_left','user_added','user_removed','group_created','group_renamed','admin_added','call_started','call_ended'] },
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true, toJSON: { virtuals: true } });

MessageSchema.index({ conversation: 1, createdAt: -1 });
MessageSchema.index({ sender: 1, createdAt: -1 });
MessageSchema.index({ conversation: 1, isPinned: 1 });

module.exports = mongoose.model('Message', MessageSchema);
