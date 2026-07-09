import React, { useState, useEffect, useRef } from 'react';
import { useDispatch } from 'react-redux';
import { userAPI } from '../../services/api';
import { startDirectChat, createGroup } from '../../store/slices/chatSlice';

export default function NewChatModal({ onClose }) {
  const dispatch = useDispatch();
  const [tab, setTab] = useState('direct'); // 'direct' | 'group'
  const [query, setQuery] = useState('');
  const [contacts, setContacts] = useState([]); // registered users who are in *your* contacts
  const [loadingContacts, setLoadingContacts] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [selected, setSelected] = useState([]); // for group
  const [groupName, setGroupName] = useState('');
  const [creating, setCreating] = useState(false);
  const searchTimer = useRef(null);

  const loadContacts = async () => {
    setLoadingContacts(true);
    try {
      const { data } = await userAPI.getMe();
      const list = (data.user?.contacts || [])
        .map((c) => c.user)
        .filter(Boolean);
      setContacts(list);
    } catch (_) {
      setContacts([]);
    }
    setLoadingContacts(false);
  };

  useEffect(() => { loadContacts(); }, []);

  // Uses the browser Contacts Picker API (navigator.contacts.select) to read
  // phone numbers from the device's real contact list, then matches them
  // against registered users on the backend.
  // NOTE: only supported on Android Chrome/Samsung Internet over HTTPS (or
  // localhost). Not supported on iOS Safari or desktop browsers.
  const handleSyncContacts = async () => {
    setSyncMessage('');
    if (!('contacts' in navigator) || !('ContactsManager' in window)) {
      setSyncMessage('Your browser doesn\'t support reading contacts. This only works in Chrome on Android.');
      return;
    }
    try {
      setSyncing(true);
      const props = ['tel'];
      const opts = { multiple: true };
      const picked = await navigator.contacts.select(props, opts);
      const phones = picked.flatMap((c) => c.tel || []);
      if (phones.length === 0) {
        setSyncMessage('No phone numbers found in the selected contacts.');
        setSyncing(false);
        return;
      }
      const { data } = await userAPI.syncContacts(phones);
      setSyncMessage(`Found ${data.matched.length} of your contacts already on Nexus.`);
      await loadContacts();
    } catch (err) {
      if (err?.name === 'SecurityError') {
        setSyncMessage('Contact access was blocked or dismissed.');
      } else {
        setSyncMessage('Could not read contacts.');
      }
    }
    setSyncing(false);
  };

  const filteredContacts = query.trim().length === 0
    ? contacts
    : contacts.filter((u) =>
        (u.displayName || '').toLowerCase().includes(query.toLowerCase()) ||
        (u.username || '').toLowerCase().includes(query.toLowerCase()) ||
        (u.phone || '').includes(query)
      );

  const handleDirectChat = async (userId) => {
    setCreating(true);
    await dispatch(startDirectChat(userId));
    setCreating(false);
    onClose();
  };

  const handleCreateGroup = async () => {
    if (!groupName.trim() || selected.length < 1) return;
    setCreating(true);
    await dispatch(createGroup({
      name: groupName.trim(),
      participantIds: selected.map(u => u._id),
    }));
    setCreating(false);
    onClose();
  };

  const toggleSelect = (user) => {
    setSelected(prev => {
      const exists = prev.find(u => u._id === user._id);
      return exists ? prev.filter(u => u._id !== user._id) : [...prev, user];
    });
  };

  return (
    <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" style={{ maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}>
        <div className="modal-header">
          <span className="modal-title">
            {tab === 'direct' ? 'New Chat' : 'New Group'}
          </span>
          <button className="btn-icon" onClick={onClose}><CloseIcon /></button>
        </div>

        {/* Tabs */}
        <div className="nc-tabs">
          <button
            className={`nc-tab ${tab === 'direct' ? 'active' : ''}`}
            onClick={() => setTab('direct')}
          >
            <ChatIcon /> Direct
          </button>
          <button
            className={`nc-tab ${tab === 'group' ? 'active' : ''}`}
            onClick={() => setTab('group')}
          >
            <GroupIcon /> Group
          </button>
        </div>

        {/* Group name input */}
        {tab === 'group' && (
          <input
            className="input"
            placeholder="Group name…"
            value={groupName}
            onChange={e => setGroupName(e.target.value)}
            style={{ margin: '0 0 12px' }}
          />
        )}

        {/* Selected chips for group */}
        {tab === 'group' && selected.length > 0 && (
          <div className="selected-chips">
            {selected.map(u => (
              <div key={u._id} className="selected-chip">
                <div className="avatar avatar-sm" style={{ background: u.avatarColor || 'var(--accent)', width: 20, height: 20, fontSize: 9 }}>
                  {(u.displayName?.[0] || '?').toUpperCase()}
                </div>
                <span>{u.displayName || u.phone}</span>
                <button onClick={() => toggleSelect(u)}>×</button>
              </div>
            ))}
          </div>
        )}

        {/* Sync contacts button */}
        <button
          className="btn"
          onClick={handleSyncContacts}
          disabled={syncing}
          style={{ marginBottom: 10 }}
        >
          {syncing ? 'Reading contacts…' : '📇 Sync phone contacts'}
        </button>
        {syncMessage && (
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10 }}>{syncMessage}</div>
        )}

        {/* Search within your contacts */}
        <div className="search-wrap" style={{ marginBottom: 12 }}>
          <SearchIcon />
          <input
            className="search-input"
            placeholder="Search your contacts…"
            value={query}
            onChange={e => setQuery(e.target.value)}
            autoFocus
          />
        </div>

        {/* Results */}
        <div className="nc-results">
          {loadingContacts && (
            <div className="nc-loading">
              <div className="mini-spinner" style={{ borderTopColor: 'var(--accent)' }} />
              <span>Loading contacts…</span>
            </div>
          )}

          {!loadingContacts && filteredContacts.length === 0 && (
            <div className="nc-empty">
              {contacts.length === 0
                ? 'No contacts yet. Tap "Sync phone contacts" — you can only chat with people saved in your contacts who are also on Nexus.'
                : `No contacts match "${query}"`}
            </div>
          )}

          {filteredContacts.map(user => {
            const isSelectedForGroup = selected.some(u => u._id === user._id);
            return (
              <button
                key={user._id}
                className={`nc-user-row ${isSelectedForGroup ? 'selected' : ''}`}
                onClick={() => tab === 'direct' ? handleDirectChat(user._id) : toggleSelect(user)}
                disabled={creating}
              >
                <div className="avatar-wrap">
                  <div className="avatar avatar-md" style={{ background: user.avatarColor || 'var(--accent)' }}>
                    {(user.displayName?.[0] || '?').toUpperCase()}
                  </div>
                  {user.isOnline && <div className="online-dot" />}
                </div>
                <div style={{ flex: 1, textAlign: 'left', minWidth: 0 }}>
                  <div style={{ fontWeight: 500, fontSize: 14 }}>
                    {user.displayName || user.phone}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {user.username ? `@${user.username}` : user.phone}
                  </div>
                </div>
                {tab === 'group' && (
                  <div className={`check-circle ${isSelectedForGroup ? 'checked' : ''}`}>
                    {isSelectedForGroup && <CheckIcon />}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Create group button */}
        {tab === 'group' && (
          <button
            className="btn btn-primary"
            onClick={handleCreateGroup}
            disabled={creating || !groupName.trim() || selected.length < 1}
            style={{ marginTop: 12 }}
          >
            {creating ? 'Creating…' : `Create Group (${selected.length} selected)`}
          </button>
        )}
      </div>

      <style>{`
        .nc-tabs {
          display: flex;
          gap: 6px;
          margin-bottom: 16px;
        }
        .nc-tab {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 8px;
          border-radius: var(--radius-md);
          border: 1px solid var(--border);
          background: transparent;
          color: var(--text-secondary);
          font-size: 13px;
          font-weight: 500;
          cursor: pointer;
          transition: all var(--duration-fast);
        }
        .nc-tab.active {
          background: var(--accent-dim);
          border-color: var(--border-accent);
          color: var(--accent-bright);
        }
        .nc-tab:hover:not(.active) { background: var(--surface-2); }
        .selected-chips {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-bottom: 12px;
        }
        .selected-chip {
          display: flex;
          align-items: center;
          gap: 5px;
          background: var(--accent-dim);
          border: 1px solid var(--border-accent);
          border-radius: var(--radius-full);
          padding: 3px 8px 3px 5px;
          font-size: 12px;
          color: var(--accent-bright);
        }
        .selected-chip button {
          background: none; border: none;
          color: inherit; cursor: pointer;
          font-size: 14px; line-height: 1;
        }
        .nc-results { flex: 1; overflow-y: auto; min-height: 100px; }
        .nc-loading {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 20px;
          color: var(--text-muted);
          font-size: 13px;
        }
        .nc-empty {
          text-align: center;
          padding: 24px;
          color: var(--text-muted);
          font-size: 13px;
        }
        .nc-user-row {
          display: flex;
          align-items: center;
          gap: 10px;
          width: 100%;
          padding: 10px;
          border-radius: var(--radius-md);
          border: 1px solid transparent;
          background: transparent;
          cursor: pointer;
          transition: all var(--duration-fast);
        }
        .nc-user-row:hover { background: var(--surface-2); }
        .nc-user-row.selected {
          background: var(--accent-dim);
          border-color: var(--border-accent);
        }
        .check-circle {
          width: 22px; height: 22px;
          border-radius: 50%;
          border: 2px solid var(--border);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          transition: all var(--duration-fast);
        }
        .check-circle.checked {
          background: var(--accent);
          border-color: var(--accent);
          color: white;
        }
      `}</style>
    </div>
  );
}

const CloseIcon = () => <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>;
const SearchIcon = () => <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>;
const ChatIcon = () => <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>;
const GroupIcon = () => <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>;
const CheckIcon = () => <svg width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>;
