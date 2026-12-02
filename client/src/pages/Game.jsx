import React, { useCallback, useEffect, useRef, useState } from 'react';
import Nav from '../components/Nav.jsx';
import Challenge from '../components/Challenge.jsx';
import { useStore } from '../store.js';
import { api } from '../api.js';
import { Engine } from '../game/engine.js';
import { dialogueFor, interactText } from '../game/dialogue.js';
import { WPX, HPX } from '../game/worldgen.js';
const DIFF = { Easy: '#7fd28a', Normal: '#e8c45a', Hard: '#e06a5a' };

export default function GamePage() {
  const cv = useRef(), mini = useRef(), eng = useRef(null);
  const store = useStore(); const { progress, flags, quests } = store;
  const [ready, setReady] = useState(false), [loadErr, setLoadErr] = useState(null);
  const [prompt, setPrompt] = useState(null), [hp, setHp] = useState([5, 5]), [dlg, setDlg] = useState(null), [dIdx, setDIdx] = useState(0), [chal, setChal] = useState(null), [toast, setToast] = useState(null), [paused, setPaused] = useState(false), [reward, setReward] = useState(null), [region, setRegion] = useState('firstlight'), [banner, setBanner] = useState(null), [inside, setInside] = useState(null), [room, setRoom] = useState(null), [boss, setBoss] = useState(null);
  const insideRef = useRef(null); insideRef.current = inside;
  const ui = useRef({}); ui.current = { dlg, chal, paused, reward, maxIdx: dlg ? dlg.lines.length + (dlg.extra ? 1 : 0) - 1 : 0 };
  const say = useCallback((m) => { setToast(m); clearTimeout(say.t); say.t = setTimeout(() => setToast(null), 4200); }, []);

  useEffect(() => {
    const e = new Engine(cv.current, {
      onPrompt: (t) => setPrompt((p) => ((p?.id ?? p?.kind) === (t?.id ?? t?.kind) && (p?.x ?? 0) === (t?.x ?? 0) ? p : t)), onHp: (h, m) => setHp([h, m]), onToast: say, onRegion: (r, old) => { setRegion(r); const B = { emberforge: ['EMBERFORGE', 'THE SILENT FORGE'], firstlight: ['FIRSTLIGHT VILLAGE', 'WHERE THE THREAD BEGINS'] }[r]; if (B && old) { setBanner(B); clearTimeout(window.__bt); window.__bt = setTimeout(() => setBanner(null), 3800); } },
      onInterior: (L) => { setInside(L); insideRef.current = L; if (L) { setBanner([L.name.toUpperCase(), (L.difficulty ? 'DIFFICULTY: ' + L.difficulty.toUpperCase() + ' · ' : '') + L.tagline.toUpperCase()]); clearTimeout(window.__bt); window.__bt = setTimeout(() => setBanner(null), 4200); } else { setRoom(null); setBoss(null); } },
      onRoom: (n) => setRoom(n), onBoss: (b) => setBoss(b),
      onKill: (en) => { if (en.claim && insideRef.current?.type === 'dungeon') return claim(en.claim, en.cfg.name, en); }, onPickup: (k) => claim(k.claim, 'Cellar Key', k),
      onPosition: (x, y) => api.put('/progress/position', { x, y }).catch(() => {}), onDeath: () => api.post('/progress/death').catch(() => {}),
    });
    e.cb.onPosition = (x, y) => api.put('/progress/position', { x, y }).catch(() => {});
    e.flags = useStore.getState().flags; eng.current = e; window.__loom = e;
    e.init(useStore.getState().progress?.position).then(() => { e.start(); setReady(true); }).catch((x) => { console.error(x); setLoadErr(x.message); });
    const down = (ev) => {
      const u = ui.current; if (ev.target.closest?.('.cm-editor, input, select, textarea')) return;
      if (ev.code === 'Escape') { if (u.chal) return; if (u.dlg) closeDlg(); else setPaused((p) => !p); return; }
      if (u.chal || u.paused || u.reward) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(ev.code)) ev.preventDefault();
      if (u.dlg) { if (ev.code === 'KeyE' || ev.code === 'Enter' || ev.code === 'Space') advance(); return; }
      e.key(ev.code, true);
      if (ev.code === 'KeyE' && !ev.repeat) interact();
      if ((ev.code === 'Space' || ev.code === 'KeyJ') && !ev.repeat) e.attack();
    };
    const up = (ev) => e.key(ev.code, false); const blur = () => e.keys.clear();
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', blur);
    return () => { const q = e.savePos(); e.cb.onPosition?.(q.x, q.y); e.stop(); window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { eng.current?.setFlags(flags); }, [flags, ready]);
  useEffect(() => { const e = eng.current; if (e) { e.paused = paused; e.locked = !!dlg || !!chal || !!reward; if (e.locked) e.keys.clear(); } }, [paused, dlg, chal, reward]);
  // minimap
  useEffect(() => {
    if (!ready) return; const c = mini.current, g = c.getContext('2d'); c.width = 160; c.height = 120; g.imageSmoothingEnabled = false;
    const id = setInterval(() => { const w = eng.current.world, WP = w.WPX || WPX, HP = w.HPX || HPX; g.fillStyle = '#000'; g.fillRect(0, 0, 160, 120); const k = Math.min(160 / WP, 120 / HP), ox = (160 - WP * k) / 2, oy = (120 - HP * k) / 2; g.drawImage(w.ground, 0, 0, WP, HP, ox, oy, WP * k, HP * k); if (w.interior) { for (const en of eng.current.enemies) if (en.state !== 'dead') { g.fillStyle = en.cfg.tier === 'boss' ? '#ff4' : '#d33'; g.fillRect(ox + en.x * k - 1, oy + en.y * k - 1, 3, 3); } const p = eng.current.player; g.fillStyle = '#fff'; g.fillRect(ox + p.x * k - 2, oy + p.y * k - 2, 4, 4); return; } for (const s of w.sites) { g.fillStyle = '#b79cff'; g.fillRect((s.gate[0] / 128) * 160 - 2, (s.gate[1] / 96) * 120 - 2, 4, 4); } const p = eng.current.player; g.fillStyle = '#fff'; g.fillRect((p.x / WPX) * 160 - 2, (p.y / HPX) * 120 - 2, 4, 4); g.fillStyle = '#d33'; g.fillRect((p.x / WPX) * 160 - 1, (p.y / HPX) * 120 - 1, 2, 2); }, 200);
    return () => clearInterval(id);
  }, [ready]);

  const closeDlg = () => { setDlg(null); setDIdx(0); };
  const advance = () => setDIdx((i) => Math.min(i + 1, ui.current.maxIdx ?? 0));
  const interact = () => {
    const t = eng.current?.interact(); if (!t) return; const st = useStore.getState();
    if (t.kind === 'npc') { setDlg({ npc: t.id, ...dialogueFor(t.id, { quests: st.quests, flags: st.flags }) }); setDIdx(0); }
    else if (t.kind === 'amb') { const r = eng.current.talk(t.id); if (r) say(`${r.name}: “${r.line || '…'}”`); }
    else if (t.kind === 'collectible') { const got = eng.current.collect(t.id); say(got ? `Found: ${t.name}! (hidden collectible)` : 'You already took this.'); }
    else if (t.kind === 'dungeon_door') enterDungeon(t.layoutId);
    else if (t.kind === 'house_door') eng.current.enterInterior(t.layoutId, {});
    else if (t.kind?.startsWith('dg_')) dgInteract(t);
    else say(interactText(t, st.flags, st.progress));
  };
  const enterDungeon = async (id) => { try { const r = await api.post(`/dungeons/${id}/enter`); eng.current.enterInterior(id, r); } catch (e) { say(e.message || 'The door will not budge.'); } };
  const claim = async (claimId, label, at) => {
    const L = insideRef.current; if (!L || L.type !== 'dungeon') return; const e = eng.current;
    try {
      const r = await api.post(`/dungeons/${L.id}/claim`, { claimId });
      if (r.state) e.setDungeonState(r.state);
      if (r.awarded) { const pt = at || e.player; e.addFx(pt.x, pt.y - 40, `+${r.xp} XP`, '#f4d58d', true); say(`${label}: +${r.xp} XP${r.item ? ` · Received: ${r.item.name}` : ''}${r.achievements?.length ? ' · Achievement unlocked!' : ''}`); useStore.getState().refresh(); if (r.state?.completed) { setBanner(['DUNGEON COMPLETE', 'THE ABANDONED HOUSE IS QUIET AGAIN']); clearTimeout(window.__bt); window.__bt = setTimeout(() => setBanner(null), 5000); } }
      return r;
    } catch (err) {
      if (!/too fast/.test(err.message || '')) { say(err.message || 'Could not record that.'); return null; }
      await new Promise((resolve) => setTimeout(resolve, 4000));
      return claim(claimId, label, at);
    }
  };
  const dgInteract = (t) => {
    const e = eng.current, L = insideRef.current;
    if (t.kind === 'dg_exit') return e.exitInterior();
    if (t.kind === 'dg_sign') return say(t.text);
    if (t.kind === 'dg_door') return say(e.dg.doorOpen[t.id] ? 'The way is open.' : t.door.lockedText);
    if (t.kind === 'dg_secret') { if (e.dg.secretOpen) return say('The wall has crumbled; a passage leads on.'); e.openSecret(); return say('You shove the cracked wall — it crumbles open!'); }
    if (t.kind === 'dg_chest') { if (e.dg.claims.has(t.claim)) return say('The chest is empty.'); return claim(t.claim, t.name); }
    if (t.kind === 'dg_collectible') { if (e.dg.claims.has(t.claim)) return; return claim(t.claim, t.name); }
    if (t.kind === 'dg_terminal') { if (e.dg.claims.has(t.claim)) return say('The rune lock hums quietly — already solved.'); setChal({ id: t.puzzle, source: { get: `/dungeons/${L.id}/puzzles/${t.puzzle}`, post: (k) => `/dungeons/${L.id}/puzzles/${t.puzzle}/${k}`, key: 'puzzle' } }); }
  };
  const dgSolved = (r) => { const e = eng.current; if (r.state) e.setDungeonState(r.state); useStore.getState().refresh(); setChal(null); say(`Rune lock solved! +${r.xp} XP — the Guardian’s gate rises.`); e.shake = e.t + 300; };
  const act = async (a) => {
    if (a.kind === 'close') return closeDlg();
    if (a.kind === 'accept') { try { await api.post(`/quests/${a.qid}/accept`); await useStore.getState().refresh(); } catch (e) { say(e.message); return closeDlg(); } closeDlg(); setChal(a.qid); }
    if (a.kind === 'open') { closeDlg(); setChal(a.qid); }
  };
  const solved = async (r) => {
    await useStore.getState().refresh(); const e = eng.current; e.player.action = { type: 'collect', t0: e.t, dur: 800 };
    setReward(r);
  };
  const npcMeta = dlg && eng.current?.npcs.find((n) => n.id === dlg.npc);
  const lines = dlg ? [...dlg.lines, ...(dlg.extra ? [dlg.extra] : [])] : [];
  const lastLine = dlg && dIdx >= lines.length - 1;
  const REGION_NAME = { firstlight: 'Firstlight Village', emberforge: 'Emberforge', wilds: 'The Wilds' };
  const rq = quests.filter((q) => q.region === (region === 'wilds' ? '' : region)); const regionPct = rq.length ? Math.round((rq.filter((q) => q.status === 'PASSED').length / rq.length) * 100) : null;
  const xpInto = (progress?.xp ?? 0) % 100; const active = quests.find((q) => q.status === 'ACCEPTED') || quests.find((q) => q.status === 'AVAILABLE');
  return (<><Nav /><div className="gamewrap">
    <canvas ref={cv} className="world" tabIndex={0} aria-label="Game world" />
    {!ready && <div className="center-screen" style={{ position: 'absolute', inset: 0, background: '#0d1208', zIndex: 9 }}>{loadErr ? <div className="err">Failed to load: {loadErr}</div> : 'Weaving the world…'}</div>}
    {ready && <>
      <div className="hud"><div className="hudbox"><div className="regionline" data-testid="hud-region">{inside ? inside.name : REGION_NAME[region]}{!inside && regionPct != null && <> · {regionPct}% restored</>}</div><b>Lv {progress?.level}</b> · {progress?.xp} XP<div className="xpbar"><i style={{ width: xpInto + '%' }} /></div><div className="hearts" aria-label={`Health ${hp[0]} of ${hp[1]}`}>{'❤'.repeat(Math.max(0, hp[0]))}<span style={{ opacity: .3 }}>{'❤'.repeat(Math.max(0, hp[1] - hp[0]))}</span></div><div>✦ Fragments {progress?.fragments}/7</div></div>
        {active && <div className="hudbox tracker"><b>{active.qid}: {active.title}</b><br /><span className="muted">{active.status === 'ACCEPTED' ? `In progress — press E near ${active.giver.split(',')[0]} to open the console` : `Speak to ${active.giver.split(',')[0]} to accept`}</span></div>}</div>
      <canvas ref={mini} className="minimap" aria-label="Minimap" />
      <div className="help"><kbd>WASD</kbd>/<kbd>↑↓←→</kbd> move · <kbd>Shift</kbd> run · <kbd>E</kbd> interact · <kbd>Space</kbd> attack · <kbd>Esc</kbd> pause</div>
      {banner && <div className="regionbanner" key={banner[0]} role="status"><h1>{banner[0]}</h1><p>{banner[1]}</p></div>}
      {prompt && !dlg && !chal && <div className="prompt"><kbd>E</kbd> {(prompt.kind === 'npc' || prompt.kind === 'amb') ? `Talk to ${prompt.name}` : prompt.kind === 'gate' ? 'Inspect the seal' : prompt.kind === 'collectible' ? 'Pick up' : prompt.kind === 'dungeon_door' ? `Enter ${prompt.label}` : prompt.kind === 'house_door' ? `Enter ${prompt.label}` : prompt.kind === 'dg_exit' ? prompt.label : prompt.kind === 'dg_chest' ? (eng.current?.dg.claims.has(prompt.claim) ? 'Empty chest' : 'Open chest') : prompt.kind === 'dg_terminal' ? 'Use the rune terminal' : prompt.kind === 'dg_secret' ? 'Push the cracked wall' : prompt.kind === 'dg_collectible' ? 'Take the ' + prompt.name : prompt.kind === 'dg_door' ? 'Inspect the door' : 'Examine'}</div>}
      {inside && <div className="roomtag" data-testid="hud-room"><b>{inside.name}</b>{inside.difficulty && <span style={{ color: DIFF[inside.difficulty] }}> · {inside.difficulty}</span>}{room && inside.type === 'dungeon' && <small> — {inside.rooms[room] || room}</small>}</div>}
      {boss && <div className="bossbar" data-testid="boss-bar"><b>{boss.name}</b><div className="bb"><i style={{ width: (100 * boss.hp / boss.max) + '%' }} /></div>{boss.vulnerable && <small>Recovering — strike now!</small>}{boss.power && <small className="warn">⚠ Heavy attack — step away!</small>}</div>}
      {toast && <div className="toast" role="status">{toast}</div>}
      {dlg && npcMeta && <div className="dialogue" role="dialog"><div className="portrait"><img src={eng.current.portraits[dlg.npc]} alt={npcMeta.name} /><b>{npcMeta.name}</b><small>{npcMeta.title}</small></div>
        <div className="dtext"><p>{lines[dIdx]}</p><div className="dactions">{!lastLine ? <button className="btn small gold" onClick={() => setDIdx(dIdx + 1)}>Next ▶ (E)</button> : dlg.actions.map((a) => <button key={a.label} className={'btn small' + (a.kind !== 'close' ? ' gold' : '')} onClick={() => act(a)}>{a.label}</button>)}</div></div></div>}
      {paused && <div className="pausemenu"><div className="parch" style={{ minWidth: 280, textAlign: 'center' }}><h2>Paused</h2><p className="muted">Progress is saved on the server.</p><button className="btn gold" onClick={() => setPaused(false)}>Resume</button></div></div>}
      {reward && <div className="reward"><div className="parch"><h2>Quest complete!</h2><p><b>+{reward.xp} XP</b> · Level {reward.level}</p><p>{reward.restoration?.text}</p>{reward.reward && <p>Received: <b>{reward.reward.itemName}</b></p>}{reward.achievements?.length > 0 && <p>🏆 Achievement unlocked</p>}
        <button className="btn gold" onClick={() => { setReward(null); setChal(null); say(reward.restoration?.text); }}>Back to the world</button></div></div>}
    </>}
    {chal && !reward && (typeof chal === 'string' ? <Challenge qid={chal} onClose={() => setChal(null)} onSolved={solved} /> : <Challenge qid={chal.id} source={chal.source} onClose={() => setChal(null)} onSolved={dgSolved} />)}
  </div></>);
}
