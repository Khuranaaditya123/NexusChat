import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { logout } from '../../store/slices/authSlice';
import { formatDistanceToNow } from 'date-fns';
import NewChatModal from './NewChatModal';

export default function Sidebar({ onSelectConversation }) {
  const dispatch = useDispatch();
  const { user } = useSelector(s => s.auth);
  const { conversations, activeConversationId, unreadCounts, onlineUsers } = useSelector(s => s.chat);
  const [search, setSearch] = useState('');
  const [showNewChat, setShowNewChat] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  const filtered = conversations.filter(c => {
    if (!search) return true;
    const name = getConvName(c, user._id);
    return name.toLowerCase().includes(search.toLowerCase());
  });

  const totalUnread = Object.values(unreadCounts).reduce((a, b) => a + b, 0);

  return (
    <div className="sidebar">
      {/* Header */}
      <div className="sidebar-header">
        <div className="sidebar-brand">
          <div className="logo-mark-sm" />
          <span className="brand-name">nexus</span>
          {totalUnread > 0 && <span className="badge">{totalUnread > 99 ? '99+' : totalUnread}</span>}
        </div>
        <div className="sidebar-actions">
          <button
            className="btn-icon"
            onClick={() => setShowNewChat(true)}
            data-tooltip="New chat"
          >
            <PenIcon />
          </button>
          <button
            className="btn-icon"
            onClick={() => setShowProfile(p => !p)}
            data-tooltip="Profile"
          >
            <div className="avatar avatar-sm" style={{ background: user?.avatarColor || 'var(--accent)' }}>
              {getInitials(user?.displayName || user?.phone)}
            </div>
          </button>
        </div>
      </div>

      {/* Profile dropdown */}
      {showProfile && (
        <div className="profile-dropdown fade-in">
          <div className="profile-info">
            <div className="avatar avatar-md" style={{ background: user?.avatarColor }}>
              {getInitials(user?.displayName)}
            </div>
            <div>
              <div className="profile-name">{user?.displayName || 'No name'}</div>
              <div className="profile-phone">{user?.phone}</div>
            </div>
          </div>
          <div className="divider" />
          <button className="dropdown-item" onClick={() => dispatch(logout())}>
            <LogoutIcon /> Sign out
          </button>
          <button className="dropdown-item danger" onClick={() => dispatch(logout(true))}>
            <LogoutAllIcon /> Sign out all devices
          </button>
        </div>
      )}

      {/* Search */}
      <div className="sidebar-search">
        <div className="search-wrap">
          <SearchIcon />
          <input
            className="search-input"
            placeholder="Search conversations…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          {search && (
            <button className="search-clear" onClick={() => setSearch('')}>×</button>
          )}
        </div>
      </div>

      {/* Conversations list */}
      <div className="conv-list">
        {filtered.length === 0 && (
          <div className="conv-empty">
            {search ? 'No conversations found' : (
              <div className="conv-empty-cta">
                <div className="empty-icon"><ChatBubbleIcon /></div>
                <p>Start a conversation</p>
                <button className="btn btn-primary" onClick={() => setShowNewChat(true)} style={{ marginTop: 12, fontSize: 13, padding: '8px 16px' }}>
                  New Chat
                </button>
              </div>
            )}
          </div>
        )}

        {filtered.map(conv => {
          const name = getConvName(conv, user._id);
          const avatar = getConvAvatar(conv, user._id);
          const color = getConvColor(conv, user._id);
          const lastMsg = conv.lastMessage;
          const isActive = conv._id === activeConversationId;
          const unread = unreadCounts[conv._id] || 0;
          const otherUser = getOtherUser(conv, user._id);
          const isOnline = otherUser
            ? (onlineUsers[otherUser._id]?.isOnline ?? otherUser.isOnline)
            : false;

          return (
            <button
              key={conv._id}
              className={`conv-item ${isActive ? 'active' : ''} ${unread > 0 ? 'unread' : ''}`}
              onClick={() => onSelectConversation(conv._id)}
            >
              <div className="avatar-wrap">
                <div className="avatar avatar-md" style={{ background: color }}>
                  {avatar ? <img src={avatar} alt={name} /> : getInitials(name)}
                </div>
                {conv.type === 'direct' && isOnline && <div className="online-dot" />}
              </div>

              <div className="conv-info">
                <div className="conv-row1">
                  <span className="conv-name">{name}</span>
                  {lastMsg?.timestamp && (
                    <span className="conv-time">
                      {formatDistanceToNow(new Date(lastMsg.timestamp), { addSuffix: false })}
                    </span>
                  )}
                </div>
                <div className="conv-row2">
                  <span className="conv-preview">
                    {lastMsg
                      ? lastMsg.type === 'text'
                        ? lastMsg.content?.slice(0, 50)
                        : `📎 ${lastMsg.type}`
                      : 'No messages yet'}
                  </span>
                  {unread > 0 && (
                    <span className="badge" style={{ flexShrink: 0 }}>
                      {unread > 99 ? '99+' : unread}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {showNewChat && <NewChatModal onClose={() => setShowNewChat(false)} />}

      <style>{`
        .sidebar {
          display: flex;
          flex-direction: column;
          height: 100%;
          position: relative;
        }
        .sidebar-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 16px 16px 12px;
          border-bottom: 1px solid var(--border);
          flex-shrink: 0;
        }
        .sidebar-brand {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .logo-mark-sm {
          width: 24px; height: 24px;
          background: var(--accent);
          border-radius: 7px;
          box-shadow: 0 0 12px var(--accent-glow);
        }
        .brand-name {
          font-family: var(--font-display);
          font-weight: 700;
          font-size: 18px;
          letter-spacing: -0.3px;
        }
        .sidebar-actions { display: flex; gap: 4px; align-items: center; }
        .profile-dropdown {
          position: absolute;
          top: 58px;
          right: 12px;
          z-index: 100;
          background: var(--surface-1);
          border: 1px solid var(--border-bright);
          border-radius: var(--radius-lg);
          padding: 12px;
          min-width: 220px;
          box-shadow: var(--shadow-md);
        }
        .profile-info { display: flex; align-items: center; gap: 10px; padding: 4px 0 8px; }
        .profile-name { font-weight: 600; font-size: 14px; }
        .profile-phone { color: var(--text-muted); font-size: 12px; }
        .dropdown-item {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 100%;
          padding: 8px;
          background: none;
          border: none;
          border-radius: var(--radius-sm);
          color: var(--text-secondary);
          font-size: 13px;
          cursor: pointer;
          transition: all var(--duration-fast);
          text-align: left;
        }
        .dropdown-item:hover { background: var(--surface-2); color: var(--text-primary); }
        .dropdown-item.danger { color: var(--danger); }
        .dropdown-item.danger:hover { background: rgba(255,94,125,0.1); }
        .sidebar-search { padding: 10px 12px; flex-shrink: 0; }
        .search-wrap {
          position: relative;
          display: flex;
          align-items: center;
        }
        .search-wrap svg {
          position: absolute;
          left: 10px;
          color: var(--text-muted);
          flex-shrink: 0;
        }
        .search-input {
          width: 100%;
          background: var(--surface-2);
          border: 1px solid var(--border);
          border-radius: var(--radius-full);
          color: var(--text-primary);
          font-size: 13px;
          padding: 8px 32px 8px 34px;
          outline: none;
          transition: border-color var(--duration-fast);
        }
        .search-input::placeholder { color: var(--text-muted); }
        .search-input:focus { border-color: var(--accent); }
        .search-clear {
          position: absolute;
          right: 10px;
          background: none;
          border: none;
          color: var(--text-muted);
          font-size: 16px;
          cursor: pointer;
          line-height: 1;
        }
        .conv-list {
          flex: 1;
          overflow-y: auto;
          padding: 4px 6px;
        }
        .conv-empty {
          display: flex;
          align-items: center;
          justify-content: center;
          height: 200px;
          color: var(--text-muted);
          font-size: 13px;
        }
        .conv-empty-cta { text-align: center; }
        .empty-icon {
          width: 48px; height: 48px;
          background: var(--surface-2);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 10px;
          color: var(--text-muted);
        }
        .conv-item {
          display: flex;
          align-items: center;
          gap: 10px;
          width: 100%;
          padding: 10px;
          border-radius: var(--radius-md);
          border: none;
          background: transparent;
          cursor: pointer;
          text-align: left;
          transition: background var(--duration-fast);
          position: relative;
        }
        .conv-item:hover { background: var(--surface-hover); }
        .conv-item.active {
          background: var(--accent-dim);
          border: 1px solid var(--border-accent);
        }
        .conv-item.unread .conv-name { font-weight: 600; color: var(--text-primary); }
        .conv-item.unread .conv-preview { color: var(--text-secondary); }
        .conv-info { flex: 1; min-width: 0; }
        .conv-row1 { display: flex; justify-content: space-between; align-items: center; margin-bottom: 3px; }
        .conv-name { font-size: 14px; font-weight: 500; color: var(--text-primary); truncate; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .conv-time { font-size: 11px; color: var(--text-muted); flex-shrink: 0; margin-left: 6px; }
        .conv-row2 { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
        .conv-preview { font-size: 13px; color: var(--text-muted); flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      `}</style>
    </div>
  );
}

// Helpers
function getConvName(conv, myId) {
  if (conv.type === 'group') return conv.name || 'Group';
  const other = conv.participants?.find(p => p.user?._id !== myId);
  return other?.user?.displayName || other?.user?.phone || 'Unknown';
}
function getConvAvatar(conv, myId) {
  if (conv.type === 'group') return conv.avatar;
  const other = conv.participants?.find(p => p.user?._id !== myId);
  return other?.user?.avatar;
}
function getConvColor(conv, myId) {
  if (conv.type === 'group') return conv.avatarColor || 'var(--accent)';
  const other = conv.participants?.find(p => p.user?._id !== myId);
  return other?.user?.avatarColor || 'var(--accent)';
}
function getOtherUser(conv, myId) {
  if (conv.type !== 'direct') return null;
  const p = conv.participants?.find(p => p.user?._id !== myId);
  return p?.user || null;
}
function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
}

// Icons
const SearchIcon = () => <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>;
const PenIcon = () => <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>;
const LogoutIcon = () => <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>;
const LogoutAllIcon = () => <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/></svg>;
const ChatBubbleIcon = () => <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>;
