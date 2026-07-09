import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { fetchConversations, setActiveConversation } from '../../store/slices/chatSlice';
import Sidebar from './Sidebar';
import ConversationView from './ConversationView';
import EmptyState from './EmptyState';

export default function ChatLayout() {
  const dispatch = useDispatch();
  const { activeConversationId } = useSelector(s => s.chat);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    dispatch(fetchConversations());
  }, [dispatch]);

  const handleSelectConversation = (id) => {
    dispatch(setActiveConversation(id));
    // On mobile, hide sidebar when conversation selected
    if (window.innerWidth <= 768) setSidebarOpen(false);
  };

  return (
    <div className="chat-layout">
      {/* Sidebar */}
      <div className={`sidebar-wrapper ${sidebarOpen ? 'open' : ''}`}>
        <Sidebar onSelectConversation={handleSelectConversation} />
      </div>

      {/* Main conversation area */}
      <div className="main-area">
        {activeConversationId ? (
          <ConversationView
            conversationId={activeConversationId}
            onBack={() => { dispatch(setActiveConversation(null)); setSidebarOpen(true); }}
          />
        ) : (
          <EmptyState />
        )}
      </div>

      <style>{`
        .sidebar-wrapper {
          height: 100vh;
          border-right: 1px solid var(--border);
          background: var(--bg-surface);
          overflow: hidden;
          display: flex;
          flex-direction: column;
        }
        .main-area {
          height: 100vh;
          display: flex;
          flex-direction: column;
          background: var(--bg-base);
          overflow: hidden;
        }
        @media (max-width: 768px) {
          .chat-layout { grid-template-columns: 1fr; }
          .sidebar-wrapper { position: fixed; inset: 0; z-index: 50; transform: translateX(0); }
          .sidebar-wrapper:not(.open) { transform: translateX(-100%); transition: transform 0.25s; }
          .sidebar-wrapper.open { transition: transform 0.25s; }
        }
      `}</style>
    </div>
  );
}
