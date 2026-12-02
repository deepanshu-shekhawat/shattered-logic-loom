import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Nav from '../components/Nav.jsx';
import { api } from '../api.js';
const Shell = ({ title, children }) => (<><Nav /><div className="page"><h1 className="title">{title}</h1>{children}</div></>);
const Dot = ({ ok }) => <span className={'dot ' + (ok ? 'ok' : 'bad')} />;
export function Admin() {
  const [o, setO] = useState(null), [s, setS] = useState(null), [demo, setDemo] = useState(null), [err, setErr] = useState(null);
  const load = () => Promise.all([api.get('/admin/overview'), api.get('/admin/system')]).then(([a, b]) => { setO(a); setS(b); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, []);
  const burst = async () => { let n = 0; for (let i = 0; i < 14; i++) { try { await api.post('/auth/login', { email: 'rate@limit.demo', password: 'x' }); } catch (e) { if (e.status === 429) n++; } } setDemo(`Fired 14 bad logins → ${n} were blocked with HTTP 429`); load(); };
  if (err) return <Shell title="Admin"><div className="err">{err}</div></Shell>;
  return (<Shell title="Administrator Dashboard"><div style={{ display: 'flex', gap: 8 }}><Link className="btn" to="/admin/quests">Manage quests →</Link></div>
    {o && <div className="grid g3" style={{ marginTop: 14 }}>
      {[['Total users', o.users], ['Active (24h)', o.activePlayers24h], ['Quest completions', o.questCompletions], ['Submissions', `${o.submissions.passed}/${o.submissions.total} passed`], ['Quests in catalog', `${o.questCount}/50`]].map(([l, v]) => <div key={l} className="parch"><div className="stat">{v}</div><div className="statl">{l}</div></div>)}
      <div className="parch"><div className="statl">Attempts by status</div>{Object.entries(o.attemptsByStatus).map(([k, v]) => <div key={k}>{k}: <b>{v}</b></div>)}</div>
      <div className="parch"><div className="statl">Region progress (completions)</div>{Object.entries(o.regionProgress).map(([k, v]) => <div key={k}>{k}: <b>{v}</b></div>)}{!Object.keys(o.regionProgress).length && <span className="muted">none yet</span>}</div></div>}
    {s && <><h2>System</h2><div className="grid g2">
      <div className="parch"><h3>API</h3><Dot ok /> {s.api.status} · up {s.api.uptimeSec}s · node {s.api.node}<h3>Database</h3><Dot ok={s.database.state === 'connected'} /> MongoDB {s.database.state} ({s.database.name})</div>
      <div className="parch"><h3>Redis / cache</h3><Dot ok={s.cache.redisConnected} /> backend: <b>{s.cache.backend}</b> {s.cache.ping && `(PING→${s.cache.ping})`}{!s.cache.redisConnected && <div className="muted" style={{ fontSize: '.85rem' }}>Redis not connected — using in-memory fallback. {s.cache.lastError}</div>}
        <table><tbody><tr><td>Hits</td><td><b>{s.cache.hits}</b></td><td>Misses</td><td><b>{s.cache.misses}</b></td></tr><tr><td>Sets</td><td>{s.cache.sets}</td><td>Invalidations</td><td>{s.cache.invalidations}</td></tr></tbody></table>
        <button className="btn small" onClick={async () => setDemo('Cache demo: ' + JSON.stringify(await api.get('/admin/cache-demo')))}>Run cache demo</button></div>
      <div className="parch" style={{ gridColumn: '1/-1' }}><h3>Rate-limit events ({s.rateLimitTotal})</h3><button className="btn small" onClick={burst}>Demo: trigger login limiter</button>{demo && <div className="okmsg" style={{ wordBreak: 'break-all' }}>{demo}</div>}
        <table><thead><tr><th>Limiter</th><th>Path</th><th>IP</th><th>When</th></tr></thead><tbody>{s.rateLimitEvents.map((e, i) => <tr key={i}><td>{e.limiter}</td><td>{e.path}</td><td>{e.ip}</td><td>{e.at}</td></tr>)}</tbody></table></div></div></>}
  </Shell>);
}
export function AdminQuests() {
  const [items, setItems] = useState([]); const [edit, setEdit] = useState(null); const [msg, setMsg] = useState(null);
  const load = () => api.get('/quests?limit=100').then((r) => setItems(r.items));
  useEffect(() => { load(); }, []);
  const save = async (e) => { e.preventDefault(); try { await api.put('/quests/' + edit.qid, { title: edit.title, xp: Number(edit.xp), difficulty: edit.difficulty, prerequisites: edit.prerequisites.split(',').map((s) => s.trim()).filter(Boolean) }); setMsg({ ok: 'Saved — catalog cache invalidated.' }); setEdit(null); load(); } catch (x) { setMsg({ err: x.data?.details?.join(' · ') || x.message }); } };
  const del = async (q) => { if (!confirm(`Delete ${q.qid}?`)) return; try { await api.del('/quests/' + q.qid); load(); } catch (x) { setMsg({ err: x.message }); } };
  return (<Shell title="Quest Management"><p className="muted">Edit rewards (XP), difficulty and prerequisites. Creating new quests (full problem + tests) is supported by <code>POST /api/quests</code>; see README for the JSON shape and the Q09–Q50 import.</p>
    {msg?.ok && <div className="okmsg">{msg.ok}</div>}{msg?.err && <div className="err">{msg.err}</div>}
    <div className="parch"><table><thead><tr><th>ID</th><th>Title</th><th>Region</th><th>Topic</th><th>Diff</th><th>XP</th><th>Prereq</th><th /></tr></thead><tbody>{items.map((q) => <tr key={q.qid}><td>{q.qid}</td><td>{q.title}</td><td>{q.region}</td><td>{q.topic}</td><td>{q.difficulty}</td><td>{q.xp}</td><td>{q.prerequisites.join(', ')}</td><td><button className="btn small" onClick={() => setEdit({ ...q, prerequisites: q.prerequisites.join(', ') })}>Edit</button> <button className="btn small red" onClick={() => del(q)}>Delete</button></td></tr>)}</tbody></table></div>
    {edit && <form className="parch" style={{ marginTop: 14 }} onSubmit={save}><h3>Edit {edit.qid}</h3><label>Title</label><input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /><label>XP reward</label><input type="number" min="0" value={edit.xp} onChange={(e) => setEdit({ ...edit, xp: e.target.value })} /><label>Difficulty</label><select value={edit.difficulty} onChange={(e) => setEdit({ ...edit, difficulty: e.target.value })}>{['Easy', 'Medium', 'Hard'].map((d) => <option key={d}>{d}</option>)}</select><label>Prerequisites (comma separated)</label><input value={edit.prerequisites} onChange={(e) => setEdit({ ...edit, prerequisites: e.target.value })} /><div style={{ marginTop: 12, display: 'flex', gap: 8 }}><button className="btn gold">Save</button><button type="button" className="btn" onClick={() => setEdit(null)}>Cancel</button></div></form>}
  </Shell>);
}
