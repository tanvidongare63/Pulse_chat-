// api.js — REST API wrapper
const API = {
  token: localStorage.getItem('pulse_token') || null,

  headers() {
    return { 'Content-Type': 'application/json', ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}) };
  },

  async post(path, body) {
    const r = await fetch('/api' + path, { method: 'POST', headers: this.headers(), body: JSON.stringify(body) });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Request failed');
    return data;
  },

  async get(path) {
    const r = await fetch('/api' + path, { headers: this.headers() });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Request failed');
    return data;
  },

  async del(path) {
    const r = await fetch('/api' + path, { method: 'DELETE', headers: this.headers() });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Request failed');
    return data;
  },

  setToken(t) { this.token = t; if(t) localStorage.setItem('pulse_token', t); else localStorage.removeItem('pulse_token'); },

  async login(username, password) {
    const data = await this.post('/auth/login', { username, password });
    this.setToken(data.token);
    return data;
  },

  async register(name, username, password) {
    const data = await this.post('/auth/register', { name, username, password });
    this.setToken(data.token);
    return data;
  },

  async me()       { return this.get('/auth/me'); },
  async users()    { return this.get('/auth/users'); },
  async rooms()    { return this.get('/rooms'); },
  async messages(roomId, limit=50) { return this.get(`/messages/${roomId}?limit=${limit}`); },
  async createRoom(name, description, icon) { return this.post('/rooms', { name, description, icon }); },
};
