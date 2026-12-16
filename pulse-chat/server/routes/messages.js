const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');

const router = express.Router();

// GET /api/messages/:roomId?limit=50&before=timestamp
router.get('/:roomId', (req, res) => {
  const room = db.rooms[req.params.roomId];
  if (!room) return res.status(404).json({ error: 'Room not found' });
  if (!room.members.includes(req.user.id)) return res.status(403).json({ error: 'Not a member' });

  let msgs = db.messages[req.params.roomId] || [];
  const limit = parseInt(req.query.limit) || 50;
  const before = parseInt(req.query.before) || Infinity;
  msgs = msgs.filter(m => m.ts < before).slice(-limit);

  // Enrich with user info
  const enriched = msgs.map(m => {
    if (m.system || !m.user) return m;
    const u = db.users[m.user];
    return { ...m, userInfo: u ? { name: u.name, color: u.color } : null };
  });
  res.json(enriched);
});

// POST /api/messages/:roomId — send message via REST (WebSocket preferred)
router.post('/:roomId', (req, res) => {
  const room = db.rooms[req.params.roomId];
  if (!room) return res.status(404).json({ error: 'Room not found' });
  if (!room.members.includes(req.user.id)) return res.status(403).json({ error: 'Not a member' });
  const { text } = req.body;
  if (!text || !text.trim()) return res.status(400).json({ error: 'Message text required' });

  const msg = { id: uuidv4(), roomId: req.params.roomId, user: req.user.id, text: text.trim(), ts: Date.now() };
  if (!db.messages[req.params.roomId]) db.messages[req.params.roomId] = [];
  db.messages[req.params.roomId].push(msg);
  res.status(201).json(msg);
});

// DELETE /api/messages/:roomId/:msgId
router.delete('/:roomId/:msgId', (req, res) => {
  const msgs = db.messages[req.params.roomId];
  if (!msgs) return res.status(404).json({ error: 'Room not found' });
  const idx = msgs.findIndex(m => m.id === req.params.msgId && m.user === req.user.id);
  if (idx === -1) return res.status(404).json({ error: 'Message not found or not yours' });
  msgs.splice(idx, 1);
  res.json({ ok: true });
});

module.exports = router;
