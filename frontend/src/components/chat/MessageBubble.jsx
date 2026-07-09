import React, { useState, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { messageAPI } from '../../services/api';
import socketService from '../../services/socket';
import { updateMessage, deleteMessageInStore } from '../../store/slices/chatSlice';
import { format } from 'date-fns';

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥'];

export default function MessageBubble({ message, isMe, isConsecutive, onReply, myId }) {
  const dispatch = useDispatch();
  const { activeConversationId } = useSelector(s => s.chat);
  const [showActions, setShowActions] = useState(false);
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState(message.content);
  const hoverTimerRef = useRef(null);

  if (message.type === 'system') {
    return (
      <div className="system-msg">
        <span>{message.content}</span>
      </div>
    );
  }

  if (message.isDeletedForEveryone) {
    return (
      <div className={`msg-wrap ${isMe ? 'me' : 'them'} ${isConsecutive ? 'consecutive' : ''}`}>
        <div className="bubble deleted-bubble">
          <span className="deleted-icon">⊘</span>
          <span>This message was deleted</span>
        </div>
      </div>
    );
  }

  const handleReact = (emoji) => {
    socketService.reactToMessage(message._id, emoji);
    setShowReactionPicker(false);
  };

  const handleEdit = async () => {
    if (!editContent.trim() || editContent === message.content) {
      setEditing(false);
      return;
    }
    try {
      await messageAPI.editMessage(message._id, editContent.trim());
      dispatch(updateMessage({
        conversationId: message.conversation || activeConversationId,
        messageId: message._id,
        updates: { content: editContent.trim(), isEdited: true, editedAt: new Date() },
      }));
      setEditing(false);
    } catch (_) {}
  };

  const handleDelete = async (forEveryone) => {
    try {
      await messageAPI.deleteMessage(message._id, forEveryone);
      if (forEveryone) {
        dispatch(deleteMessageInStore({
          conversationId: message.conversation || activeConversationId,
          messageId: message._id,
        }));
      }
    } catch (_) {}
    setShowActions(false);
  };

  const isRead = message.readBy?.some(r => r.user !== myId);
  const reactions = message.reactions || [];

  const time = format(new Date(message.createdAt), 'HH:mm');

  return (
    <div
      className={`msg-wrap ${isMe ? 'me' : 'them'} ${isConsecutive ? 'consecutive' : ''} fade-in`}
      onMouseEnter={() => { hoverTimerRef.current = setTimeout(() => setShowActions(true), 200); }}
      onMouseLeave={() => {
        clearTimeout(hoverTimerRef.current);
        if (!showReactionPicker) setShowActions(false);
      }}
    >
      {/* Avatar (only for non-me, non-consecutive) */}
      {!isMe && !isConsecutive && (
        <div className="msg-avatar">
          <div className="avatar avatar-sm" style={{ background: message.sender?.avatarColor || 'var(--accent)' }}>
            {(message.sender?.displayName?.[0] || '?').toUpperCase()}
          </div>
        </div>
      )}
      {!isMe && isConsecutive && <div className="msg-avatar-spacer" />}

      <div className="msg-content-col">
        {/* Sender name for groups */}
        {!isMe && !isConsecutive && message.sender?.displayName && (
          <span className="msg-sender">{message.sender.displayName}</span>
        )}

        {/* Reply snippet */}
        {message.replyToSnapshot && (
          <div className={`reply-snippet ${isMe ? 'me' : ''}`}>
            <div className="reply-bar" />
            <div>
              <div className="reply-sender">{message.replyToSnapshot.sender}</div>
              <div className="reply-content">{message.replyToSnapshot.content}</div>
            </div>
          </div>
        )}

        {/* Bubble */}
        {editing ? (
          <div className="edit-wrap">
            <textarea
              className="edit-input"
              value={editContent}
              onChange={e => setEditContent(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleEdit(); }
                if (e.key === 'Escape') setEditing(false);
              }}
              autoFocus
            />
            <div className="edit-actions">
              <button className="btn btn-ghost" style={{ fontSize: 12, padding: '4px 10px' }} onClick={() => setEditing(false)}>Cancel</button>
              <button className="btn btn-primary" style={{ fontSize: 12, padding: '4px 10px' }} onClick={handleEdit}>Save</button>
            </div>
          </div>
        ) : (
          <div className={`bubble ${isMe ? 'bubble-me' : 'bubble-them'}`}>
            {message.type === 'text' && (
              <p className="msg-text">{message.content}</p>
            )}
            {message.type === 'image' && message.attachments?.[0] && (
              <img
                src={message.attachments[0].url}
                alt="Image"
                className="msg-image"
              />
            )}
            {message.type === 'audio' && (
              <div className="msg-audio">
                <VoiceIcon />
                <audio controls src={message.attachments?.[0]?.url} style={{ flex: 1, height: 28 }} />
              </div>
            )}
            {message.type === 'file' && message.attachments?.[0] && (
              <a className="msg-file" href={message.attachments[0].url} download>
                <FileIcon />
                <div>
                  <div className="file-name">{message.attachments[0].fileName}</div>
                  <div className="file-size">{formatBytes(message.attachments[0].fileSize)}</div>
                </div>
              </a>
            )}

            <div className="msg-meta">
              {message.isEdited && <span className="edited-label">edited</span>}
              <span className="msg-time">{time}</span>
              {isMe && (
                <span className="read-status" title={isRead ? 'Read' : 'Delivered'}>
                  {isRead ? '✓✓' : '✓'}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Reactions */}
        {reactions.length > 0 && (
          <div className={`reactions-bar ${isMe ? 'me' : ''}`}>
            {reactions.map(r => (
              <button
                key={r.emoji}
                className={`reaction-chip ${r.users?.includes(myId) ? 'mine' : ''}`}
                onClick={() => handleReact(r.emoji)}
              >
                {r.emoji} {r.users?.length > 1 ? r.users.length : ''}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Hover action bar */}
      {showActions && !editing && (
        <div className={`msg-actions ${isMe ? 'me' : ''} fade-in`}>
          <button className="action-btn" onClick={() => setShowReactionPicker(p => !p)} title="React">
            <EmojiIcon />
          </button>
          <button className="action-btn" onClick={() => { onReply(message); setShowActions(false); }} title="Reply">
            <ReplyIcon />
          </button>
          {isMe && message.type === 'text' && (
            <button className="action-btn" onClick={() => { setEditing(true); setShowActions(false); }} title="Edit">
              <EditIcon />
            </button>
          )}
          <button
            className="action-btn danger"
            onClick={() => handleDelete(isMe)}
            title="Delete"
          >
            <TrashIcon />
          </button>
        </div>
      )}

      {/* Quick reaction picker */}
      {showReactionPicker && (
        <div className={`reaction-picker fade-in ${isMe ? 'me' : ''}`}>
          {QUICK_REACTIONS.map(emoji => (
            <button key={emoji} className="quick-reaction" onClick={() => handleReact(emoji)}>
              {emoji}
            </button>
          ))}
        </div>
      )}

      <style>{`
        .msg-wrap {
          display: flex;
          gap: 6px;
          max-width: 100%;
          position: relative;
          padding: 1px 0;
          align-items: flex-end;
        }
        .msg-wrap.me { flex-direction: row-reverse; }
        .msg-wrap.consecutive { margin-top: -2px; }
        .msg-avatar { flex-shrink: 0; align-self: flex-end; }
        .msg-avatar-spacer { width: 32px; flex-shrink: 0; }
        .msg-content-col { display: flex; flex-direction: column; max-width: min(72%, 500px); }
        .msg-wrap.me .msg-content-col { align-items: flex-end; }
        .msg-sender { font-size: 11px; font-weight: 600; color: var(--accent-bright); margin-bottom: 3px; padding-left: 12px; }
        .reply-snippet {
          display: flex;
          gap: 8px;
          background: rgba(255,255,255,0.05);
          border-radius: var(--radius-sm);
          padding: 6px 10px;
          margin-bottom: 4px;
          max-width: 100%;
          border-left: 3px solid var(--accent);
        }
        .reply-snippet.me { border-left-color: rgba(255,255,255,0.4); }
        .reply-bar { width: 0; }
        .reply-sender { font-size: 11px; font-weight: 600; color: var(--accent-bright); }
        .reply-content { font-size: 12px; color: var(--text-muted); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; max-width: 200px; }
        .bubble {
          padding: 9px 13px;
          border-radius: 18px;
          word-break: break-word;
          position: relative;
          max-width: 100%;
        }
        .bubble-them {
          background: var(--surface-2);
          border: 1px solid var(--border);
          border-bottom-left-radius: 4px;
          color: var(--text-primary);
        }
        .bubble-me {
          background: var(--accent);
          border-bottom-right-radius: 4px;
          color: #fff;
        }
        .msg-wrap.consecutive .bubble-them { border-bottom-left-radius: 18px; }
        .msg-wrap:not(.consecutive) .bubble-them { border-top-left-radius: 18px; }
        .msg-wrap.consecutive.me .bubble-me { border-bottom-right-radius: 18px; }
        .msg-text { font-size: 14px; line-height: 1.5; white-space: pre-wrap; }
        .msg-image { max-width: 240px; max-height: 300px; border-radius: 12px; display: block; }
        .msg-audio { display: flex; align-items: center; gap: 8px; min-width: 180px; }
        .msg-file {
          display: flex;
          align-items: center;
          gap: 10px;
          text-decoration: none;
          color: inherit;
          background: rgba(255,255,255,0.08);
          border-radius: 10px;
          padding: 8px 12px;
        }
        .file-name { font-size: 13px; font-weight: 500; }
        .file-size { font-size: 11px; opacity: 0.7; }
        .msg-meta {
          display: flex;
          align-items: center;
          gap: 4px;
          justify-content: flex-end;
          margin-top: 3px;
        }
        .msg-time { font-size: 10px; opacity: 0.6; }
        .edited-label { font-size: 10px; opacity: 0.6; font-style: italic; }
        .read-status { font-size: 11px; }
        .bubble-me .read-status { color: rgba(255,255,255,0.8); }
        .bubble-them .read-status { color: var(--accent-bright); }
        .deleted-bubble {
          display: flex;
          align-items: center;
          gap: 6px;
          font-style: italic;
          color: var(--text-muted);
          background: var(--surface-2);
          font-size: 13px;
        }
        .deleted-icon { opacity: 0.5; }
        .system-msg {
          display: flex;
          justify-content: center;
          margin: 8px 0;
        }
        .system-msg span {
          font-size: 12px;
          color: var(--text-muted);
          background: var(--surface-2);
          border-radius: var(--radius-full);
          padding: 3px 12px;
          border: 1px solid var(--border);
        }
        .reactions-bar {
          display: flex;
          flex-wrap: wrap;
          gap: 4px;
          margin-top: 4px;
          padding-left: 4px;
        }
        .reactions-bar.me { justify-content: flex-end; padding-right: 4px; padding-left: 0; }
        .reaction-chip {
          display: flex;
          align-items: center;
          gap: 3px;
          background: var(--surface-2);
          border: 1px solid var(--border);
          border-radius: var(--radius-full);
          padding: 2px 8px;
          font-size: 13px;
          cursor: pointer;
          transition: all var(--duration-fast);
        }
        .reaction-chip.mine {
          background: var(--accent-dim);
          border-color: var(--border-accent);
        }
        .reaction-chip:hover { border-color: var(--accent); }
        .msg-actions {
          display: flex;
          gap: 2px;
          background: var(--surface-1);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          padding: 3px;
          box-shadow: var(--shadow-sm);
          position: absolute;
          bottom: 100%;
          left: 38px;
          z-index: 10;
          margin-bottom: 4px;
        }
        .msg-actions.me { left: auto; right: 0; }
        .action-btn {
          width: 28px; height: 28px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: none;
          border: none;
          border-radius: 6px;
          cursor: pointer;
          color: var(--text-secondary);
          transition: all var(--duration-fast);
          font-size: 13px;
        }
        .action-btn:hover { background: var(--surface-2); color: var(--text-primary); }
        .action-btn.danger:hover { background: rgba(255,94,125,0.15); color: var(--danger); }
        .reaction-picker {
          position: absolute;
          bottom: calc(100% + 32px);
          left: 38px;
          display: flex;
          gap: 4px;
          background: var(--surface-1);
          border: 1px solid var(--border);
          border-radius: var(--radius-full);
          padding: 6px 10px;
          box-shadow: var(--shadow-md);
          z-index: 20;
        }
        .reaction-picker.me { left: auto; right: 0; }
        .quick-reaction {
          background: none;
          border: none;
          font-size: 20px;
          cursor: pointer;
          border-radius: 50%;
          width: 32px; height: 32px;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: transform var(--duration-fast);
        }
        .quick-reaction:hover { transform: scale(1.3); }
        .edit-wrap { max-width: min(72%, 500px); }
        .edit-input {
          width: 100%;
          background: var(--surface-2);
          border: 1px solid var(--accent);
          border-radius: var(--radius-md);
          color: var(--text-primary);
          font-size: 14px;
          padding: 8px 12px;
          resize: none;
          outline: none;
          min-height: 60px;
          box-shadow: 0 0 0 3px var(--accent-dim);
        }
        .edit-actions { display: flex; gap: 6px; margin-top: 6px; justify-content: flex-end; }
      `}</style>
    </div>
  );
}

function formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

const EmojiIcon = () => <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M8 13s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>;
const ReplyIcon = () => <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg>;
const EditIcon = () => <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>;
const TrashIcon = () => <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>;
const FileIcon = () => <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>;
const VoiceIcon = () => <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>;
