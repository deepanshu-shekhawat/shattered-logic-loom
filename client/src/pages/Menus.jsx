import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Nav from '../components/Nav.jsx';
import { useStore } from '../store.js';
import { api } from '../api.js';
import { SITES, WPX, HPX } from '../game/worldgen.js';
const Shell = ({ title, sub, children }) => (<><Nav /><div className="page"><h1 className="title">{title}</h1>{sub && <p className="muted" style={{ marginTop: 0 }}>{sub}</p>}{children}</div></>);
const needRefresh = () => { const r = useStore.getState().refresh; useEffect(() => { r(); }, []); };

export function WorldMap() {
  needRefresh(); const { regions, progress, flags } = useStore(); const ref = useRef();
  useEffect(() => { let dead = false; const c = ref.current; const g = c.getContext('2d'); c.width = 128; c.height = 96; g.fillStyle = '#2f4a22'; g.fillRect(0, 0, 128, 96); g.fillStyle = '#6a4b2a'; for (const s of SITES) { g.fillRect(Math.min(64, s.tx), 48, Math.abs(s.tx - 64) + 1, 2); g.fillRect(64, Math.min(48, s.ty), 2, Math.abs(s.ty - 48) + 1); } return () => { dead = true; }; }, []);
  const st = (id) => (id === 'firstlight' ? (regions.firstlight || 'damaged') : 'sealed');
  const pins = [{ id: 'firstlight', name: 'Firstlight Village', x: 64, y: 48 }, ...SITES.map((s) => ({ id: s.id, name: s.name, x: s.tx, y: s.ty, topics: s.topics }))];
  return (<Shell title="World Map" sub="Firstlight is open. The six gates beyond it stay sealed until their Loom fragments are recovered — their quests are still being written.">
    <div className="worldmap"><canvas ref={ref} />{pins.map((p) => <div key={p.id} className={'pin ' + (st(p.id) === 'sealed' ? 'sealed' : '')} style={{ left: `${(p.x / 128) * 100}%`, top: `${(p.y / 96) * 100}%` }}>{st(p.id) === 'sealed' ? '🔒 ' : st(p.id) === 'restored' ? '✔ ' : '⚠ '}{p.name}</div>)}</div>
    <div className="grid g3" style={{ marginTop: 14 }}>{pins.map((p) => <div key={p.id} className="parch"><h3>{p.name}</h3><p style={{ margin: 0 }}>{p.id === 'firstlight' ? `Arrays · Strings — ${st(p.id)}` : p.topics}</p><span className={'badge b-' + (st(p.id) === 'sealed' ? 'LOCKED' : 'AVAILABLE')}>{st(p.id).toUpperCase()}</span></div>)}</div>
    <p className="muted">Loom fragments: {progress?.fragments ?? 0} / 7 · Village restored: {Object.values(flags).filter(Boolean).length} / 8 repairs</p>
  </Shell>);
}
export function Quests() {
  needRefresh(); const { quests } = useStore(); const [q, setQ] = useState(''); const [d, setD] = useState('');
  const list = quests.filter((x) => (!d || x.difficulty === d) && (!q || (x.title + x.topic + x.qid).toLowerCase().includes(q.toLowerCase())));
  return (<Shell title="Quest Journal" sub={`${quests.filter((x) => x.status === 'PASSED').length} of ${quests.length} available quests complete. Catalog target: 50 (Q01–Q50).`}>
    <div style={{ display: 'flex', gap: 8, margin: '10px 0' }}><input placeholder="Search quests…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search quests" /><select style={{ width: 160 }} value={d} onChange={(e) => setD(e.target.value)} aria-label="Difficulty"><option value="">All difficulties</option>{['Easy', 'Medium', 'Hard'].map((x) => <option key={x}>{x}</option>)}</select></div>
    <div className="grid">{list.map((x) => (<div key={x.qid} className="parch" style={{ opacity: x.status === 'LOCKED' ? 0.6 : 1 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><b>{x.qid}</b><h3 style={{ margin: 0 }}>{x.title}</h3><span className={'badge b-' + x.status}>{x.status}</span><span className={'badge b-' + x.difficulty}>{x.difficulty}</span><span className="muted" style={{ marginLeft: 'auto' }}>+{x.xp} XP</span></div>
      <p style={{ margin: '6px 0' }}><i>{x.region} · {x.giver} · {x.topic}</i></p>
      <p style={{ margin: '4px 0' }}>{x.story}</p>
      <p style={{ margin: '4px 0', fontSize: '.88rem' }}><b>Objectives:</b> {x.objectives?.join(', ')} · <b>Reward:</b> {x.reward?.itemName} · <b>Restores:</b> {x.restoration?.text}</p>
      {x.prerequisites?.length > 0 && <p style={{ margin: 0, fontSize: '.8rem' }} className="muted">Requires {x.prerequisites.join(', ')}</p>}
    </div>))}{!list.length && <div className="parch">No quests match.</div>}</div>
    <p className="muted" style={{ marginTop: 16 }}>Accept quests by talking to their giver in the world — Mira waits in Firstlight Village. <Link to="/game">Go to the world →</Link></p>
  </Shell>);
}
export function Inventory() {
  needRefresh(); const { inventory, progress } = useStore();
  return (<Shell title="Inventory" sub="Items are granted by the server the first time you pass each quest.">
    <div className="grid g3">{inventory.map((i) => <div key={i._id} className="parch"><h3>{i.itemId.includes('loom') ? '✦ ' : ''}{i.name}</h3><p className="muted" style={{ margin: 0 }}>Earned from {i.sourceQuest}</p></div>)}{!inventory.length && <div className="parch">Your pack is empty. Complete quests to earn items.</div>}</div>
    <p>Loom fragments: <b>{progress?.fragments ?? 0}</b></p></Shell>);
}
export function Profile() {
  needRefresh(); const { user, progress, quests } = useStore();
  const ach = { first_quest: 'First Quest — pass your first challenge', loom_fragment_1: 'Fragment Bearer — recovered Loom Fragment I' };
  const nextLevelXp = (progress?.level ?? 1) * 100;
  return (<Shell title={user?.username || 'Profile'} sub={user?.email}>
    <div className="grid g3"><div className="parch"><div className="stat">{progress?.level}</div><div className="statl">Level</div></div><div className="parch"><div className="stat">{progress?.xp}</div><div className="statl">XP (next level at {nextLevelXp})</div></div><div className="parch"><div className="stat">{progress?.completed.length}/{quests.length}</div><div className="statl">Quests passed</div></div><div className="parch"><div className="stat">{progress?.fragments}</div><div className="statl">Loom fragments</div></div><div className="parch"><div className="stat">{progress?.deaths}</div><div className="statl">Falls</div></div></div>
    <h2>Achievements</h2><div className="grid g2">{(progress?.achievements || []).map((a) => <div key={a} className="parch">🏆 {ach[a] || a}</div>)}{!progress?.achievements?.length && <div className="parch muted">None yet.</div>}</div></Shell>);
}
export function Leaderboard() {
  const [rows, setRows] = useState([]); const [cache, setCache] = useState('');
  useEffect(() => { api.get('/leaderboard').then((r) => { setRows(r.items); setCache(r.cache); }); }, []);
  return (<Shell title="Leaderboard" sub={`Top apprentices by XP · served from cache: ${cache || '…'}`}><div className="parch"><table><thead><tr><th>#</th><th>Apprentice</th><th>Level</th><th>XP</th><th>Quests</th><th>Fragments</th></tr></thead><tbody>{rows.map((r) => <tr key={r.rank}><td>{r.rank}</td><td>{r.username}</td><td>{r.level}</td><td>{r.xp}</td><td>{r.quests}</td><td>{r.fragments}</td></tr>)}</tbody></table></div></Shell>);
}
