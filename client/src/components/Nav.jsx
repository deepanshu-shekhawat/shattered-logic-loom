import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useStore } from '../store.js';
export default function Nav() {
  const { user, logout, progress } = useStore(); const nav = useNavigate();
  const L = ({ to, children }) => <NavLink to={to} className={({ isActive }) => 'navlink' + (isActive ? ' active' : '')}>{children}</NavLink>;
  return (
    <header className="topnav"><NavLink to="/" className="brand">⚜ Shattered Logic Loom</NavLink>
      <nav>{user && <><L to="/game">World</L><L to="/world-map">Map</L><L to="/quests">Journal</L><L to="/inventory">Inventory</L><L to="/leaderboard">Ranks</L><L to="/profile">Profile</L>{user.role === 'admin' && <L to="/admin">Admin</L>}</>}</nav>
      <div className="navright">{user ? <><span className="chip">Lv {progress?.level ?? 1} · {progress?.xp ?? 0} XP</span><button className="btn small" onClick={async () => { await logout(); nav('/'); }}>Leave</button></> : <><NavLink className="btn small" to="/login">Sign in</NavLink><NavLink className="btn small gold" to="/register">Begin</NavLink></>}</div>
    </header>
  );
}
