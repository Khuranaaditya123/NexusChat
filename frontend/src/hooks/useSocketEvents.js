import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import socketService from '../services/socket';
import {
  addMessage, updateMessage, deleteMessageInStore,
  updateReactions, setTyping, updatePresence,
  addConversation, updateConversation,
} from '../store/slices/chatSlice';
import toast from 'react-hot-toast';

export const useSocketEvents = () => {
  const dispatch = useDispatch();
  const { user } = useSelector(s => s.auth);
  const { activeConversationId } = useSelector(s => s.chat);
  const activeConvRef = useRef(activeConversationId);
  const typingTimers = useRef({});

  useEffect(() => {
    activeConvRef.current = activeConversationId;
  }, [activeConversationId]);

  useEffect(() => {
    if (!user) return;

    const token = localStorage.getItem('accessToken');
    socketService.connect(token);

    // ── New message ──
    const onNewMessage = ({ message, conversationId, tempId }) => {
      dispatch(addMessage({ conversationId, message }));

      // Show notification if not in this conversation
      if (activeConvRef.current !== conversationId) {
        const sender = message.sender?.displayName || 'Someone';
        const preview = message.type === 'text'
          ? message.content?.slice(0, 60)
          : `📎 ${message.type}`;
        toast(
          (t) => (
            <div onClick={() => toast.dismiss(t.id)}>
              <strong>{sender}</strong>
              <p style={{ margin: '2px 0 0', opacity: 0.8, fontSize: '13px' }}>{preview}</p>
            </div>
          ),
          { duration: 4000, icon: '💬' }
        );
      }
    };
    socketService.on('message:new', onNewMessage);

    // ── Message edited ──
    const onMessageEdited = ({ messageId, conversationId, content, isEdited, editedAt }) => {
      // Need conversationId - find it
      dispatch(updateMessage({ conversationId: activeConvRef.current, messageId, updates: { content, isEdited, editedAt } }));
    };
    socketService.on('message:edited', onMessageEdited);

    // ── Message deleted ──
    const onMessageDeleted = ({ messageId, conversationId }) => {
      dispatch(deleteMessageInStore({ conversationId: activeConvRef.current, messageId }));
    };
    socketService.on('message:deleted', onMessageDeleted);

    // ── Reactions ──
    const onReaction = ({ messageId, reactions, conversationId }) => {
      dispatch(updateReactions({ conversationId: activeConvRef.current, messageId, reactions }));
    };
    socketService.on('message:reaction', onReaction);

    // ── Read receipts ──
    const onMessagesRead = ({ conversationId, messageIds, readBy, readAt }) => {
      messageIds.forEach(messageId => {
        dispatch(updateMessage({
          conversationId,
          messageId,
          updates: {
            readBy: [{ user: readBy, readAt }],
          },
        }));
      });
    };
    socketService.on('messages:read', onMessagesRead);

    // ── Typing ──
    const onTypingStart = ({ conversationId, userId, user: typingUser }) => {
      if (userId === user._id) return;
      dispatch(setTyping({ conversationId, userId, user: typingUser, isTyping: true }));

      // Auto-clear after 3s
      if (typingTimers.current[`${conversationId}:${userId}`]) {
        clearTimeout(typingTimers.current[`${conversationId}:${userId}`]);
      }
      typingTimers.current[`${conversationId}:${userId}`] = setTimeout(() => {
        dispatch(setTyping({ conversationId, userId, isTyping: false }));
      }, 3000);
    };
    socketService.on('typing:start', onTypingStart);

    const onTypingStop = ({ conversationId, userId }) => {
      clearTimeout(typingTimers.current[`${conversationId}:${userId}`]);
      dispatch(setTyping({ conversationId, userId, isTyping: false }));
    };
    socketService.on('typing:stop', onTypingStop);

    // ── Presence ──
    const onPresence = ({ userId, isOnline, lastSeen }) => {
      dispatch(updatePresence({ userId, isOnline, lastSeen }));
    };
    socketService.on('presence:update', onPresence);

    // ── New conversation ──
    const onNewConversation = ({ conversation }) => {
      dispatch(addConversation(conversation));
    };
    socketService.on('conversation:new', onNewConversation);

    const onConvUpdated = ({ conversationId, lastMessage }) => {
      dispatch(updateConversation({ _id: conversationId, lastMessage }));
    };
    socketService.on('conversation:updated', onConvUpdated);

    // ── Auth logout event ──
    const onAuthLogout = () => {
      socketService.disconnect();
    };
    window.addEventListener('auth:logout', onAuthLogout);

    return () => {
      socketService.off('message:new', onNewMessage);
      socketService.off('message:edited', onMessageEdited);
      socketService.off('message:deleted', onMessageDeleted);
      socketService.off('message:reaction', onReaction);
      socketService.off('messages:read', onMessagesRead);
      socketService.off('typing:start', onTypingStart);
      socketService.off('typing:stop', onTypingStop);
      socketService.off('presence:update', onPresence);
      socketService.off('conversation:new', onNewConversation);
      socketService.off('conversation:updated', onConvUpdated);
      window.removeEventListener('auth:logout', onAuthLogout);
    };
  }, [user, dispatch]);
};
