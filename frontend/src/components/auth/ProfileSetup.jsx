import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { setupProfile } from '../../store/slices/authSlice';

const AVATAR_COLORS = ['#6C63FF','#FF6584','#43D9AD','#FFB547','#4FC3F7','#FF7043','#66BB6A','#AB47BC'];

export default function ProfileSetup() {
  const dispatch = useDispatch();
  const { isLoading, error } = useSelector(s => s.auth);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [avatarColor, setAvatarColor] = useState(AVATAR_COLORS[0]);

  const initials = displayName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '?';

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    dispatch(setupProfile({ displayName: displayName.trim(), username: username.trim() || undefined, bio: bio.trim() }));
  };

  return (
    <div className="setup-page">
      <div className="auth-ambient">
        <div className="ambient-orb orb-1" />
        <div className="ambient-orb orb-2" />
      </div>
      <div className="setup-card fade-in">
        <div className="setup-header">
          <div className="auth-logo-mark" style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--accent)', boxShadow: '0 0 16px var(--accent-glow)' }} />
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 20 }}>nexus</span>
        </div>

        <h2 className="setup-title">Set up your profile</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 28, fontSize: 14 }}>
          Choose how others see you on Nexus
        </p>

        {/* Avatar preview */}
        <div className="avatar-setup">
          <div className="avatar avatar-xl" style={{ background: avatarColor }}>
            {initials}
          </div>
          <div className="color-picker">
            {AVATAR_COLORS.map(color => (
              <button
                key={color}
                type="button"
                className={`color-dot ${avatarColor === color ? 'selected' : ''}`}
                style={{ background: color }}
                onClick={() => setAvatarColor(color)}
              />
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="setup-form">
          <div className="field-group">
            <label className="field-label">Display Name *</label>
            <input
              className="input"
              type="text"
              placeholder="How should people call you?"
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
              maxLength={50}
              autoFocus
            />
          </div>

          <div className="field-group">
            <label className="field-label">Username <span style={{ color: 'var(--text-muted)' }}>(optional)</span></label>
            <div className="username-wrap">
              <span className="username-at">@</span>
              <input
                className="input username-input"
                type="text"
                placeholder="unique_handle"
                value={username}
                onChange={e => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''))}
                maxLength={30}
              />
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">Bio <span style={{ color: 'var(--text-muted)' }}>(optional)</span></label>
            <textarea
              className="input"
              placeholder="A few words about yourself…"
              value={bio}
              onChange={e => setBio(e.target.value)}
              maxLength={200}
              rows={3}
              style={{ resize: 'none', lineHeight: 1.5 }}
            />
            <span style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'right', display: 'block', marginTop: 4 }}>
              {bio.length}/200
            </span>
          </div>

          {error && <p className="auth-error">{error}</p>}

          <button
            className="btn btn-primary"
            type="submit"
            disabled={isLoading || !displayName.trim()}
            style={{ width: '100%', height: 46, fontSize: 15 }}
          >
            {isLoading ? <span className="btn-spinner" /> : null}
            {isLoading ? 'Creating profile…' : 'Enter Nexus →'}
          </button>
        </form>
      </div>

      <style>{`
        .setup-page {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
          overflow: hidden;
          background: var(--bg-base);
        }
        .setup-card {
          position: relative;
          z-index: 1;
          width: min(440px, calc(100vw - 32px));
          background: var(--surface-1);
          border: 1px solid var(--border-bright);
          border-radius: 24px;
          padding: 40px;
          box-shadow: 0 0 80px rgba(124,92,252,0.12), var(--shadow-md);
        }
        .setup-header {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-bottom: 28px;
        }
        .setup-title {
          font-family: var(--font-display);
          font-size: 22px;
          font-weight: 700;
          margin-bottom: 6px;
        }
        .avatar-setup {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 16px;
          margin-bottom: 28px;
        }
        .color-picker {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
          justify-content: center;
        }
        .color-dot {
          width: 24px; height: 24px;
          border-radius: 50%;
          border: 2px solid transparent;
          cursor: pointer;
          transition: all var(--duration-fast);
        }
        .color-dot.selected {
          border-color: white;
          transform: scale(1.2);
          box-shadow: 0 0 8px currentColor;
        }
        .setup-form { display: flex; flex-direction: column; gap: 16px; }
        .field-group { display: flex; flex-direction: column; gap: 6px; }
        .field-label { font-size: 13px; font-weight: 500; color: var(--text-secondary); }
        .username-wrap { position: relative; }
        .username-at {
          position: absolute;
          left: 12px; top: 50%;
          transform: translateY(-50%);
          color: var(--text-muted);
          font-size: 14px;
          pointer-events: none;
        }
        .username-input { padding-left: 26px; }
      `}</style>
    </div>
  );
}
