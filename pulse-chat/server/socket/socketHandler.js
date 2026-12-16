const { v4: uuidv4 } = require('uuid');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../middleware/auth');

// Track connected sockets per user
const userSockets = {}; // uid -> Set of socket ids
const socketUsers = {}; // socket.id -> uid

function socketHandler(io, db) {
  // Auth middleware for socket connections
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) return next(new Error('Authentication required'));
    try {
      socket.user = jwt.verify(token, JWT_SECRET);
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const uid = socket.user.id;
    const user = db.users[uid];
    if (!user) return socket.disconnect();

    // Track socket
    if (!userSockets[uid]) userSockets[uid] = new Set();
    userSockets[uid].add(socket.id);
    socketUsers[socket.id] = uid;
    user.online = true;

    console.log(`✅ ${user.name} connected (${socket.id})`);

    // Join all their rooms
    const myRooms = Object.values(db.rooms).filter(r => r.members.includes(uid));
    myRooms.forEach(r => socket.join(r.id));

    // Broadcast presence to all room members
    myRooms.forEach(r => {
      socket.to(r.id).emit('user:online', { userId: uid, name: user.name });
    });

    // Send current online users to this socket
    const onlineUsers = Object.entries(db.users)
      .filter(([id, u]) => u.online)
      .map(([id, u]) => ({ id, name: u.name, color: u.color }));
    socket.emit('users:online', onlineUsers);

    // ─── Event: send message ───────────────────────────────────────────────
    socket.on('message:send', ({ roomId, text }) => {
      const room = db.rooms[roomId];
      if (!room || !room.members.includes(uid)) return;
      if (!text || !text.trim()) return;

      const msg = {
        id: uuidv4(),
        roomId,
        user: uid,
        userInfo: { name: user.name, color: user.color },
        text: text.trim(),
        ts: Date.now()
      };

      if (!db.messages[roomId]) db.messages[roomId] = [];
      db.messages[roomId].push(msg);

      // Broadcast to everyone in the room (including sender)
      io.to(roomId).emit('message:new', msg);
    });

    // ─── Event: typing indicator ──────────────────────────────────────────
    const typingTimers = {};
    socket.on('typing:start', ({ roomId }) => {
      socket.to(roomId).emit('typing:start', { userId: uid, name: user.name, roomId });
      clearTimeout(typingTimers[roomId]);
      typingTimers[roomId] = setTimeout(() => {
        socket.to(roomId).emit('typing:stop', { userId: uid, roomId });
      }, 3000);
    });

    socket.on('typing:stop', ({ roomId }) => {
      clearTimeout(typingTimers[roomId]);
      socket.to(roomId).emit('typing:stop', { userId: uid, roomId });
    });

    // ─── Event: join new room ─────────────────────────────────────────────
    socket.on('room:join', ({ roomId }) => {
      const room = db.rooms[roomId];
      if (!room) return;
      if (!room.members.includes(uid)) {
        room.members.push(uid);
        const sysMsg = { id: uuidv4(), roomId, system: true, text: `${user.name} joined`, ts: Date.now() };
        db.messages[roomId].push(sysMsg);
        io.to(roomId).emit('message:new', sysMsg);
      }
      socket.join(roomId);
      socket.emit('room:joined', room);
    });

    // ─── Event: create room ───────────────────────────────────────────────
    socket.on('room:create', ({ name, description, icon }) => {
      if (!name) return;
      const id = name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') + '-' + uuidv4().slice(0, 4);
      const room = { id, name, description: description || '', icon: icon || '💬', members: [uid], createdBy: uid, createdAt: Date.now() };
      db.rooms[id] = room;
      db.messages[id] = [{ id: uuidv4(), roomId: id, system: true, text: `${user.name} created this room`, ts: Date.now() }];
      socket.join(id);
      socket.emit('room:created', room);
    });

    // ─── Event: message delete ────────────────────────────────────────────
    socket.on('message:delete', ({ roomId, msgId }) => {
      const msgs = db.messages[roomId];
      if (!msgs) return;
      const idx = msgs.findIndex(m => m.id === msgId && m.user === uid);
      if (idx === -1) return;
      msgs.splice(idx, 1);
      io.to(roomId).emit('message:deleted', { roomId, msgId });
    });

    // ─── Event: message reaction ──────────────────────────────────────────
    socket.on('message:react', ({ roomId, msgId, emoji }) => {
      const msgs = db.messages[roomId];
      if (!msgs) return;
      const msg = msgs.find(m => m.id === msgId);
      if (!msg) return;
      if (!msg.reactions) msg.reactions = {};
      if (!msg.reactions[emoji]) msg.reactions[emoji] = [];
      const idx = msg.reactions[emoji].indexOf(uid);
      if (idx > -1) msg.reactions[emoji].splice(idx, 1);
      else msg.reactions[emoji].push(uid);
      io.to(roomId).emit('message:reacted', { roomId, msgId, reactions: msg.reactions });
    });

    // ─── Disconnect ───────────────────────────────────────────────────────
    socket.on('disconnect', () => {
      userSockets[uid]?.delete(socket.id);
      delete socketUsers[socket.id];

      // Only mark offline if no other sockets open
      if (!userSockets[uid] || userSockets[uid].size === 0) {
        user.online = false;
        const myRoomsNow = Object.values(db.rooms).filter(r => r.members.includes(uid));
        myRoomsNow.forEach(r => {
          io.to(r.id).emit('user:offline', { userId: uid, name: user.name });
        });
        console.log(`❌ ${user.name} disconnected`);
      }
    });
  });
}

module.exports = socketHandler;
