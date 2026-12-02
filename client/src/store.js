import { create } from 'zustand';
import { api } from './api.js';
export const useStore = create((set, get) => ({
  user: null, ready: false, progress: null, flags: {}, regions: {}, quests: [], inventory: [],
  async boot() { try { const { user } = await api.get('/auth/me'); set({ user }); await get().refresh(); } catch { set({ user: null }); } set({ ready: true }); },
  async refresh() {
    const [p, w, q, i] = await Promise.all([api.get('/progress'), api.get('/world'), api.get('/quests?limit=100'), api.get('/inventory')]);
    set({ progress: p.progress, flags: w.flags, regions: w.regions, quests: q.items, inventory: i.items });
  },
  async login(email, password) { const { user } = await api.post('/auth/login', { email, password }); set({ user }); await get().refresh(); },
  async register(username, email, password) { const { user } = await api.post('/auth/register', { username, email, password }); set({ user }); await get().refresh(); },
  async logout() { await api.post('/auth/logout'); set({ user: null, progress: null, flags: {}, quests: [], inventory: [] }); },
}));
