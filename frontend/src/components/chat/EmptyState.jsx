import React from 'react';

export default function EmptyState() {
  return (
    <div className="empty-state">
      <div className="empty-visual">
        <div className="orbit-ring ring-1" />
        <div className="orbit-ring ring-2" />
        <div className="orbit-ring ring-3" />
        <div className="empty-core">
          <NexusIcon />
        </div>
        <div className="orbit-dot dot-1" />
        <div className="orbit-dot dot-2" />
        <div className="orbit-dot dot-3" />
      </div>
      <h2 className="empty-title">Your messages live here</h2>
      <p className="empty-sub">
        Select a conversation from the sidebar or start a new one to begin messaging.
      </p>
      <div className="empty-features">
        <div className="feature-chip"><span>⚡</span> Real-time</div>
        <div className="feature-chip"><span>🔒</span> Encrypted</div>
        <div className="feature-chip"><span>🤖</span> AI-powered</div>
        <div className="feature-chip"><span>📱</span> Cross-device</div>
      </div>

      <style>{`
        .empty-state {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          height: 100%;
          gap: 20px;
          padding: 40px;
          position: relative;
          overflow: hidden;
        }
        .empty-state::before {
          content: '';
          position: absolute;
          inset: 0;
          background:
            radial-gradient(ellipse 60% 50% at 50% 40%, rgba(124,92,252,0.07) 0%, transparent 70%);
          pointer-events: none;
        }
        .empty-visual {
          position: relative;
          width: 180px;
          height: 180px;
          display: flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 8px;
        }
        .orbit-ring {
          position: absolute;
          border-radius: 50%;
          border: 1px solid var(--border);
          animation: spin linear infinite;
        }
        .ring-1 { width: 80px; height: 80px; animation-duration: 8s; border-color: rgba(124,92,252,0.3); }
        .ring-2 { width: 130px; height: 130px; animation-duration: 14s; animation-direction: reverse; }
        .ring-3 { width: 180px; height: 180px; animation-duration: 20s; border-color: rgba(67,217,173,0.15); }
        .empty-core {
          width: 56px; height: 56px;
          background: var(--accent);
          border-radius: 18px;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 0 40px var(--accent-glow);
          animation: float 4s ease-in-out infinite;
          z-index: 1;
        }
        .orbit-dot {
          position: absolute;
          width: 8px; height: 8px;
          border-radius: 50%;
          animation: orbit linear infinite;
        }
        .dot-1 { background: var(--accent); width: 8px; height: 8px; animation-duration: 8s; top: 50%; left: 50%; transform-origin: 40px 0; }
        .dot-2 { background: var(--mint); width: 6px; height: 6px; animation-duration: 14s; animation-direction: reverse; top: 50%; left: 50%; transform-origin: 65px 0; }
        .dot-3 { background: var(--warning); width: 5px; height: 5px; animation-duration: 20s; top: 50%; left: 50%; transform-origin: 90px 0; }
        @keyframes orbit {
          from { transform: rotate(0deg) translateX(var(--r, 40px)) rotate(0deg); }
          to { transform: rotate(360deg) translateX(var(--r, 40px)) rotate(-360deg); }
        }
        .empty-title {
          font-family: var(--font-display);
          font-size: 22px;
          font-weight: 700;
          color: var(--text-primary);
        }
        .empty-sub {
          font-size: 14px;
          color: var(--text-secondary);
          text-align: center;
          max-width: 320px;
          line-height: 1.6;
        }
        .empty-features {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
          justify-content: center;
          margin-top: 4px;
        }
        .feature-chip {
          display: flex;
          align-items: center;
          gap: 5px;
          padding: 5px 12px;
          background: var(--surface-1);
          border: 1px solid var(--border);
          border-radius: var(--radius-full);
          font-size: 12px;
          color: var(--text-secondary);
        }
      `}</style>
    </div>
  );
}

const NexusIcon = () => (
  <svg width="28" height="28" fill="none" stroke="white" strokeWidth="2" viewBox="0 0 24 24">
    <polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2"/>
    <line x1="12" y1="2" x2="12" y2="22"/>
    <line x1="2" y1="8.5" x2="22" y2="8.5"/>
    <line x1="2" y1="15.5" x2="22" y2="15.5"/>
  </svg>
);
