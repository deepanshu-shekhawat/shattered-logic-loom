import React, { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useStore } from './store.js';
import Landing from './pages/Landing.jsx';
import { Login, Register } from './pages/Auth.jsx';
import GamePage from './pages/Game.jsx';
import { WorldMap, Quests, Inventory, Profile, Leaderboard } from './pages/Menus.jsx';
import { Admin, AdminQuests } from './pages/Admin.jsx';
function Guard({ children, admin }) {
  const { user, ready } = useStore(); const loc = useLocation();
  if (!ready) return <div className="center-screen">Loading the Loom…</div>;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (admin && user.role !== 'admin') return <Navigate to="/game" replace />;
  return children;
}
export default function App() {
  const boot = useStore((s) => s.boot); useEffect(() => { boot(); }, [boot]);
  return (
    <Routes>
      <Route path="/" element={<Landing />} /><Route path="/login" element={<Login />} /><Route path="/register" element={<Register />} />
      <Route path="/game" element={<Guard><GamePage /></Guard>} />
      <Route path="/world-map" element={<Guard><WorldMap /></Guard>} /><Route path="/quests" element={<Guard><Quests /></Guard>} />
      <Route path="/inventory" element={<Guard><Inventory /></Guard>} /><Route path="/profile" element={<Guard><Profile /></Guard>} />
      <Route path="/leaderboard" element={<Guard><Leaderboard /></Guard>} />
      <Route path="/admin" element={<Guard admin><Admin /></Guard>} /><Route path="/admin/quests" element={<Guard admin><AdminQuests /></Guard>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
