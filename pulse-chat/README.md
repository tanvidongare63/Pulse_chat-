# Pulse Chat — Real-Time Chat Application

A full-stack real-time chat app built with Node.js, Express, Socket.io, and vanilla JS.

## Features

- **Real-time messaging** via Socket.io WebSockets
- **JWT authentication** (register / login)
- **Multiple chat rooms** (public channels + create your own)
- **Typing indicators** — see when others are composing
- **Online/offline presence** per user
- **Message history** persisted in-memory (swap for DB in production)
- **Unread badges** and toast notifications for other channels
- **Responsive dark UI** with Syne + IBM Plex Mono fonts

## Project Structure

```
pulse-chat/
├── package.json
├── server/
│   ├── index.js              # Express + Socket.io bootstrap
│   ├── db.js                 # In-memory DB with seed data
│   ├── middleware/
│   │   └── auth.js           # JWT middleware + helpers
│   ├── routes/
│   │   ├── auth.js           # POST /login, /register, GET /me, /users
│   │   ├── rooms.js          # GET/POST rooms, join/leave
│   │   └── messages.js       # GET/POST/DELETE messages
│   └── socket/
│       └── socketHandler.js  # All real-time Socket.io events
└── public/
    ├── index.html
    ├── css/style.css
    └── js/
        ├── api.js            # REST API wrapper
        └── app.js            # Frontend SPA logic
```

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Start the server
```bash
npm start
# or for auto-reload during development:
npm run dev
```

### 3. Open in browser
```
http://localhost:3000
```

## Demo Users

All demo users have the password `demo`:

| Username | Display Name |
|----------|-------------|
| alice    | Alice Chen  |
| bob      | Bob Park    |
| carol    | Carol Wu    |
| david    | David Kim   |
| eve      | Eve Noor    |

**Tip:** Open multiple browser tabs or windows logged in as different users to see real-time messaging, typing indicators, and presence in action!

## REST API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Login, get JWT |
| GET | `/api/auth/me` | Get current user |
| GET | `/api/auth/users` | List all users |
| GET | `/api/rooms` | Get my rooms |
| GET | `/api/rooms/:id` | Get room + members |
| POST | `/api/rooms` | Create room |
| POST | `/api/rooms/:id/join` | Join room |
| DELETE | `/api/rooms/:id/leave` | Leave room |
| GET | `/api/messages/:roomId` | Get message history |
| POST | `/api/messages/:roomId` | Send message (REST) |
| DELETE | `/api/messages/:roomId/:msgId` | Delete own message |

## Socket.io Events

### Client → Server
| Event | Payload |
|-------|---------|
| `message:send` | `{ roomId, text }` |
| `typing:start` | `{ roomId }` |
| `typing:stop` | `{ roomId }` |
| `room:join` | `{ roomId }` |
| `room:create` | `{ name, description, icon }` |
| `message:delete` | `{ roomId, msgId }` |
| `message:react` | `{ roomId, msgId, emoji }` |

### Server → Client
| Event | Payload |
|-------|---------|
| `message:new` | Full message object |
| `message:deleted` | `{ roomId, msgId }` |
| `message:reacted` | `{ roomId, msgId, reactions }` |
| `typing:start` | `{ userId, name, roomId }` |
| `typing:stop` | `{ userId, roomId }` |
| `users:online` | Array of online users |
| `user:online` | `{ userId, name }` |
| `user:offline` | `{ userId, name }` |
| `room:created` | Room object |
| `room:joined` | Room object |

## Production Checklist

- [ ] Replace in-memory `db.js` with PostgreSQL or MongoDB
- [ ] Set `JWT_SECRET` environment variable to a strong random value
- [ ] Add rate limiting (e.g. `express-rate-limit`)
- [ ] Add HTTPS / WSS (use a reverse proxy like nginx)
- [ ] Add input sanitization (e.g. DOMPurify on frontend)
- [ ] Persist sessions across server restarts

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Server port |
| `JWT_SECRET` | `pulse-chat-secret-key-change-in-production` | JWT signing key |
