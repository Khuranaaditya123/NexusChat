import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { conversationAPI, messageAPI } from '../../services/api';

export const fetchConversations = createAsyncThunk('chat/fetchConversations', async (_, { rejectWithValue }) => {
  try {
    const { data } = await conversationAPI.getAll();
    return data.conversations;
  } catch (err) {
    return rejectWithValue(err.response?.data);
  }
});

export const fetchMessages = createAsyncThunk('chat/fetchMessages', async ({ conversationId, before }, { rejectWithValue }) => {
  try {
    const { data } = await messageAPI.getMessages(conversationId, { before, limit: 50 });
    return { conversationId, messages: data.messages, hasMore: data.hasMore };
  } catch (err) {
    return rejectWithValue(err.response?.data);
  }
});

export const startDirectChat = createAsyncThunk('chat/startDirect', async (targetUserId, { rejectWithValue }) => {
  try {
    const { data } = await conversationAPI.startDirect(targetUserId);
    return data.conversation;
  } catch (err) {
    return rejectWithValue(err.response?.data);
  }
});

export const createGroup = createAsyncThunk('chat/createGroup', async (groupData, { rejectWithValue }) => {
  try {
    const { data } = await conversationAPI.createGroup(groupData);
    return data.conversation;
  } catch (err) {
    return rejectWithValue(err.response?.data);
  }
});

const chatSlice = createSlice({
  name: 'chat',
  initialState: {
    conversations: [],
    activeConversationId: null,
    messages: {}, // { conversationId: { items: [], hasMore: true, loading: false } }
    typingUsers: {}, // { conversationId: { userId: { displayName, timeout } } }
    onlineUsers: {}, // { userId: { isOnline, lastSeen } }
    unreadCounts: {}, // { conversationId: count }
    loading: false,
    error: null,
  },
  reducers: {
    setActiveConversation: (state, action) => {
      state.activeConversationId = action.payload;
    },

    addMessage: (state, action) => {
      const { conversationId, message } = action.payload;
      if (!state.messages[conversationId]) {
        state.messages[conversationId] = { items: [], hasMore: true, loading: false };
      }
      // Avoid duplicates
      const exists = state.messages[conversationId].items.some(m => m._id === message._id);
      if (!exists) {
        state.messages[conversationId].items.push(message);
      }
      // Update conversation last message
      const conv = state.conversations.find(c => c._id === conversationId);
      if (conv) {
        conv.lastMessage = message;
        conv.updatedAt = message.createdAt;
        // Sort conversations by last message
        state.conversations.sort((a, b) =>
          new Date(b.lastMessage?.timestamp || b.updatedAt) -
          new Date(a.lastMessage?.timestamp || a.updatedAt)
        );
      }
      // Increment unread if not active
      if (state.activeConversationId !== conversationId) {
        state.unreadCounts[conversationId] = (state.unreadCounts[conversationId] || 0) + 1;
      }
    },

    updateMessage: (state, action) => {
      const { conversationId, messageId, updates } = action.payload;
      if (state.messages[conversationId]) {
        const msg = state.messages[conversationId].items.find(m => m._id === messageId);
        if (msg) Object.assign(msg, updates);
      }
    },

    deleteMessageInStore: (state, action) => {
      const { conversationId, messageId } = action.payload;
      if (state.messages[conversationId]) {
        const msg = state.messages[conversationId].items.find(m => m._id === messageId);
        if (msg) {
          msg.isDeletedForEveryone = true;
          msg.content = '';
          msg.attachments = [];
        }
      }
    },

    updateReactions: (state, action) => {
      const { conversationId, messageId, reactions } = action.payload;
      const msgs = state.messages[conversationId]?.items;
      if (msgs) {
        const msg = msgs.find(m => m._id === messageId);
        if (msg) msg.reactions = reactions;
      }
    },

    markConversationRead: (state, action) => {
      const { conversationId } = action.payload;
      state.unreadCounts[conversationId] = 0;
      const conv = state.conversations.find(c => c._id === conversationId);
      if (conv) conv.unreadCount = 0;
    },

    setTyping: (state, action) => {
      const { conversationId, userId, user, isTyping } = action.payload;
      if (!state.typingUsers[conversationId]) state.typingUsers[conversationId] = {};
      if (isTyping) {
        state.typingUsers[conversationId][userId] = user;
      } else {
        delete state.typingUsers[conversationId][userId];
      }
    },

    updatePresence: (state, action) => {
      const { userId, isOnline, lastSeen } = action.payload;
      state.onlineUsers[userId] = { isOnline, lastSeen };
      // Update in conversations too
      state.conversations.forEach(conv => {
        const participant = conv.participants?.find(p => p.user._id === userId);
        if (participant) {
          participant.user.isOnline = isOnline;
          participant.user.lastSeen = lastSeen;
        }
      });
    },

    addConversation: (state, action) => {
      const exists = state.conversations.some(c => c._id === action.payload._id);
      if (!exists) {
        state.conversations.unshift(action.payload);
      }
    },

    updateConversation: (state, action) => {
      const idx = state.conversations.findIndex(c => c._id === action.payload._id);
      if (idx > -1) state.conversations[idx] = { ...state.conversations[idx], ...action.payload };
    },

    prependMessages: (state, action) => {
      const { conversationId, messages, hasMore } = action.payload;
      if (!state.messages[conversationId]) {
        state.messages[conversationId] = { items: [], hasMore: true, loading: false };
      }
      state.messages[conversationId].items = [...messages, ...state.messages[conversationId].items];
      state.messages[conversationId].hasMore = hasMore;
      state.messages[conversationId].loading = false;
    },

    clearMessages: (state, action) => {
      delete state.messages[action.payload];
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchConversations.pending, (state) => { state.loading = true; })
      .addCase(fetchConversations.fulfilled, (state, action) => {
        state.loading = false;
        state.conversations = action.payload;
        // Build unread map
        action.payload.forEach(c => {
          state.unreadCounts[c._id] = c.unreadCount || 0;
        });
      })
      .addCase(fetchConversations.rejected, (state) => { state.loading = false; });

    builder
      .addCase(fetchMessages.pending, (state, action) => {
        const cid = action.meta.arg.conversationId;
        if (!state.messages[cid]) state.messages[cid] = { items: [], hasMore: true, loading: false };
        state.messages[cid].loading = true;
      })
      .addCase(fetchMessages.fulfilled, (state, action) => {
        const { conversationId, messages, hasMore } = action.payload;
        if (!state.messages[conversationId]) {
          state.messages[conversationId] = { items: [], hasMore: true, loading: false };
        }
        state.messages[conversationId].items = messages;
        state.messages[conversationId].hasMore = hasMore;
        state.messages[conversationId].loading = false;
      });

    builder
      .addCase(startDirectChat.fulfilled, (state, action) => {
        const exists = state.conversations.some(c => c._id === action.payload._id);
        if (!exists) state.conversations.unshift(action.payload);
        state.activeConversationId = action.payload._id;
      });

    builder
      .addCase(createGroup.fulfilled, (state, action) => {
        state.conversations.unshift(action.payload);
        state.activeConversationId = action.payload._id;
      });
  },
});

export const {
  setActiveConversation,
  addMessage,
  updateMessage,
  deleteMessageInStore,
  updateReactions,
  markConversationRead,
  setTyping,
  updatePresence,
  addConversation,
  updateConversation,
  prependMessages,
  clearMessages,
} = chatSlice.actions;

export default chatSlice.reducer;
