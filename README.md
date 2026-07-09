# ⬡ Nexus Chat

> **Production-ready real-time chat platform** — futuristic UI, phone OTP auth, JWT sessions, Socket.IO, WebRTC calls, AI features.

![Stack](https://img.shields.io/badge/Stack-React%20%7C%20Node%20%7C%20MongoDB%20%7C%20Socket.IO-7c5cfc)
![Auth](https://img.shields.io/badge/Auth-Phone%20OTP%20%2B%20JWT-43d9ad)
![License](https://img.shields.io/badge/License-MIT-blue)

---

## 📐 Architecture

```
nexus-chat/
├── backend/                    # Node.js + Express API
│   └── src/
│       ├── config/             # DB, Redis connections
│       │   ├── database.js
│       │   └── redis.js
│       ├── controllers/        # Route handlers
│       │   ├── authController.js
│       │   ├── conversationController.js
│       │   └── messageController.js
│       ├── middleware/
│       │   └── auth.js         # JWT guard, socket auth
│       ├── models/             # Mongoose schemas
│       │   ├── User.js
│       │   ├── Conversation.js
│       │   ├── Message.js
│       │   └── Call.js
│       ├── routes/
│       │   ├── auth.js
│       │   ├── users.js
│       │   ├── conversations.js
│       │   └── messages.js
│       ├── services/
│       │   └── otpService.js   # OTP generation, Redis, Twilio
│       ├── socket/
│       │   └── socketHandler.js  # All Socket.IO events
│       ├── utils/
│       │   ├── jwt.js          # Token generation + rotation
│       │   └── logger.js
│       └── server.js           # Express + Socket.IO bootstrap
│
├── frontend/                   # React 18 SPA
│   └── src/
│       ├── components/
│       │   ├── auth/
│       │   │   ├── AuthPage.jsx        # Phone + OTP UI
│       │   │   └── ProfileSetup.jsx
│       │   └── chat/
│       │       ├── ChatLayout.jsx
│       │       ├── Sidebar.jsx
│       │       ├── ConversationView.jsx
│       │       ├── ConversationHeader.jsx
│       │       ├── MessageBubble.jsx
│       │       ├── MessageInput.jsx
│       │       ├── NewChatModal.jsx
│       │       └── EmptyState.jsx
│       ├── hooks/
│       │   └── useSocketEvents.js  # Socket → Redux bridge
│       ├── services/
│       │   ├── api.js          # Axios + auto token refresh
│       │   └── socket.js       # Socket.IO singleton
│       ├── store/
│       │   ├── index.js        # Redux store
│       │   └── slices/
│       │       ├── authSlice.js
│       │       └── chatSlice.js
│       └── index.css           # Design system (CSS vars)
│
├── docker/
│   ├── nginx.conf              # Reverse proxy + SSL
│   └── nginx-frontend.conf     # SPA serving
├── docker-compose.yml
└── README.md
```

---

## ✅ Feature Checklist

### Authentication
- [x] Phone-number based (E.164 format)
- [x] 6-digit OTP via Twilio SMS
- [x] OTP expires in 5 minutes (Redis TTL)
- [x] Max 3 failed attempts → 30-min block
- [x] 60-second resend cooldown
- [x] Duplicate phone prevention (unique index)
- [x] Access token: 15-min expiry
- [x] Refresh token: 30-day expiry + rotation
- [x] Auto refresh on 401 (Axios interceptor)
- [x] Logout current device / all devices
- [x] Session management with device tracking (up to 5)
- [x] JWT blacklist via Redis on logout
- [x] Rate limiting (global + per-route + per-user)

### Messaging
- [x] 1-to-1 direct chats
- [x] Group chats (up to 256 members)
- [x] Real-time delivery via Socket.IO
- [x] Typing indicators
- [x] Read receipts
- [x] Message reactions (emoji)
- [x] Reply threading with snapshot
- [x] Edit messages (24h window)
- [x] Delete for me / delete for everyone
- [x] File attachments (images, video, audio, docs)
- [x] Pagination (cursor-based, load-more on scroll)
- [x] Message search within conversation
- [x] System messages (join, leave, create, rename)

### Calls
- [x] Voice call initiation + signaling
- [x] Video call initiation + signaling
- [x] WebRTC offer/answer/ICE via Socket.IO
- [x] Call accept / reject / end
- [x] Call duration tracking
- [x] Call history model

### Presence
- [x] Online/offline status
- [x] Last seen timestamps
- [x] Privacy controls (everyone / contacts / nobody)

### UI/UX
- [x] Futuristic dark space aesthetic (deep navy + violet + mint)
- [x] Animated ambient background
- [x] Smooth transitions and micro-animations
- [x] Mobile responsive
- [x] Loading skeletons
- [x] Toast notifications
- [x] Empty states

### Security
- [x] Helmet.js security headers
- [x] MongoDB sanitization (NoSQL injection prevention)
- [x] CORS with strict origin
- [x] Rate limiting (express-rate-limit)
- [x] Input validation (express-validator)
- [x] JWT blacklisting on logout
- [x] Refresh token rotation
- [x] Device/session management
- [x] Graceful shutdown

---

## 🚀 Quick Start

### Prerequisites
- Node.js 20+
- MongoDB 7+
- Redis 7+
- Twilio account (for SMS OTP in production)

### 1. Clone & install

```bash
git clone <repo-url> nexus-chat
cd nexus-chat

# Backend
cd backend && npm install
cp .env.example .env   # fill in your values

# Frontend
cd ../frontend && npm install
cp .env.example .env
```

### 2. Configure `.env` (backend)

```env
MONGODB_URI=mongodb://localhost:27017/nexus_chat
REDIS_URL=redis://localhost:6379
JWT_ACCESS_SECRET=<strong-random-32-chars>
JWT_REFRESH_SECRET=<strong-random-32-chars>
TWILIO_ACCOUNT_SID=ACxxx
TWILIO_AUTH_TOKEN=xxx
TWILIO_PHONE_NUMBER=+1234567890
```

> **Development tip:** OTPs are logged to the console when `NODE_ENV=development` — no Twilio required.

### 3. Run locally

```bash
# Terminal 1 — Backend
cd backend && npm run dev

# Terminal 2 — Frontend
cd frontend && npm start
```

Open http://localhost:3000

---

## 🐳 Docker (Full Stack)

```bash
# Copy and fill env files first
cp backend/.env.example backend/.env

docker-compose up --build -d

# View logs
docker-compose logs -f backend
```

Services:
| Service | Port |
|---------|------|
| Frontend (React) | 3000 |
| Backend API | 5000 |
| MongoDB | 27017 |
| Redis | 6379 |
| Nginx proxy | 80 / 443 |

---

## 🔌 API Reference

### Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/send-otp` | Send OTP to phone |
| POST | `/api/auth/verify-otp` | Verify OTP → tokens |
| POST | `/api/auth/refresh` | Rotate token pair |
| POST | `/api/auth/logout` | Logout current device |
| POST | `/api/auth/logout-all` | Logout all devices |
| GET | `/api/auth/sessions` | List active sessions |
| DELETE | `/api/auth/sessions/:deviceId` | Revoke session |
| PUT | `/api/auth/setup-profile` | Set display name etc |

### Users
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/users/me` | Current user profile |
| PUT | `/api/users/me` | Update profile |
| PUT | `/api/users/me/settings` | Privacy/notification settings |
| GET | `/api/users/search?q=` | Search users |
| GET | `/api/users/:id` | Public profile |
| POST | `/api/users/contacts` | Add contact |
| POST | `/api/users/block/:id` | Block user |

### Conversations
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/conversations` | List conversations |
| POST | `/api/conversations/direct` | Start DM |
| POST | `/api/conversations/group` | Create group |
| GET | `/api/conversations/:id` | Conversation details |
| POST | `/api/conversations/:id/members` | Add members |
| DELETE | `/api/conversations/:id/members/:uid` | Remove member |
| GET | `/api/conversations/:id/messages` | Get messages |
| POST | `/api/conversations/:id/messages` | Send message |
| GET | `/api/conversations/:id/search?q=` | Search messages |

### Messages
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/messages/:id/react` | React with emoji |
| PUT | `/api/messages/:id` | Edit message |
| DELETE | `/api/messages/:id` | Delete message |

---

## ⚡ Socket.IO Events

### Client → Server
| Event | Payload | Description |
|-------|---------|-------------|
| `message:send` | `{conversationId, content, type, replyTo, tempId}` | Send message |
| `message:read` | `{conversationId, messageIds}` | Mark as read |
| `message:react` | `{messageId, emoji}` | Toggle reaction |
| `typing:start` | `{conversationId}` | Start typing |
| `typing:stop` | `{conversationId}` | Stop typing |
| `call:initiate` | `{conversationId, type, targetUserId}` | Start call |
| `call:accept` | `{callId}` | Accept call |
| `call:reject` | `{callId}` | Reject call |
| `call:end` | `{callId}` | End call |
| `webrtc:offer` | `{targetUserId, callId, offer}` | SDP offer |
| `webrtc:answer` | `{targetUserId, callId, answer}` | SDP answer |
| `webrtc:ice-candidate` | `{targetUserId, callId, candidate}` | ICE candidate |

### Server → Client
| Event | Description |
|-------|-------------|
| `message:new` | New message received |
| `message:edited` | Message was edited |
| `message:deleted` | Message was deleted |
| `message:reaction` | Reaction updated |
| `messages:read` | Read receipts updated |
| `typing:start` / `typing:stop` | Typing indicators |
| `presence:update` | User online/offline |
| `conversation:new` | New conversation created |
| `conversation:updated` | Last message updated |
| `call:incoming` | Incoming call |
| `call:accepted` / `call:rejected` / `call:ended` | Call state |
| `webrtc:offer` / `webrtc:answer` / `webrtc:ice-candidate` | WebRTC signaling |

---

## 🗄️ Database Schema Overview

**User** — phone (unique), JWT devices (max 5), contacts, privacy settings, AI preferences  
**Conversation** — type (direct/group/channel), participants with roles, last message snapshot  
**Message** — content, reactions, read receipts, reply threading, edit history, attachments  
**Call** — WebRTC call records, participant status, duration  

---

## 🔒 Security Model

```
Request → Nginx (rate limit) → Express (helmet, sanitize, validate)
       → JWT middleware (verify + blacklist check) → Controller
       
Token flow:
  Login → [accessToken 15m] + [refreshToken 30d, stored Redis]
  API call with expired AT → 401 TOKEN_EXPIRED
  Client → POST /auth/refresh → new token pair (rotation)
  Old refresh token → blacklisted in Redis
  Logout → AT blacklisted + Redis refresh deleted + device removed
```

---

## 📦 Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Redux Toolkit, Socket.IO Client, Framer Motion |
| Backend | Node.js 20, Express 4, Socket.IO 4 |
| Database | MongoDB 7 (Mongoose) |
| Cache/Sessions | Redis 7 |
| Auth | JWT (access + refresh), Twilio OTP |
| Real-time | Socket.IO (WebSocket + polling fallback) |
| Calls | WebRTC (peer-to-peer via Socket.IO signaling) |
| Security | Helmet, express-mongo-sanitize, express-rate-limit, bcryptjs |
| Deployment | Docker, Docker Compose, Nginx |

---

## 📄 License

MIT — build anything you want.
