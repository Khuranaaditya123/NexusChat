const mongoose = require('mongoose');

const DeviceSchema = new mongoose.Schema({
  deviceId: { type: String, required: true },
  deviceName: { type: String, default: 'Unknown Device' },
  platform: { type: String, enum: ['web', 'ios', 'android', 'desktop'], default: 'web' },
  refreshToken: { type: String, required: true },
  lastActive: { type: Date, default: Date.now },
  ipAddress: { type: String },
  userAgent: { type: String },
  isActive: { type: Boolean, default: true },
}, { _id: true });

const UserSchema = new mongoose.Schema({
  phone: { type: String, required: true, unique: true, trim: true, match: [/^\+[1-9]\d{7,14}$/, 'Valid E.164 phone required'], index: true },
  phoneVerified: { type: Boolean, default: false },
  username: { type: String, unique: true, sparse: true, trim: true, minlength: 3, maxlength: 30, match: [/^[a-zA-Z0-9_\.]+$/, 'Invalid username'] },
  displayName: { type: String, trim: true, maxlength: 50 },
  bio: { type: String, maxlength: 200, default: '' },
  avatar: { type: String, default: null },
  avatarColor: { type: String, default: () => { const c = ['#6C63FF','#FF6584','#43D9AD','#FFB547','#4FC3F7','#FF7043','#66BB6A']; return c[Math.floor(Math.random()*c.length)]; } },
  isProfileComplete: { type: Boolean, default: false },
  isOnline: { type: Boolean, default: false },
  lastSeen: { type: Date, default: Date.now },
  privacySettings: {
    lastSeenVisibility: { type: String, enum: ['everyone','contacts','nobody'], default: 'everyone' },
    profilePhotoVisibility: { type: String, enum: ['everyone','contacts','nobody'], default: 'everyone' },
    aboutVisibility: { type: String, enum: ['everyone','contacts','nobody'], default: 'everyone' },
    readReceiptsEnabled: { type: Boolean, default: true },
  },
  notificationSettings: {
    messageNotifications: { type: Boolean, default: true },
    groupNotifications: { type: Boolean, default: true },
    callNotifications: { type: Boolean, default: true },
    soundEnabled: { type: Boolean, default: true },
  },
  aiSettings: {
    smartRepliesEnabled: { type: Boolean, default: true },
    messageSummaryEnabled: { type: Boolean, default: true },
    preferredLanguage: { type: String, default: 'en' },
  },
  devices: [DeviceSchema],
  blockedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  contacts: [{ user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, nickname: { type: String }, addedAt: { type: Date, default: Date.now } }],
  isActive: { type: Boolean, default: true },
  isBanned: { type: Boolean, default: false },
  failedLoginAttempts: { type: Number, default: 0 },
  lockUntil: { type: Date },
}, { timestamps: true, toJSON: { virtuals: true, transform: function(doc, ret) { delete ret.devices; delete ret.failedLoginAttempts; delete ret.lockUntil; delete ret.__v; return ret; } } });

UserSchema.index({ phone: 1 }, { unique: true });
UserSchema.index({ username: 1 }, { sparse: true });

UserSchema.virtual('initials').get(function() {
  if (this.displayName) return this.displayName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  return this.phone.slice(-2);
});

UserSchema.methods.addDevice = function(deviceData) {
  if (this.devices.length >= 5) {
    const oldestIndex = this.devices.reduce((oldest, d, i) => d.lastActive < this.devices[oldest].lastActive ? i : oldest, 0);
    this.devices.splice(oldestIndex, 1);
  }
  this.devices.push(deviceData);
};
UserSchema.methods.removeDevice = function(deviceId) { this.devices = this.devices.filter(d => d.deviceId !== deviceId); };
UserSchema.methods.removeAllDevices = function() { this.devices = []; };
UserSchema.methods.updateDeviceActivity = function(deviceId) { const d = this.devices.find(d => d.deviceId === deviceId); if (d) d.lastActive = new Date(); };
UserSchema.methods.isBlocked = function(userId) { return this.blockedUsers.some(id => id.toString() === userId.toString()); };

module.exports = mongoose.model('User', UserSchema);
