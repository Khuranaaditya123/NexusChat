import axios from 'axios';
import toast from 'react-hot-toast';

const BASE_URL = process.env.REACT_APP_API_URL || '/api';

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

// ─── Request interceptor: attach access token ─────────────────────────────────
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('accessToken');
    if (token) config.headers.Authorization = `Bearer ${token}`;
    const deviceId = localStorage.getItem('deviceId');
    if (deviceId) config.headers['X-Device-ID'] = deviceId;
    return config;
  },
  (error) => Promise.reject(error)
);

// ─── Response interceptor: auto-refresh on 401 ───────────────────────────────
let isRefreshing = false;
let refreshQueue = [];

const processQueue = (error, token = null) => {
  refreshQueue.forEach((prom) => {
    if (error) prom.reject(error);
    else prom.resolve(token);
  });
  refreshQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (
      error.response?.status === 401 &&
      error.response?.data?.code === 'TOKEN_EXPIRED' &&
      !originalRequest._retry
    ) {
      if (isRefreshing) {
        // Queue request while refresh is in progress
        return new Promise((resolve, reject) => {
          refreshQueue.push({ resolve, reject });
        }).then((token) => {
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return api(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const refreshToken = localStorage.getItem('refreshToken');
        if (!refreshToken) throw new Error('No refresh token');

        const { data } = await axios.post(`${BASE_URL}/auth/refresh`, { refreshToken });

        if (data.success) {
          const { accessToken, refreshToken: newRefreshToken } = data;
          localStorage.setItem('accessToken', accessToken);
          localStorage.setItem('refreshToken', newRefreshToken);
          api.defaults.headers.common.Authorization = `Bearer ${accessToken}`;
          processQueue(null, accessToken);
          originalRequest.headers.Authorization = `Bearer ${accessToken}`;
          return api(originalRequest);
        }
      } catch (refreshError) {
        processQueue(refreshError, null);
        // Clear auth state and redirect to login
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('deviceId');
        window.dispatchEvent(new CustomEvent('auth:logout'));
        toast.error('Session expired. Please sign in again.');
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

// ─── Auth API ──────────────────────────────────────────────────────────────────
export const authAPI = {
  sendOTP: (phone) => api.post('/auth/send-otp', { phone }),
  verifyOTP: (data) => api.post('/auth/verify-otp', data),
  refreshToken: (refreshToken) => api.post('/auth/refresh', { refreshToken }),
  logout: () => api.post('/auth/logout'),
  logoutAll: () => api.post('/auth/logout-all'),
  getSessions: () => api.get('/auth/sessions'),
  revokeSession: (deviceId) => api.delete(`/auth/sessions/${deviceId}`),
  setupProfile: (data) => api.put('/auth/setup-profile', data),
};

// ─── User API ──────────────────────────────────────────────────────────────────
export const userAPI = {
  getMe: () => api.get('/users/me'),
  updateMe: (data) => api.put('/users/me', data),
  updateSettings: (data) => api.put('/users/me/settings', data),
  searchUsers: (q) => api.get('/users/search', { params: { q } }),
  getUser: (id) => api.get(`/users/${id}`),
  addContact: (userId, nickname) => api.post('/users/contacts', { userId, nickname }),
  syncContacts: (phones) => api.post('/users/contacts/sync', { phones }),
  blockUser: (id) => api.post(`/users/block/${id}`),
  unblockUser: (id) => api.delete(`/users/block/${id}`),
};

// ─── Conversation API ──────────────────────────────────────────────────────────
export const conversationAPI = {
  getAll: (params) => api.get('/conversations', { params }),
  getOne: (id) => api.get(`/conversations/${id}`),
  startDirect: (targetUserId) => api.post('/conversations/direct', { targetUserId }),
  createGroup: (data) => api.post('/conversations/group', data),
  addMembers: (id, userIds) => api.post(`/conversations/${id}/members`, { userIds }),
  removeMember: (id, memberId) => api.delete(`/conversations/${id}/members/${memberId}`),
  searchMessages: (id, q) => api.get(`/conversations/${id}/search`, { params: { q } }),
};

// ─── Upload API ─────────────────────────────────────────────────────────────
export const uploadAPI = {
  uploadFile: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });
  },
};

// ─── Message API ───────────────────────────────────────────────────────────────
export const messageAPI = {
  getMessages: (conversationId, params) =>
    api.get(`/conversations/${conversationId}/messages`, { params }),
  sendMessage: (conversationId, data) =>
    api.post(`/conversations/${conversationId}/messages`, data),
  reactToMessage: (id, emoji) => api.post(`/messages/${id}/react`, { emoji }),
  editMessage: (id, content) => api.put(`/messages/${id}`, { content }),
  deleteMessage: (id, forEveryone) => api.delete(`/messages/${id}`, { data: { forEveryone } }),
};

export default api;
