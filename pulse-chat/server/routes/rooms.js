const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');

const router = express.Router();

// GET /api/rooms — get rooms for current user
router.get('/', (req, res) => {
  const uid = req.user.id;
  const rooms = Object.values(db.rooms)
    .filter(r => r.members.includes(uid))
    .map(r => {
      const msgs = db.messages[r.id] || [];
      const last = msgs[msgs.length - 1] || null;
      return { ...r, lastMessage: last, messageCount: msgs.length };
    });
  res.json(rooms);
});

// GET /api/rooms/:id
router.get('/:id', (req, res) => {
  const room = db.rooms[req.params.id];
  if (!room) return res.status(404).json({ error: 'Room not found' });
  if (!room.members.includes(req.user.id)) return res.status(403).json({ error: 'Not a member' });
  const members = room.members.map(uid => {
    const u = db.users[uid];
    if (!u) return null;
    const { password: _, ...safe } = u;
    return safe;
  }).filter(Boolean);
  res.json({ ...room, members });
});

// POST /api/rooms — create new room
router.post('/', (req, res) => {
  const { name, description, icon } = req.body;
  if (!name) return res.status(400).json({ error: 'Room name required' });
  const id = name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') + '-' + uuidv4().slice(0,4);
  const room = {
    id, name, description: description || '',
    icon: icon || '💬',
    members: [req.user.id],
    createdBy: req.user.id,
    createdAt: Date.now()
  };
  db.rooms[id] = room;
  db.messages[id] = [{ id: uuidv4(), roomId: id, system: true, text: `${req.user.name} created this room`, ts: Date.now() }];
  res.status(201).json(room);
});

// POST /api/rooms/:id/join
router.post('/:id/join', (req, res) => {
  const room = db.rooms[req.params.id];
  if (!room) return res.status(404).json({ error: 'Room not found' });
  const uid = req.user.id;
  if (!room.members.includes(uid)) {
    room.members.push(uid);
    db.messages[room.id].push({ id: uuidv4(), roomId: room.id, system: true, text: `${req.user.name} joined`, ts: Date.now() });
  }
  res.json(room);
});

// DELETE /api/rooms/:id/leave
router.delete('/:id/leave', (req, res) => {
  const room = db.rooms[req.params.id];
  if (!room) return res.status(404).json({ error: 'Room not found' });
  room.members = room.members.filter(m => m !== req.user.id);
  res.json({ ok: true });
});

module.exports = router;
