// app.js — Main frontend application
let socket = null;
let state = {
  me: null,
  rooms: [],
  messages: {},     // roomId -> []
  activeRoom: null,
  unread: {},
  onlineUsers: new Set(),
  typingUsers: {},  // roomId -> { uid: name }
  membersOpen: false,
  allUsers: {},     // uid -> user info
  pickedIcon: '💬',
};

const ROOM_ICONS = ['💬','🚀','🎨','💻','📊','🎯','🌍','🎮','🔒','📣'];

// ── Helpers ──────────────────────────────────────────────────────────────────
function hashColor(str) {
  const COLORS = ['#7c6af7','#2cc4a3','#e05d8b','#f59e0b','#3b82f6','#a855f7','#10b981','#f97316'];
  let h = 0; for (const c of str) h = (h * 31 + c.charCodeAt(0)) % COLORS.length;
  return COLORS[h];
}
function initials(name) { return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2); }
function makeAvatar(name, color, cls = 'sm') {
  const d = document.createElement('div');
  d.className = `avatar ${cls}`;
  d.style.background = color || hashColor(name);
  d.textContent = initials(name);
  return d;
}
function timeStr(ts) { return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
function dayStr(ts) {
  const d = new Date(ts), today = new Date();
  if (d.toDateString() === today.toDateString()) return 'Today';
  const yes = new Date(today); yes.setDate(yes.getDate() - 1);
  if (d.toDateString() === yes.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}
function $(id) { return document.getElementById(id); }
function qs(sel) { return document.querySelector(sel); }

// ── Auth ─────────────────────────────────────────────────────────────────────
function switchTab(tab) {
  $('login-form').style.display = tab === 'login' ? 'block' : 'none';
  $('register-form').style.display = tab === 'register' ? 'block' : 'none';
  $('tab-login').classList.toggle('active', tab === 'login');
  $('tab-register').classList.toggle('active', tab === 'register');
  $('auth-err').textContent = '';
}

function showErr(msg) { $('auth-err').textContent = msg; }

function quickLogin(uid) {
  $('login-username').value = uid;
  $('login-password').value = 'demo';
  login();
}

async function login() {
  const username = $('login-username').value.trim();
  const password = $('login-password').value;
  if (!username || !password) return showErr('Username and password required');
  try {
    const { user } = await API.login(username, password);
    await startApp(user);
  } catch (e) { showErr(e.message); }
}

async function register() {
  const name = $('reg-name').value.trim();
  const username = $('reg-username').value.trim();
  const password = $('reg-password').value;
  if (!name || !username || !password) return showErr('All fields required');
  if (password.length < 6) return showErr('Password too short (min 6)');
  try {
    const { user } = await API.register(name, username, password);
    await startApp(user);
  } catch (e) { showErr(e.message); }
}

async function logout() {
  if (socket) { socket.disconnect(); socket = null; }
  API.setToken(null);
  state = { me: null, rooms: [], messages: {}, activeRoom: null, unread: {}, onlineUsers: new Set(), typingUsers: {}, membersOpen: false, allUsers: {}, pickedIcon: '💬' };
  $('app-screen').classList.add('hidden');
  $('auth-screen').style.display = 'flex';
  $('auth-err').textContent = '';
}

// ── Bootstrap ─────────────────────────────────────────────────────────────────
async function startApp(user) {
  state.me = user;
  $('auth-screen').style.display = 'none';
  $('app-screen').classList.remove('hidden');

  // Avatar in header
  const wrap = $('me-avatar-wrap');
  wrap.innerHTML = '';
  wrap.appendChild(makeAvatar(user.name, user.color, 'sm'));
  $('me-name-footer').textContent = user.name;

  // Load rooms + users
  const [rooms, users] = await Promise.all([API.rooms(), API.users()]);
  state.rooms = rooms;
  users.forEach(u => state.allUsers[u.id] = u);

  renderRooms();
  if (rooms.length) await selectRoom(rooms[0].id);

  initSocket();
}

// ── Socket.io ─────────────────────────────────────────────────────────────────
function initSocket() {
  socket = io({ auth: { token: API.token } });

  socket.on('connect', () => console.log('Socket connected:', socket.id));
  socket.on('connect_error', e => console.error('Socket error:', e.message));

  socket.on('users:online', (list) => {
    list.forEach(u => state.onlineUsers.add(u.id));
    if (state.membersOpen) renderMembers();
  });
  socket.on('user:online', ({ userId }) => {
    state.onlineUsers.add(userId);
    if (state.membersOpen) renderMembers();
  });
  socket.on('user:offline', ({ userId }) => {
    state.onlineUsers.delete(userId);
    if (state.membersOpen) renderMembers();
  });

  socket.on('message:new', (msg) => {
    const rid = msg.roomId;
    if (!state.messages[rid]) state.messages[rid] = [];
    state.messages[rid].push(msg);
    if (state.activeRoom === rid) {
      appendMessage(msg);
      scrollToBottom();
    } else {
      state.unread[rid] = (state.unread[rid] || 0) + 1;
      if (msg.user !== state.me.id) {
        const u = state.allUsers[msg.user] || msg.userInfo;
        const room = state.rooms.find(r => r.id === rid);
        showNotification(u?.name || msg.user, msg.text, rid, room?.icon || '💬', room?.name || rid);
      }
    }
    updateRoomPreview(rid);
  });

  socket.on('message:deleted', ({ roomId, msgId }) => {
    if (state.messages[roomId]) state.messages[roomId] = state.messages[roomId].filter(m => m.id !== msgId);
    if (state.activeRoom === roomId) renderMessages();
  });

  socket.on('typing:start', ({ userId, name, roomId }) => {
    if (userId === state.me.id) return;
    if (!state.typingUsers[roomId]) state.typingUsers[roomId] = {};
    state.typingUsers[roomId][userId] = name;
    if (state.activeRoom === roomId) updateTypingBar();
  });
  socket.on('typing:stop', ({ userId, roomId }) => {
    if (state.typingUsers[roomId]) delete state.typingUsers[roomId][userId];
    if (state.activeRoom === roomId) updateTypingBar();
  });

  socket.on('room:created', (room) => { state.rooms.push(room); state.messages[room.id] = []; renderRooms(); });
  socket.on('room:joined', (room) => { if (!state.rooms.find(r => r.id === room.id)) { state.rooms.push(room); state.messages[room.id] = []; renderRooms(); } });
}

// ── Rooms ─────────────────────────────────────────────────────────────────────
function renderRooms(filter = '') {
  const list = $('room-list'); list.innerHTML = '';
  state.rooms
    .filter(r => r.name.toLowerCase().includes(filter.toLowerCase()))
    .forEach(room => {
      const msgs = state.messages[room.id] || [];
      const last = msgs[msgs.length - 1];
      const unread = state.unread[room.id] || 0;
      const div = document.createElement('div');
      div.className = 'room-item' + (state.activeRoom === room.id ? ' active' : '');
      div.onclick = () => selectRoom(room.id);
      let preview = last
        ? (last.system ? last.text : `${state.allUsers[last.user]?.name?.split(' ')[0] || last.user || 'System'}: ${last.text}`)
        : 'No messages yet';
      if (preview.length > 34) preview = preview.slice(0, 34) + '…';
      div.innerHTML = `
        <div class="room-icon">${room.icon || '💬'}</div>
        <div class="room-info">
          <div class="room-name">${room.name}</div>
          <div class="room-preview">${preview}</div>
        </div>
        <div class="room-meta-col">
          <div class="room-time">${last ? timeStr(last.ts) : ''}</div>
          ${unread > 0 ? `<div class="unread-badge">${unread}</div>` : ''}
        </div>`;
      list.appendChild(div);
    });
}

function filterRooms(val) { renderRooms(val); }

function updateRoomPreview(roomId) { renderRooms(); }

async function selectRoom(roomId) {
  state.activeRoom = roomId;
  state.unread[roomId] = 0;
  renderRooms();

  const room = state.rooms.find(r => r.id === roomId);
  if (!room) return;

  $('empty-state').style.display = 'none';
  $('active-chat').classList.remove('hidden');
  $('active-chat').style.display = 'flex';
  $('active-room-icon').textContent = room.icon || '💬';
  $('active-room-name').textContent = room.name;
  $('active-room-meta').textContent = `${room.members?.length || '?'} members · ${room.description || ''}`;

  // Load messages if not cached
  if (!state.messages[roomId]) {
    state.messages[roomId] = await API.messages(roomId);
  }

  renderMessages();
  scrollToBottom();
  if (state.membersOpen) await renderMembers();
  $('msg-input').focus();
}

// ── Messages ──────────────────────────────────────────────────────────────────
function renderMessages() {
  const wrap = $('messages'); wrap.innerHTML = '';
  const msgs = state.messages[state.activeRoom] || [];
  let lastDay = '', lastUser = '';
  msgs.forEach(msg => {
    const day = dayStr(msg.ts);
    if (day !== lastDay) {
      const sep = document.createElement('div'); sep.className = 'day-sep';
      sep.innerHTML = `<span>${day}</span>`; wrap.appendChild(sep);
      lastDay = day; lastUser = '';
    }
    appendMessageEl(wrap, msg, lastUser);
    lastUser = msg.system ? '' : msg.user;
  });
  const typing = state.typingUsers[state.activeRoom] || {};
  if (Object.keys(typing).length > 0) {
    const trow = document.createElement('div'); trow.className = 'msg-row'; trow.id = 'typing-row';
    const avW = document.createElement('div'); avW.className = 'msg-avatar-wrap';
    const dots = document.createElement('div'); dots.className = 'typing-dots';
    dots.innerHTML = '<span></span><span></span><span></span>';
    trow.appendChild(avW); trow.appendChild(dots); wrap.appendChild(trow);
  }
}

function appendMessage(msg) {
  const wrap = $('messages');
  const msgs = state.messages[state.activeRoom] || [];
  const prevIdx = msgs.findIndex(m => m.id === msg.id) - 1;
  const prev = prevIdx >= 0 ? msgs[prevIdx] : null;

  // Remove typing row if present
  const tr = $('typing-row'); if (tr) tr.remove();

  appendMessageEl(wrap, msg, prev?.user || '');

  const typing = state.typingUsers[state.activeRoom] || {};
  if (Object.keys(typing).length > 0) {
    const trow = document.createElement('div'); trow.className = 'msg-row'; trow.id = 'typing-row';
    const avW = document.createElement('div'); avW.className = 'msg-avatar-wrap';
    const dots = document.createElement('div'); dots.className = 'typing-dots';
    dots.innerHTML = '<span></span><span></span><span></span>';
    trow.appendChild(avW); trow.appendChild(dots); wrap.appendChild(trow);
  }
}

function appendMessageEl(wrap, msg, lastUser) {
  if (msg.system) {
    const el = document.createElement('div'); el.className = 'msg-bubble system';
    el.textContent = msg.text; wrap.appendChild(el); return;
  }
  const isMe = msg.user === state.me?.id;
  const isFirst = msg.user !== lastUser;
  const row = document.createElement('div');
  row.className = 'msg-row' + (isMe ? ' me' : '');
  const uInfo = state.allUsers[msg.user] || msg.userInfo || { name: msg.user, color: null };
  const avWrap = document.createElement('div'); avWrap.className = 'msg-avatar-wrap' + (isFirst ? '' : ' hidden');
  if (!isMe) { const av = makeAvatar(uInfo.name, uInfo.color, 'sm'); avWrap.appendChild(av); }
  const bWrap = document.createElement('div'); bWrap.className = 'msg-bubble-wrap';
  if (isFirst && !isMe) { const sn = document.createElement('div'); sn.className = 'msg-sender'; sn.textContent = uInfo.name; bWrap.appendChild(sn); }
  const bub = document.createElement('div'); bub.className = 'msg-bubble ' + (isMe ? 'me' : 'them');
  bub.textContent = msg.text;
  const tim = document.createElement('div'); tim.className = 'msg-time'; tim.textContent = timeStr(msg.ts);
  bWrap.appendChild(bub); bWrap.appendChild(tim);
  row.appendChild(avWrap); row.appendChild(bWrap);
  wrap.appendChild(row);
}

function scrollToBottom() {
  const w = $('messages'); if (w) w.scrollTop = w.scrollHeight;
}

// ── Sending ───────────────────────────────────────────────────────────────────
let typingTimeout;
function handleTyping(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 120) + 'px';
  if (!state.activeRoom || !socket) return;
  socket.emit('typing:start', { roomId: state.activeRoom });
  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => { socket.emit('typing:stop', { roomId: state.activeRoom }); }, 2500);
}

function handleKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
}

function sendMessage() {
  const inp = $('msg-input');
  const text = inp.value.trim();
  if (!text || !state.activeRoom || !socket) return;
  socket.emit('message:send', { roomId: state.activeRoom, text });
  socket.emit('typing:stop', { roomId: state.activeRoom });
  inp.value = ''; inp.style.height = '';
}

function updateTypingBar() {
  const bar = $('typing-bar'); if (!bar) return;
  const typing = state.typingUsers[state.activeRoom] || {};
  const names = Object.values(typing);
  if (!names.length) { bar.textContent = ''; return; }
  bar.textContent = names.length === 1 ? `${names[0]} is typing…` : `${names.join(', ')} are typing…`;
  // Re-render to show/hide dots
  const msgs = $('messages');
  const tr = $('typing-row');
  if (names.length > 0 && !tr) {
    const trow = document.createElement('div'); trow.className = 'msg-row'; trow.id = 'typing-row';
    const avW = document.createElement('div'); avW.className = 'msg-avatar-wrap';
    const dots = document.createElement('div'); dots.className = 'typing-dots';
    dots.innerHTML = '<span></span><span></span><span></span>';
    trow.appendChild(avW); trow.appendChild(dots); msgs.appendChild(trow);
    scrollToBottom();
  } else if (names.length === 0 && tr) { tr.remove(); }
}

