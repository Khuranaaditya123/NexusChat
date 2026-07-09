import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { format } from 'date-fns';
import socketService from '../../services/socket';

export default function ConversationHeader({ conversation, myId, onBack }) {
  const { onlineUsers } = useSelector(s => s.chat);
  const [showInfo, setShowInfo] = useState(false);
  const [inCall, setInCall] = useState(false);

  const isGroup = conversation.type === 'group';
  const otherUser = !isGroup
    ? conversation.participants?.find(p => p.user?._id !== myId)?.user
    : null;

  const name = isGroup
    ? conversation.name
    : otherUser?.displayName || otherUser?.phone || 'Unknown';

  const avatarColor = isGroup
    ? conversation.avatarColor || 'var(--accent)'
    : otherUser?.avatarColor || 'var(--accent)';

  const initials = name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '?';

  const isOnline = otherUser
    ? (onlineUsers[otherUser._id]?.isOnline ?? otherUser.isOnline)
    : false;

  const lastSeen = otherUser
    ? (onlineUsers[otherUser._id]?.lastSeen ?? otherUser.lastSeen)
    : null;

  const subtitle = isGroup
    ? `${conversation.participants?.filter(p => p.isActive).length || 0} members`
    : isOnline
      ? 'Active now'
      : lastSeen
        ? `Last seen ${format(new Date(lastSeen), 'MMM d, h:mm a')}`
        : 'Offline';

  const handleCall = (type) => {
    if (inCall) return;
    setInCall(true);
    socketService.initiateCall({
      conversationId: conversation._id,
      type,
      targetUserId: otherUser?._id,
    });
  };

  return (
    <div className="conv-header">
      {/* Back button (mobile) */}
      <button className="back-arrow-btn" onClick={onBack}>
        <ArrowLeftIcon />
      </button>

      {/* Avatar + info */}
      <div className="header-identity">
        <div className="avatar-wrap">
          <div className="avatar avatar-md" style={{ background: avatarColor }}>
            {initials}
          </div>
          {!isGroup && isOnline && <div className="online-dot" />}
        </div>
        <div className="header-text">
          <span className="header-name">{name}</span>
          <span className={`header-sub ${isOnline && !isGroup ? 'online' : ''}`}>
            {subtitle}
          </span>
        </div>
      </div>

      {/* Header actions */}
      <div className="header-actions">
        <button
          className="btn-icon"
          onClick={() => handleCall('audio')}
          title="Audio call"
        >
          <PhoneIcon />
        </button>
        <button
          className="btn-icon"
          onClick={() => handleCall('video')}
          title="Video call"
        >
          <VideoIcon />
        </button>
        <button
          className="btn-icon"
          onClick={() => setShowInfo(p => !p)}
          title="Conversation info"
        >
          <InfoIcon />
        </button>
      </div>

      {/* Info panel */}
      {showInfo && (
        <div className="info-panel fade-in">
          <div className="info-panel-header">
            <span className="info-panel-title">
              {isGroup ? 'Group Info' : 'Contact Info'}
            </span>
            <button className="btn-icon" onClick={() => setShowInfo(false)}>
              <CloseIcon />
            </button>
          </div>

          <div className="info-avatar-section">
            <div className="avatar avatar-xl" style={{ background: avatarColor }}>
              {initials}
            </div>
            <h3 className="info-name">{name}</h3>
            {!isGroup && otherUser?.username && (
              <span className="info-username">@{otherUser.username}</span>
            )}
            {!isGroup && otherUser?.bio && (
              <p className="info-bio">{otherUser.bio}</p>
            )}
            {isGroup && conversation.description && (
              <p className="info-bio">{conversation.description}</p>
            )}
          </div>

          {isGroup && (
            <div className="info-members">
              <div className="info-section-title">
                Members ({conversation.participants?.filter(p => p.isActive).length})
              </div>
              {conversation.participants?.filter(p => p.isActive).map(p => (
                <div key={p.user?._id} className="info-member-row">
                  <div className="avatar avatar-sm" style={{ background: p.user?.avatarColor || 'var(--accent)' }}>
                    {(p.user?.displayName?.[0] || '?').toUpperCase()}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 500 }}>
                      {p.user?.displayName || p.user?.phone}
                      {p.user?._id === myId && <span style={{ color: 'var(--text-muted)', fontSize: 11 }}> (you)</span>}
                    </div>
                    {p.user?.username && (
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>@{p.user.username}</div>
                    )}
                  </div>
                  {p.role !== 'member' && (
                    <span className="tag">{p.role}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <style>{`
        .conv-header {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px 16px;
          border-bottom: 1px solid var(--border);
          background: var(--bg-surface);
          flex-shrink: 0;
          position: relative;
          z-index: 20;
          min-height: 60px;
        }
        .back-arrow-btn {
          width: 32px; height: 32px;
          display: none;
          align-items: center;
          justify-content: center;
          background: none;
          border: none;
          color: var(--text-secondary);
          cursor: pointer;
          border-radius: 8px;
          flex-shrink: 0;
        }
        .back-arrow-btn:hover { background: var(--surface-2); color: var(--text-primary); }
        @media (max-width: 768px) { .back-arrow-btn { display: flex; } }
        .header-identity {
          display: flex;
          align-items: center;
          gap: 10px;
          flex: 1;
          min-width: 0;
          cursor: pointer;
        }
        .header-text { display: flex; flex-direction: column; min-width: 0; }
        .header-name { font-size: 15px; font-weight: 600; color: var(--text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .header-sub { font-size: 12px; color: var(--text-muted); }
        .header-sub.online { color: var(--success); }
        .header-actions { display: flex; gap: 4px; flex-shrink: 0; }
        .info-panel {
          position: absolute;
          top: 100%;
          right: 0;
          width: min(320px, 90vw);
          background: var(--surface-1);
          border: 1px solid var(--border);
          border-radius: 0 0 var(--radius-lg) var(--radius-lg);
          box-shadow: var(--shadow-md);
          z-index: 100;
          max-height: 70vh;
          overflow-y: auto;
        }
        .info-panel-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 14px 16px;
          border-bottom: 1px solid var(--border);
        }
        .info-panel-title { font-weight: 600; font-size: 14px; }
        .info-avatar-section {
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 20px 16px;
          gap: 6px;
        }
        .info-name { font-family: var(--font-display); font-size: 18px; font-weight: 700; text-align: center; }
        .info-username { font-size: 13px; color: var(--accent-bright); }
        .info-bio { font-size: 13px; color: var(--text-secondary); text-align: center; line-height: 1.5; }
        .info-members { padding: 0 12px 16px; }
        .info-section-title { font-size: 11px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.8px; padding: 8px 4px; }
        .info-member-row {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 8px 4px;
          border-radius: var(--radius-sm);
          transition: background var(--duration-fast);
        }
        .info-member-row:hover { background: var(--surface-2); }
      `}</style>
    </div>
  );
}

const ArrowLeftIcon = () => <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg>;
const PhoneIcon = () => <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12 19.79 19.79 0 0 1 1.61 3.39 2 2 0 0 1 3.6 1.22h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 8.78a16 16 0 0 0 6.29 6.29l.95-.95a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>;
const VideoIcon = () => <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>;
const InfoIcon = () => <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>;
const CloseIcon = () => <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>;
