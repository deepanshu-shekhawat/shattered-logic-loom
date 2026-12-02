import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import Nav from '../components/Nav.jsx';
import { useStore } from '../store.js';
function Form({ mode }) {
  const nav = useNavigate(), loc = useLocation(); const { login, register } = useStore();
  const [f, setF] = useState({ username: '', email: '', password: '' }); const [err, setErr] = useState(null); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => { e.preventDefault(); setErr(null); setBusy(true); try { mode === 'login' ? await login(f.email, f.password) : await register(f.username, f.email, f.password); nav(loc.state?.from || '/game'); } catch (x) { setErr(x.data?.details?.join(' · ') || x.message); } setBusy(false); };
  return (<><Nav /><div className="page" style={{ maxWidth: 440 }}><form className="parch" onSubmit={submit}>
    <h2>{mode === 'login' ? 'Return to the Order' : 'Join the Order of Logic'}</h2>
    {mode === 'register' && <><label htmlFor="u">Apprentice name</label><input id="u" value={f.username} onChange={set('username')} required minLength={3} maxLength={24} autoComplete="username" /></>}
    <label htmlFor="e">Email</label><input id="e" type="email" value={f.email} onChange={set('email')} required autoComplete="email" />
    <label htmlFor="p">Password</label><input id="p" type="password" value={f.password} onChange={set('password')} required minLength={mode === 'register' ? 8 : 1} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
    {err && <div className="err" role="alert">{err}</div>}
    <button className="btn gold" disabled={busy} style={{ width: '100%', marginTop: 14 }}>{busy ? '…' : mode === 'login' ? 'Sign in' : 'Create apprentice'}</button>
    <p style={{ textAlign: 'center', fontSize: '.9rem' }}>{mode === 'login' ? <>New here? <Link to="/register">Register</Link></> : <>Already enrolled? <Link to="/login">Sign in</Link></>}</p>
  </form></div></>);
}
export const Login = () => <Form mode="login" />; export const Register = () => <Form mode="register" />;
