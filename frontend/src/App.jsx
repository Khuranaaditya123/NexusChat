import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Provider, useDispatch, useSelector } from 'react-redux';
import { Toaster } from 'react-hot-toast';
import { store } from './store';
import { fetchMe } from './store/slices/authSlice';
import { useSocketEvents } from './hooks/useSocketEvents';
import AuthPage from './components/auth/AuthPage';
import ProfileSetup from './components/auth/ProfileSetup';
import ChatLayout from './components/chat/ChatLayout';
import './index.css';

function AppRoutes() {
  const dispatch = useDispatch();
  const { isAuthenticated, isInitialized, needsProfileSetup } = useSelector(s => s.auth);

  useSocketEvents();

  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    if (token) dispatch(fetchMe());
    else dispatch({ type: 'auth/fetchMe/rejected' });
  }, [dispatch]);

  if (!isInitialized) {
    return (
      <div className="splash">
        <div className="splash-logo">
          <div className="logo-mark" />
          <span>nexus</span>
        </div>
        <div className="splash-loader">
          <div className="loader-bar" />
        </div>
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path="/auth"
        element={!isAuthenticated ? <AuthPage /> : <Navigate to="/" replace />}
      />
      <Route
        path="/setup"
        element={isAuthenticated && needsProfileSetup ? <ProfileSetup /> : <Navigate to={isAuthenticated ? '/' : '/auth'} replace />}
      />
      <Route
        path="/*"
        element={
          isAuthenticated
            ? needsProfileSetup
              ? <Navigate to="/setup" replace />
              : <ChatLayout />
            : <Navigate to="/auth" replace />
        }
      />
    </Routes>
  );
}

function App() {
  return (
    <Provider store={store}>
      <BrowserRouter>
        <AppRoutes />
        <Toaster
          position="top-right"
          toastOptions={{
            style: {
              background: 'var(--surface-2)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border)',
              borderRadius: '12px',
              fontSize: '14px',
            },
          }}
        />
      </BrowserRouter>
    </Provider>
  );
}

export default App;