// ── Members panel ─────────────────────────────────────────────────────────────
async function toggleMembers() {
  state.membersOpen = !state.membersOpen;
  const panel = $('members-panel');
  panel.classList.toggle('hidden', !state.membersOpen);
  if (state.membersOpen) await renderMembers();
}

async function renderMembers() {
  if (!state.activeRoom) return;
  let room = state.rooms.find(r => r.id === state.activeRoom);
  if (!room) return;
  // Reload room details for fresh members
  try { room = await API.get('/rooms/' + state.activeRoom); } catch {}
  const list = $('members-list'); list.innerHTML = '';
  const members = Array.isArray(room.members) ? room.members : [];
  const sorted = members.sort((a, b) => {
    const uid_a = typeof a === 'object' ? a.id : a;
    const uid_b = typeof b === 'object' ? b.id : b;
    const online = u => state.onlineUsers.has(u);
    return online(uid_b) - online(uid_a);
  });
  sorted.forEach(m => {
    const uid = typeof m === 'object' ? m.id : m;
    const u = typeof m === 'object' ? m : (state.allUsers[uid] || { name: uid, color: null });
    const online = state.onlineUsers.has(uid);
    const item = document.createElement('div'); item.className = 'member-item';
    const av = makeAvatar(u.name, u.color, 'sm');
    const info = document.createElement('div'); info.style.flex = '1'; info.style.minWidth = '0';
    info.innerHTML = `<div class="member-name">${u.name}${uid === state.me?.id ? ' <span style="color:var(--text3);font-size:10px">(you)</span>' : ''}</div>`;
    const dot = document.createElement('div'); dot.className = `status-dot ${online ? 'online' : 'offline'}`;
    item.appendChild(av); item.appendChild(info); item.appendChild(dot);
    list.appendChild(item);
  });
}

