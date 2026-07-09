const mongoose = require('mongoose');

const CallSchema = new mongoose.Schema({
  conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true },
  initiator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: ['audio','video'], required: true },
  callType: { type: String, enum: ['direct','group'], required: true },
  participants: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    status: { type: String, enum: ['ringing','accepted','rejected','missed','ended','busy'], default: 'ringing' },
    joinedAt: Date, leftAt: Date, duration: Number,
  }],
  status: { type: String, enum: ['ringing','active','ended','missed'], default: 'ringing' },
  startedAt: Date, endedAt: Date,
  duration: { type: Number, default: 0 },
  endReason: { type: String, enum: ['completed','rejected','missed','cancelled','network_error','timeout'] },
}, { timestamps: true });

CallSchema.index({ conversation: 1, createdAt: -1 });
CallSchema.index({ initiator: 1, createdAt: -1 });

module.exports = mongoose.model('Call', CallSchema);
