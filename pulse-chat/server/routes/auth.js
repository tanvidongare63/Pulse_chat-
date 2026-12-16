const express = require('express');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { generateToken } = require('../middleware/auth');
const db = require('../db');

const router = express.Router();

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { name, username, password } = req.body;
    if (!name || !username || !password) return res.status(400).json({ error: 'All fields required' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    const uid = username.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
    if (db.users[uid]) return res.status(409).json({ error: 'Username already taken' });

    const colors = ['#7c6af7','#2cc4a3','#e05d8b','#f59e0b','#3b82f6','#a855f7','#10b981','#f97316'];
    const color = colors[Math.floor(Math.random() * colors.length)];
    const hash = await bcrypt.hash(password, 10);
    const user = { id: uid, name, username: uid, password: hash, color, online: false, createdAt: Date.now() };
    db.users[uid] = user;

    // Add to default public rooms
    ['general', 'random', 'announcements'].forEach(rid => {
      if (db.rooms[rid] && !db.rooms[rid].members.includes(uid)) {
        db.rooms[rid].members.push(uid);
        db.messages[rid].push({ id: uuidv4(), roomId: rid, system: true, text: `${name} joined the channel`, ts: Date.now() });
      }
    });

    const token = generateToken({ id: uid, name, username: uid });
    const { password: _, ...safeUser } = user;
    res.status(201).json({ token, user: safeUser });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Username and password required' });
    const uid = username.toLowerCase().trim();
    const user = db.users[uid];
    if (!user) return res.status(401).json({ error: 'User not found' });
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(401).json({ error: 'Invalid password' });
    const token = generateToken({ id: uid, name: user.name, username: uid });
    const { password: _, ...safeUser } = user;
    res.json({ token, user: safeUser });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/auth/me
router.get('/me', require('../middleware/auth').authenticateToken, (req, res) => {
  const user = db.users[req.user.id];
  if (!user) return res.status(404).json({ error: 'User not found' });
  const { password: _, ...safeUser } = user;
  res.json(safeUser);
});

// GET /api/auth/users
router.get('/users', require('../middleware/auth').authenticateToken, (req, res) => {
  const users = Object.values(db.users).map(({ password: _, ...u }) => u);
  res.json(users);
});

module.exports = router;