// ── Notifications ─────────────────────────────────────────────────────────────
function showNotification(from, text, roomId, icon, roomName) {
  const area = $('notification-area');
  const n = document.createElement('div'); n.className = 'notification';
  n.innerHTML = `<div style="width:32px;height:32px;border-radius:8px;background:var(--bg3);display:flex;align-items:center;justify-content:center;font-size:16px;flex-shrink:0">${icon}</div>
    <div style="min-width:0"><div class="notif-title">${from} in #${roomName}</div><div class="notif-msg">${text}</div></div>`;
  n.onclick = () => { selectRoom(roomId); n.remove(); };
  area.appendChild(n);
  setTimeout(() => { n.style.cssText += 'opacity:0;transform:translateY(-10px);transition:all 0.3s'; setTimeout(() => n.remove(), 300); }, 4000);
}

// ── Modal ─────────────────────────────────────────────────────────────────────
function showNewRoomModal() {
  $('modal-title').textContent = 'Create New Room';
  $('modal-body').innerHTML = `
    <div class="field"><label>Room Name</label><input type="text" id="new-room-name" placeholder="my-channel" /></div>
    <div class="field"><label>Description</label><input type="text" id="new-room-desc" placeholder="What's this room about?" /></div>
    <div class="field"><label>Icon</label><div class="icon-picker" id="icon-picker">
      ${ROOM_ICONS.map((e, i) => `<div class="icon-opt${i === 0 ? ' selected' : ''}" onclick="pickIcon('${e}',this)">${e}</div>`).join('')}
    </div></div>`;
  state.pickedIcon = ROOM_ICONS[0];
  $('modal-overlay').classList.remove('hidden');
}

function pickIcon(e, el) {
  state.pickedIcon = e;
  document.querySelectorAll('.icon-opt').forEach(d => d.classList.remove('selected'));
  el.classList.add('selected');
}

function closeModal() { $('modal-overlay').classList.add('hidden'); }
function closeModalIfBg(e) { if (e.target === $('modal-overlay')) closeModal(); }

async function confirmModal() {
  const name = $('new-room-name')?.value.trim();
  const desc = $('new-room-desc')?.value.trim();
  if (!name) return;
  if (socket) {
    socket.emit('room:create', { name, description: desc, icon: state.pickedIcon });
  } else {
    const room = await API.createRoom(name, desc, state.pickedIcon);
    state.rooms.push(room); state.messages[room.id] = [];
    renderRooms(); selectRoom(room.id);
  }
  closeModal();
}

// ── Auto-login if token saved ─────────────────────────────────────────────────
(async () => {
  if (API.token) {
    try { const user = await API.me(); await startApp(user); }
    catch { API.setToken(null); }
  }
})();
