import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { messageAPI, uploadAPI } from '../../services/api';
import socketService from '../../services/socket';
import { addMessage } from '../../store/slices/chatSlice';
import { v4 as uuidv4 } from 'uuid';

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

export default function MessageInput({ conversationId, replyTo, onClearReply, onScrollToBottom }) {
  const dispatch = useDispatch();
  const [content, setContent] = useState('');
  const [sending, setSending] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const isTypingRef = useRef(false);

  // Focus input when reply changes
  useEffect(() => {
    if (replyTo) inputRef.current?.focus();
  }, [replyTo]);

  const sendTyping = useCallback((isTyping) => {
    if (isTypingRef.current === isTyping) return;
    isTypingRef.current = isTyping;
    socketService.sendTyping(conversationId, isTyping);
  }, [conversationId]);

  const handleContentChange = (e) => {
    setContent(e.target.value);
    // Typing indicator
    sendTyping(true);
    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => sendTyping(false), 2000);
    // Auto-resize
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(e.target.scrollHeight, 160) + 'px';
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSend = async () => {
    const text = content.trim();
    if (!text && attachments.length === 0) return;
    if (sending) return;

    setSending(true);
    sendTyping(false);

    const tempId = uuidv4();

    try {
      // Upload any attached files first, so we can send real URLs, not local file objects
      let uploadedAttachments = [];
      if (attachments.length > 0) {
        uploadedAttachments = await Promise.all(
          attachments.map(async (file) => {
            const { data } = await uploadAPI.uploadFile(file);
            return data.attachment;
          })
        );
      }

      // Send via HTTP API for reliability
      const payload = {
        content: text,
        type: attachments.length > 0 ? getAttachmentType(attachments[0]) : 'text',
        replyTo: replyTo?._id,
        attachments: uploadedAttachments,
      };

      const { data } = await messageAPI.sendMessage(conversationId, payload);

      if (data.success) {
        setContent('');
        setAttachments([]);
        onClearReply();
        if (inputRef.current) {
          inputRef.current.style.height = 'auto';
        }
        onScrollToBottom();
      }
    } catch (err) {
      console.error('Send message failed:', err);
      alert('Failed to send message. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files || []);
    const valid = files.filter(f => {
      if (f.size > MAX_FILE_SIZE) {
        alert(`${f.name} exceeds 50MB limit`);
        return false;
      }
      return true;
    });
    setAttachments(prev => [...prev, ...valid].slice(0, 5));
    e.target.value = '';
  };

  const removeAttachment = (idx) => {
    setAttachments(prev => prev.filter((_, i) => i !== idx));
  };

  const handleEmojiSelect = (emoji) => {
    const cursor = inputRef.current?.selectionStart || content.length;
    const newContent = content.slice(0, cursor) + emoji + content.slice(cursor);
    setContent(newContent);
    setShowEmojiPicker(false);
    inputRef.current?.focus();
  };

  const canSend = (content.trim() || attachments.length > 0) && !sending;

  return (
    <div className="msg-input-area">
      {/* Reply preview */}
      {replyTo && (
        <div className="reply-preview fade-in">
          <div className="reply-preview-bar" />
          <div className="reply-preview-content">
            <span className="reply-preview-sender">{replyTo.sender?.displayName}</span>
            <span className="reply-preview-text">
              {replyTo.type === 'text' ? replyTo.content?.slice(0, 80) : `📎 ${replyTo.type}`}
            </span>
          </div>
          <button className="reply-close" onClick={onClearReply}>×</button>
        </div>
      )}

      {/* Attachment previews */}
      {attachments.length > 0 && (
        <div className="attachment-previews fade-in">
          {attachments.map((file, i) => (
            <div key={i} className="attachment-chip">
              <span className="attachment-icon">{getFileIcon(file)}</span>
              <span className="attachment-name">{file.name}</span>
              <button className="attachment-remove" onClick={() => removeAttachment(i)}>×</button>
            </div>
          ))}
        </div>
      )}

      {/* Input row */}
      <div className="input-row">
        {/* Attachment button */}
        <button
          className="input-action-btn"
          onClick={() => fileInputRef.current?.click()}
          title="Attach file"
        >
          <AttachIcon />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.zip"
          onChange={handleFileSelect}
          style={{ display: 'none' }}
        />

        {/* Emoji button */}
        <div style={{ position: 'relative' }}>
          <button
            className="input-action-btn"
            onClick={() => setShowEmojiPicker(p => !p)}
            title="Emoji"
          >
            <EmojiIcon />
          </button>
          {showEmojiPicker && (
            <div className="simple-emoji-picker fade-in">
              {EMOJI_LIST.map(e => (
                <button key={e} className="emoji-btn" onClick={() => handleEmojiSelect(e)}>{e}</button>
              ))}
            </div>
          )}
        </div>

        {/* Text area */}
        <textarea
          ref={inputRef}
          className="msg-textarea"
          placeholder="Message…"
          value={content}
          onChange={handleContentChange}
          onKeyDown={handleKeyDown}
          rows={1}
          disabled={sending}
        />

        {/* Send button */}
        <button
          className={`send-btn ${canSend ? 'active' : ''}`}
          onClick={handleSend}
          disabled={!canSend}
          title="Send"
        >
          {sending ? <div className="mini-spinner" /> : <SendIcon />}
        </button>
      </div>

      <style>{`
        .msg-input-area {
          border-top: 1px solid var(--border);
          background: var(--bg-surface);
          flex-shrink: 0;
          padding: 8px 12px 12px;
        }
        .reply-preview {
          display: flex;
          align-items: center;
          gap: 10px;
          background: var(--surface-2);
          border-radius: var(--radius-md);
          padding: 8px 10px;
          margin-bottom: 8px;
          border: 1px solid var(--border-accent);
        }
        .reply-preview-bar {
          width: 3px;
          height: 100%;
          min-height: 32px;
          background: var(--accent);
          border-radius: 3px;
          flex-shrink: 0;
        }
        .reply-preview-content { flex: 1; min-width: 0; }
        .reply-preview-sender { font-size: 12px; font-weight: 600; color: var(--accent-bright); display: block; }
        .reply-preview-text { font-size: 13px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block; }
        .reply-close {
          background: none; border: none;
          color: var(--text-muted); font-size: 18px;
          cursor: pointer; line-height: 1;
          padding: 0 2px;
          flex-shrink: 0;
        }
        .reply-close:hover { color: var(--text-primary); }
        .attachment-previews {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-bottom: 8px;
        }
        .attachment-chip {
          display: flex;
          align-items: center;
          gap: 6px;
          background: var(--surface-2);
          border: 1px solid var(--border);
          border-radius: var(--radius-full);
          padding: 4px 10px 4px 8px;
          font-size: 12px;
          max-width: 200px;
        }
        .attachment-icon { font-size: 14px; }
        .attachment-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-secondary); }
        .attachment-remove {
          background: none; border: none;
          color: var(--text-muted); font-size: 14px;
          cursor: pointer; flex-shrink: 0;
        }
        .input-row {
          display: flex;
          align-items: flex-end;
          gap: 6px;
          background: var(--surface-2);
          border: 1px solid var(--border);
          border-radius: 22px;
          padding: 6px 6px 6px 10px;
          transition: border-color var(--duration-fast);
        }
        .input-row:focus-within {
          border-color: var(--border-bright);
          box-shadow: 0 0 0 3px var(--accent-dim);
        }
        .input-action-btn {
          width: 32px; height: 32px;
          border-radius: 50%;
          background: none;
          border: none;
          color: var(--text-muted);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all var(--duration-fast);
          flex-shrink: 0;
        }
        .input-action-btn:hover { color: var(--text-primary); background: var(--surface-3); }
        .msg-textarea {
          flex: 1;
          background: none;
          border: none;
          outline: none;
          color: var(--text-primary);
          font-family: var(--font-body);
          font-size: 14px;
          line-height: 1.5;
          resize: none;
          min-height: 20px;
          max-height: 160px;
          padding: 5px 0;
          overflow-y: auto;
        }
        .msg-textarea::placeholder { color: var(--text-muted); }
        .send-btn {
          width: 36px; height: 36px;
          border-radius: 50%;
          background: var(--surface-3);
          border: none;
          color: var(--text-muted);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all var(--duration-fast);
          flex-shrink: 0;
        }
        .send-btn.active {
          background: var(--accent);
          color: white;
          box-shadow: 0 0 16px var(--accent-glow);
        }
        .send-btn.active:hover { transform: scale(1.05); }
        .send-btn:disabled { cursor: default; }
        .simple-emoji-picker {
          position: absolute;
          bottom: calc(100% + 8px);
          left: 0;
          background: var(--surface-1);
          border: 1px solid var(--border);
          border-radius: var(--radius-lg);
          padding: 10px;
          display: flex;
          flex-wrap: wrap;
          gap: 4px;
          width: 260px;
          max-height: 200px;
          overflow-y: auto;
          box-shadow: var(--shadow-md);
          z-index: 50;
        }
        .emoji-btn {
          font-size: 20px;
          background: none;
          border: none;
          cursor: pointer;
          border-radius: 6px;
          width: 34px; height: 34px;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: transform var(--duration-fast);
        }
        .emoji-btn:hover { transform: scale(1.3); background: var(--surface-2); }
        .mini-spinner {
          width: 16px; height: 16px;
          border: 2px solid rgba(255,255,255,0.3);
          border-top-color: white;
          border-radius: 50%;
          animation: spin 0.7s linear infinite;
        }
      `}</style>
    </div>
  );
}

const EMOJI_LIST = [
  '😀','😂','🥰','😍','🤩','😎','🥳','😢','😭','😤',
  '😅','🤣','😊','😇','🙂','😏','😒','🙄','😬','🤔',
  '👍','👎','❤️','🔥','✨','💯','🎉','👏','🙌','💪',
  '😱','🤯','😴','🤗','😋','😛','🤪','🥴','😵','🤤',
  '🐶','🐱','🦊','🐼','🐨','🦁','🐸','🐧','🦄','🐉',
  '🍕','🍔','🍟','🌮','🍜','🍣','🍦','🎂','🍩','☕',
];

function getAttachmentType(file) {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('audio/')) return 'audio';
  return 'file';
}

function getFileIcon(file) {
  if (file.type.startsWith('image/')) return '🖼️';
  if (file.type.startsWith('video/')) return '🎬';
  if (file.type.startsWith('audio/')) return '🎵';
  if (file.type === 'application/pdf') return '📄';
  return '📎';
}

const AttachIcon = () => <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>;
const EmojiIcon = () => <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M8 13s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>;
const SendIcon = () => <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>;
