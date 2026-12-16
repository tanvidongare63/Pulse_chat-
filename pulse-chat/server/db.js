// In-memory database (replace with PostgreSQL/MongoDB in production)
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');

const db = {
  users: {},
  rooms: {},
  messages: {},
  sessions: {}
};

// Seed demo users
function seedUsers() {
  const demoUsers = [
    { id: 'alice', name: 'Alice Chen', username: 'alice', password: 'demo', color: '#7c6af7' },
    { id: 'bob',   name: 'Bob Park',   username: 'bob',   password: 'demo', color: '#2cc4a3' },
    { id: 'carol', name: 'Carol Wu',   username: 'carol', password: 'demo', color: '#e05d8b' },
    { id: 'david', name: 'David Kim',  username: 'david', password: 'demo', color: '#f59e0b' },
    { id: 'eve',   name: 'Eve Noor',   username: 'eve',   password: 'demo', color: '#3b82f6' },
  ];
  demoUsers.forEach(u => {
    const hash = bcrypt.hashSync(u.password, 8);
    db.users[u.id] = { ...u, password: hash, online: false, createdAt: Date.now() };
  });
}

// Seed demo rooms
function seedRooms() {
  const demoRooms = [
    { id: 'general',       name: 'General',       icon: '💬', description: 'Team-wide discussion',   members: ['alice','bob','carol','david','eve'] },
    { id: 'engineering',   name: 'Engineering',   icon: '💻', description: 'Dev talk & code',         members: ['alice','bob','carol'] },
    { id: 'design',        name: 'Design',        icon: '🎨', description: 'UI/UX & visuals',         members: ['carol','eve'] },
    { id: 'random',        name: 'Random',        icon: '🎲', description: 'Off-topic fun',           members: ['alice','bob','carol','david','eve'] },
    { id: 'announcements', name: 'Announcements', icon: '📢', description: 'Important updates',       members: ['alice','bob','carol','david','eve'] },
  ];
  demoRooms.forEach(r => {
    db.rooms[r.id] = { ...r, createdAt: Date.now(), createdBy: 'alice' };
    db.messages[r.id] = [];
  });
}

// Seed demo messages
function seedMessages() {
  const now = Date.now();
  const msgs = {
    general: [
      { user: 'bob',   text: 'Good morning everyone! 👋',             ts: now - 7200000 },
      { user: 'carol', text: 'Morning Bob! Ready for the sprint?',     ts: now - 7100000 },
      { user: 'alice', text: "Let's crush it today 🚀",               ts: now - 7000000 },
      { user: 'david', text: 'The deployment looks great Alice!',      ts: now - 6500000 },
      { user: 'eve',   text: 'Agreed, nice work! 🙌',                 ts: now - 6400000 },
    ],
    engineering: [
      { user: 'alice', text: 'Just pushed the WebSocket refactor. Review?', ts: now - 14400000 },
      { user: 'bob',   text: 'On it! Give me 10 mins',                      ts: now - 14300000 },
      { user: 'carol', text: 'Latency is now under 20ms 🔥',                ts: now - 14100000 },
      { user: 'bob',   text: 'LGTM! Merging now.',                          ts: now - 14000000 },
    ],
    design: [
      { user: 'carol', text: 'New color system is ready for review', ts: now - 86400000 },
      { user: 'eve',   text: 'Love the dark mode palette! 🎨',       ts: now - 86200000 },
    ],
    random: [
      { user: 'david', text: 'Anyone using AI for code reviews?',    ts: now - 172800000 },
      { user: 'bob',   text: "Every day — it's a game changer",      ts: now - 172700000 },
      { user: 'alice', text: 'Same, saves so much time',             ts: now - 172600000 },
    ],
    announcements: [
      { system: true, text: 'Welcome to Pulse Chat! 🎉',             ts: now - 604800000 },
      { user: 'alice', text: 'v2.0 is LIVE! Check the changelog.',   ts: now - 86400000 },
    ],
  };

  Object.entries(msgs).forEach(([roomId, roomMsgs]) => {
    roomMsgs.forEach(m => {
      db.messages[roomId].push({ id: uuidv4(), roomId, ...m });
    });
  });
}

seedUsers();
seedRooms();
seedMessages();

module.exports = db;
