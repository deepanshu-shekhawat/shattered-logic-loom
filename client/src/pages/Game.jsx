import React, { useCallback, useEffect, useRef, useState } from 'react';
import Nav from '../components/Nav.jsx';
import Challenge from '../components/Challenge.jsx';
import { useStore } from '../store.js';
import { api } from '../api.js';
import { Engine } from '../game/engine.js';
import { dialogueFor, interactText } from '../game/dialogue.js';
import { WPX, HPX } from '../game/worldgen.js';

export default function GamePage() {
  const cv = useRef(), mini = useRef(), eng = useRef(null);
  const store = useStore(); const { progress, flags, quests } = store;
  const [ready, setReady] = useState(false), [loadErr, setLoadErr] = useState(null);
  const [prompt, setPrompt] = useState(null), [hp, setHp] = useState([5, 5]), [dlg, setDlg] = useState(null), [dIdx, setDIdx] = useState(0), [chal, setChal] = useState(null), [toast, setToast] = useState(null), [paused, setPaused] = useState(false), [reward, setReward] = useState(null), [region, setRegion] = useState('firstlight'), [banner, setBanner] = useState(null);
  const ui = useRef({}); ui.current = { dlg, chal, paused, reward, maxIdx: dlg ? dlg.lines.length + (dlg.extra ? 1 : 0) - 1 : 0 };
  const say = useCallback((m) => { setToast(m); clearTimeout(say.t); say.t = setTimeout(() => setToast(null), 4200); }, []);

  useEffect(() => {
    const e = new Engine(cv.current, {
      onPrompt: (t) => setPrompt((p) => ((p?.id ?? p?.kind) === (t?.id ?? t?.kind) && (p?.x ?? 0) === (t?.x ?? 0) ? p : t)), onHp: (h, m) => setHp([h, m]), onToast: say, onRegion: (r, old) => { setRegion(r); const B = { emberforge: ['EMBERFORGE', 'THE SILENT FORGE'], firstlight: ['FIRSTLIGHT VILLAGE', 'WHERE THE THREAD BEGINS'] }[r]; if (B && old) { setBanner(B); clearTimeout(window.__bt); window.__bt = setTimeout(() => setBanner(null), 3800); } },
      onPosition: (x, y) => api.put('/progress/position', { x, y }).catch(() => {}), onDeath: () => api.post('/progress/death').catch(() => {}),
      onDungeon: (entered, dungeon) => {
        if (entered) { setRegion('dungeon'); setBanner([dungeon.name.toUpperCase(), `${dungeon.difficulty.toUpperCase()} DIFFICULTY`]); clearTimeout(window.__bt); window.__bt = setTimeout(() => setBanner(null), 3800); }
        else { setRegion('firstlight'); say('Returned to the overworld.'); }
      },
      onDungeonReward: (rewardId, encounterId) => api.post(`/dungeons/abandoned_house/reward`, { rewardId, encounterId }).then((r) => { if (r.awarded) say(`Dungeon reward: ${r.rewardName || 'loot'} (+${r.xp} XP)`); useStore.getState().refresh(); }).catch((e) => say(e.message)),
      onDungeonState: (action, id) => api.post('/dungeons/abandoned_house/state', { action, id }).catch((e) => say(e.message)),
    });
    e.flags = useStore.getState().flags; eng.current = e; window.__loom = e;
    e.init(useStore.getState().progress?.position).then(async () => {
      try { const d = await api.get('/dungeons/abandoned_house'); e.dungeonProgress = { ...e.dungeonProgress, ...d.dungeon }; } catch {}
      e.start(); setReady(true);
    }).catch((x) => { console.error(x); setLoadErr(x.message); });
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
    return () => { e.cb.onPosition?.(Math.round(e.player.x), Math.round(e.player.y)); e.stop(); window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { eng.current?.setFlags(flags); }, [flags, ready]);
  useEffect(() => { const e = eng.current; if (e) { e.paused = paused; e.locked = !!dlg || !!chal || !!reward; if (e.locked) e.keys.clear(); } }, [paused, dlg, chal, reward]);
  // minimap
  useEffect(() => {
    if (!ready) return; const c = mini.current, g = c.getContext('2d'); c.width = 160; c.height = 120; g.imageSmoothingEnabled = false;
    const id = setInterval(() => { const w = eng.current.world; const maxX = w.WPX || WPX, maxY = w.HPX || HPX; g.drawImage(w.ground, 0, 0, maxX, maxY, 0, 0, 160, 120); if (!eng.current.inDungeon) for (const s of w.sites) { g.fillStyle = '#b79cff'; g.fillRect((s.gate[0] / 128) * 160 - 2, (s.gate[1] / 96) * 120 - 2, 4, 4); } const p = eng.current.player; g.fillStyle = '#fff'; g.fillRect((p.x / maxX) * 160 - 2, (p.y / maxY) * 120 - 2, 4, 4); g.fillStyle = '#d33'; g.fillRect((p.x / maxX) * 160 - 1, (p.y / maxY) * 120 - 1, 2, 2); }, 200);
    return () => clearInterval(id);
  }, [ready]);

  const closeDlg = () => { setDlg(null); setDIdx(0); };
  const advance = () => setDIdx((i) => Math.min(i + 1, ui.current.maxIdx ?? 0));
  const interact = () => {
    const t = eng.current?.interact(); if (!t) return; const st = useStore.getState();
    if (t.kind === 'dungeon') { eng.current.enterDungeon(t.dungeonId); }
    else if (t.kind === 'dungeon_exit') { eng.current.exitDungeon(); }
    else if (t.kind === 'dungeon_chest') {
      if (!eng.current.openDungeonChest(t.id)) return say('The chest is already empty.');
      api.post('/dungeons/abandoned_house/state', { action: 'open_chest', id: t.id }).then((r) => { say(r.already ? 'The chest is already empty.' : 'Treasure: Guardian Blade + 20 XP'); useStore.getState().refresh(); eng.current.cb.onDungeonReward?.('storage_chest', t.id); }).catch((e) => say(e.message));
    }
    else if (t.kind === 'dungeon_key') {
      if (!eng.current.collectDungeonKey(t.id)) return say('You already hold this key.');
      api.post('/dungeons/abandoned_house/state', { action: 'collect_key', id: t.id }).then(() => say('Found: Abandoned House Key')).catch((e) => say(e.message));
    }
    else if (t.kind === 'dungeon_locked') {
      if (eng.current.keysInDungeon?.size) { say('The gate unlocks.'); eng.current.world.lockedCollider.off = true; }
      else say('The gate is locked. Search the side room for the key.');
    }
    else if (t.kind === 'dungeon_collectible') {
      if (!eng.current.collectDungeonItem(t.id)) return say('You already collected this trinket.');
      api.post('/dungeons/abandoned_house/state', { action: 'collect_collectible', id: t.id }).then(() => say('Found hidden collectible: House Coin')).catch((e) => say(e.message));
    }
    else if (t.kind === 'npc') { setDlg({ npc: t.id, ...dialogueFor(t.id, { quests: st.quests, flags: st.flags }) }); setDIdx(0); }
    else if (t.kind === 'amb') { const r = eng.current.talk(t.id); if (r) say(`${r.name}: “${r.line || '…'}”`); }
    else if (t.kind === 'collectible') { const got = eng.current.collect(t.id); say(got ? `Found: ${t.name}! (hidden collectible)` : 'You already took this.'); }
    else say(interactText(t, st.flags, st.progress));
  };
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
  const REGION_NAME = { firstlight: 'Firstlight Village', emberforge: 'Emberforge', wilds: 'The Wilds', dungeon: 'The Abandoned House' };
  const rq = quests.filter((q) => q.region === (region === 'wilds' ? '' : region)); const regionPct = rq.length ? Math.round((rq.filter((q) => q.status === 'PASSED').length / rq.length) * 100) : null;
  const xpInto = (progress?.xp ?? 0) % 100; const active = quests.find((q) => q.status === 'ACCEPTED') || quests.find((q) => q.status === 'AVAILABLE');
  return (<><Nav /><div className="gamewrap">
    <canvas ref={cv} className="world" tabIndex={0} aria-label="Game world" />
    {!ready && <div className="center-screen" style={{ position: 'absolute', inset: 0, background: '#0d1208', zIndex: 9 }}>{loadErr ? <div className="err">Failed to load: {loadErr}</div> : 'Weaving the world…'}</div>}
    {ready && <>
      <div className="hud"><div className="hudbox"><div className="regionline" data-testid="hud-region">{REGION_NAME[region]}{regionPct != null && <> · {regionPct}% restored</>}</div><b>Lv {progress?.level}</b> · {progress?.xp} XP<div className="xpbar"><i style={{ width: xpInto + '%' }} /></div><div className="hearts" aria-label={`Health ${hp[0]} of ${hp[1]}`}>{'❤'.repeat(Math.max(0, hp[0]))}<span style={{ opacity: .3 }}>{'❤'.repeat(Math.max(0, hp[1] - hp[0]))}</span></div><div>✦ Fragments {progress?.fragments}/7</div></div>
        {active && <div className="hudbox tracker"><b>{active.qid}: {active.title}</b><br /><span className="muted">{active.status === 'ACCEPTED' ? `In progress — press E near ${active.giver.split(',')[0]} to open the console` : `Speak to ${active.giver.split(',')[0]} to accept`}</span></div>}</div>
      <canvas ref={mini} className="minimap" aria-label="Minimap" />
      <div className="help"><kbd>WASD</kbd>/<kbd>↑↓←→</kbd> move · <kbd>Shift</kbd> run · <kbd>E</kbd> interact · <kbd>Space</kbd> attack · <kbd>Esc</kbd> pause</div>
      {banner && <div className="regionbanner" key={banner[0]} role="status"><h1>{banner[0]}</h1><p>{banner[1]}</p></div>}
      {prompt && !dlg && !chal && <div className="prompt"><kbd>E</kbd> {(prompt.kind === 'npc' || prompt.kind === 'amb') ? `Talk to ${prompt.name}` : prompt.kind === 'gate' ? 'Inspect the seal' : prompt.kind === 'collectible' || prompt.kind === 'dungeon_collectible' ? 'Pick up' : prompt.kind === 'dungeon' ? 'Enter The Abandoned House' : prompt.kind === 'dungeon_exit' ? 'Return to Firstlight' : prompt.kind === 'dungeon_chest' ? 'Open treasure chest' : prompt.kind === 'dungeon_key' ? 'Take the key' : prompt.kind === 'dungeon_locked' ? 'Inspect locked gate' : 'Examine'}</div>}
      {toast && <div className="toast" role="status">{toast}</div>}
      {dlg && npcMeta && <div className="dialogue" role="dialog"><div className="portrait"><img src={eng.current.portraits[dlg.npc]} alt={npcMeta.name} /><b>{npcMeta.name}</b><small>{npcMeta.title}</small></div>
        <div className="dtext"><p>{lines[dIdx]}</p><div className="dactions">{!lastLine ? <button className="btn small gold" onClick={() => setDIdx(dIdx + 1)}>Next ▶ (E)</button> : dlg.actions.map((a) => <button key={a.label} className={'btn small' + (a.kind !== 'close' ? ' gold' : '')} onClick={() => act(a)}>{a.label}</button>)}</div></div></div>}
      {paused && <div className="pausemenu"><div className="parch" style={{ minWidth: 280, textAlign: 'center' }}><h2>Paused</h2><p className="muted">Progress is saved on the server.</p><button className="btn gold" onClick={() => setPaused(false)}>Resume</button></div></div>}
      {reward && <div className="reward"><div className="parch"><h2>Quest complete!</h2><p><b>+{reward.xp} XP</b> · Level {reward.level}</p><p>{reward.restoration?.text}</p>{reward.reward && <p>Received: <b>{reward.reward.itemName}</b></p>}{reward.achievements?.length > 0 && <p>🏆 Achievement unlocked</p>}
        <button className="btn gold" onClick={() => { setReward(null); setChal(null); say(reward.restoration?.text); }}>Back to the world</button></div></div>}
    </>}
    {chal && !reward && <Challenge qid={chal} onClose={() => setChal(null)} onSolved={solved} />}
  </div></>);
}
