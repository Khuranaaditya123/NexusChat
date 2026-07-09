import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchMessages, markConversationRead, prependMessages } from '../../store/slices/chatSlice';
import { messageAPI } from '../../services/api';
import socketService from '../../services/socket';
import MessageBubble from './MessageBubble';
import MessageInput from './MessageInput';
import ConversationHeader from './ConversationHeader';

export default function ConversationView({ conversationId, onBack }) {
  const dispatch = useDispatch();
  const { user } = useSelector(s => s.auth);
  const { conversations, messages, typingUsers } = useSelector(s => s.chat);
  const messagesEndRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [replyTo, setReplyTo] = useState(null);

  const conversation = conversations.find(c => c._id === conversationId);
  const convMessages = messages[conversationId];
  const typingInConv = typingUsers[conversationId] || {};
  const typingList = Object.values(typingInConv);

  useEffect(() => {
    if (!convMessages?.items?.length) {
      dispatch(fetchMessages({ conversationId }));
    }
    socketService.joinConversation(conversationId);
    dispatch(markConversationRead({ conversationId }));

    return () => {
      socketService.leaveConversation(conversationId);
    };
  }, [conversationId, dispatch]);

  // Auto-scroll on new messages
  useEffect(() => {
    if (convMessages?.items?.length) {
      scrollToBottom();
    }
  }, [convMessages?.items?.length]);

  // Mark as read when conversation becomes active
  useEffect(() => {
    const items = convMessages?.items;
    if (items?.length) {
      const unread = items
        .filter(m => m.sender?._id !== user._id && !m.readBy?.some(r => r.user === user._id))
        .map(m => m._id);
      if (unread.length > 0) {
        socketService.markRead(conversationId, unread);
      }
    }
  }, [conversationId, convMessages?.items, user._id]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleScroll = useCallback(async () => {
    const container = messagesContainerRef.current;
    if (!container || loadingMore || !convMessages?.hasMore) return;

    if (container.scrollTop < 100) {
      setLoadingMore(true);
      const oldest = convMessages.items[0];
      try {
        const { data } = await messageAPI.getMessages(conversationId, { before: oldest._id });
        dispatch(prependMessages({
          conversationId,
          messages: data.messages,
          hasMore: data.hasMore,
        }));
        // Restore scroll position
        const prevHeight = container.scrollHeight;
        requestAnimationFrame(() => {
          container.scrollTop = container.scrollHeight - prevHeight;
        });
      } catch (_) {}
      setLoadingMore(false);
    }
  }, [conversationId, convMessages, loadingMore, dispatch]);

  if (!conversation) return null;

  const items = convMessages?.items || [];
  const isLoading = convMessages?.loading && !items.length;

  return (
    <div className="conv-view">
      <ConversationHeader
        conversation={conversation}
        myId={user._id}
        onBack={onBack}
      />

      <div
        className="messages-container"
        ref={messagesContainerRef}
        onScroll={handleScroll}
      >
        {loadingMore && (
          <div className="load-more-spinner">
            <div className="mini-spinner" />
          </div>
        )}

        {isLoading ? (
          <div className="messages-loading">
            {[...Array(6)].map((_, i) => (
              <MessageSkeleton key={i} reverse={i % 3 === 0} />
            ))}
          </div>
        ) : (
          <>
            {items.map((message, idx) => {
              const prevMsg = items[idx - 1];
              const showDate = !prevMsg || !isSameDay(prevMsg.createdAt, message.createdAt);
              const isMe = message.sender?._id === user._id || message.sender === user._id;
              const isConsecutive = prevMsg &&
                (prevMsg.sender?._id || prevMsg.sender) === (message.sender?._id || message.sender) &&
                !showDate;

              return (
                <React.Fragment key={message._id}>
                  {showDate && (
                    <div className="date-divider">
                      <span>{formatDate(message.createdAt)}</span>
                    </div>
                  )}
                  <MessageBubble
                    message={message}
                    isMe={isMe}
                    isConsecutive={isConsecutive}
                    onReply={() => setReplyTo(message)}
                    myId={user._id}
                  />
                </React.Fragment>
              );
            })}

            {typingList.length > 0 && (
              <div className="typing-indicator fade-in">
                <div className="typing-avatar-stack">
                  {typingList.slice(0, 3).map(u => (
                    <div key={u.displayName} className="avatar avatar-sm" style={{ background: 'var(--accent)', border: '2px solid var(--bg-base)', marginLeft: -6 }}>
                      {(u.displayName?.[0] || '?').toUpperCase()}
                    </div>
                  ))}
                </div>
                <div className="typing-bubble">
                  <span />
                  <span />
                  <span />
                </div>
                <span className="typing-text">
                  {typingList.length === 1
                    ? `${typingList[0].displayName} is typing`
                    : `${typingList.length} people are typing`}
                </span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      <MessageInput
        conversationId={conversationId}
        replyTo={replyTo}
        onClearReply={() => setReplyTo(null)}
        onScrollToBottom={scrollToBottom}
      />

      <style>{`
        .conv-view {
          display: flex;
          flex-direction: column;
          height: 100vh;
          overflow: hidden;
        }
        .messages-container {
          flex: 1;
          overflow-y: auto;
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 2px;
          scroll-behavior: smooth;
        }
        .messages-loading { display: flex; flex-direction: column; gap: 12px; padding: 12px 0; }
        .load-more-spinner {
          display: flex;
          justify-content: center;
          padding: 12px;
        }
        .mini-spinner {
          width: 20px; height: 20px;
          border: 2px solid var(--border);
          border-top-color: var(--accent);
          border-radius: 50%;
          animation: spin 0.7s linear infinite;
        }
        .date-divider {
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 16px 0 8px;
        }
        .date-divider span {
          background: var(--surface-2);
          border: 1px solid var(--border);
          border-radius: var(--radius-full);
          padding: 3px 12px;
          font-size: 11px;
          color: var(--text-muted);
          font-weight: 500;
        }
        .typing-indicator {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 6px 0;
        }
        .typing-avatar-stack { display: flex; margin-left: 6px; }
        .typing-bubble {
          display: flex;
          gap: 4px;
          align-items: center;
          background: var(--surface-2);
          border: 1px solid var(--border);
          border-radius: 18px 18px 18px 4px;
          padding: 10px 14px;
        }
        .typing-bubble span {
          width: 6px; height: 6px;
          background: var(--text-muted);
          border-radius: 50%;
          animation: bounce 1.2s ease-in-out infinite;
        }
        .typing-bubble span:nth-child(2) { animation-delay: 0.2s; }
        .typing-bubble span:nth-child(3) { animation-delay: 0.4s; }
        .typing-text { font-size: 12px; color: var(--text-muted); }
      `}</style>
    </div>
  );
}

function MessageSkeleton({ reverse }) {
  return (
    <div style={{ display: 'flex', justifyContent: reverse ? 'flex-end' : 'flex-start', gap: 8, padding: '4px 0' }}>
      {!reverse && <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--surface-2)', flexShrink: 0 }} />}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxWidth: '60%' }}>
        <div style={{ height: 14, background: 'var(--surface-2)', borderRadius: 8, width: `${60 + Math.random() * 40}%` }} />
        <div style={{ height: 36, background: 'var(--surface-2)', borderRadius: 12, width: '100%' }} />
      </div>
    </div>
  );
}

function isSameDay(date1, date2) {
  const d1 = new Date(date1);
  const d2 = new Date(date2);
  return d1.toDateString() === d2.toDateString();
}

function formatDate(dateStr) {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now - date;
  const days = Math.floor(diff / 86400000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return date.toLocaleDateString('en', { weekday: 'long' });
  return date.toLocaleDateString('en', { month: 'long', day: 'numeric', year: days > 365 ? 'numeric' : undefined });
}
