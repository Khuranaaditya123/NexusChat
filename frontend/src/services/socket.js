import { io } from 'socket.io-client';

const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || 'http://localhost:5000';

class SocketService {
  socket = null;
  listeners = new Map();

  connect(token) {
    if (this.socket?.connected) return this.socket;

    this.socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    this.socket.on('connect', () => {
      console.log('[Socket] Connected:', this.socket.id);
    });

    this.socket.on('disconnect', (reason) => {
      console.log('[Socket] Disconnected:', reason);
    });

    this.socket.on('connect_error', (error) => {
      console.error('[Socket] Connection error:', error.message);
    });

    return this.socket;
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  emit(event, data, callback) {
    if (!this.socket?.connected) {
      console.warn('[Socket] Not connected. Cannot emit:', event);
      return;
    }
    this.socket.emit(event, data, callback);
  }

  on(event, handler) {
    if (!this.socket) return;
    this.socket.on(event, handler);
    if (!this.listeners.has(event)) this.listeners.set(event, []);
    this.listeners.get(event).push(handler);
  }

  off(event, handler) {
    if (!this.socket) return;
    if (handler) {
      this.socket.off(event, handler);
    } else {
      this.socket.off(event);
    }
  }

  joinConversation(conversationId) {
    this.emit('conversation:join', { conversationId });
  }

  leaveConversation(conversationId) {
    this.emit('conversation:leave', { conversationId });
  }

  sendTyping(conversationId, isTyping) {
    this.emit(isTyping ? 'typing:start' : 'typing:stop', { conversationId });
  }

  sendMessage(data, callback) {
    this.emit('message:send', data, callback);
  }

  markRead(conversationId, messageIds) {
    this.emit('message:read', { conversationId, messageIds });
  }

  reactToMessage(messageId, emoji, callback) {
    this.emit('message:react', { messageId, emoji }, callback);
  }

  initiateCall(data) {
    this.emit('call:initiate', data);
  }

  acceptCall(callId) {
    this.emit('call:accept', { callId });
  }

  rejectCall(callId) {
    this.emit('call:reject', { callId });
  }

  endCall(callId) {
    this.emit('call:end', { callId });
  }

  sendWebRTCOffer(targetUserId, callId, offer) {
    this.emit('webrtc:offer', { targetUserId, callId, offer });
  }

  sendWebRTCAnswer(targetUserId, callId, answer) {
    this.emit('webrtc:answer', { targetUserId, callId, answer });
  }

  sendICECandidate(targetUserId, callId, candidate) {
    this.emit('webrtc:ice-candidate', { targetUserId, callId, candidate });
  }

  get isConnected() {
    return this.socket?.connected ?? false;
  }
}

export default new SocketService();
