const { chromium } = require('/opt/npm-tools/node_modules/playwright'); const SOL = require('./sol.json'); const fs = require('fs');
const S = '/tmp/claude-0/-home-claude/83fd1011-cfe8-5af0-a8d1-435910ec72d1/scratchpad/e2e/'; fs.mkdirSync(S, { recursive: true });
const log = []; const ok = (c, m) => { log.push((c ? 'PASS ' : 'FAIL ') + m); console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const name = 'e2e' + Date.now() % 1000000, email = name + '@t.io'; let cookie = '';
  const call = async (m, u, b) => { const r = await fetch('http://127.0.0.1:4000/api' + u, { method: m, headers: { 'Content-Type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; return r.json().catch(() => ({})); };
  let P; const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1280, height: 760 } })).newPage();
  P = p; const errs = []; p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/401/.test(m.text())) errs.push(m.text()); });
  const shot = (f) => p.screenshot({ path: S + f });
  const eng = (fn, a) => p.evaluate(fn, a);
  // 1. a brand-new player is blocked at the sealed gate (walks with the keyboard)
  await p.goto('http://127.0.0.1:5173/register'); await p.fill('#u', name); await p.fill('#e', email); await p.fill('#p', 'password123'); await p.click('button.btn.gold'); await p.waitForURL('**/game');
  await p.waitForFunction(() => window.__loom?.running); await p.waitForTimeout(600);
  await eng(() => { const e = window.__loom; e.player.x = 1440; e.player.y = 768; }); await p.keyboard.down('KeyD'); await p.waitForTimeout(2500); await p.keyboard.up('KeyD');
  const px = await eng(() => window.__loom.player.x); ok(px < 1536, `sealed gate blocks an unfinished player (x=${Math.round(px)})`); await shot('01_sealed_gate.png');
  await p.keyboard.press('KeyE'); await p.waitForTimeout(300); ok(/Restore Firstlight/.test(await p.locator('body').innerText()), 'sealed gate explains the requirement'); await shot('01b_gate_text.png');
  // 2. complete Firstlight (existing save), reload
  await p.evaluate(async (S) => { for (let i = 1; i <= 8; i++) { const q = 'Q0' + i; await fetch(`/api/quests/${q}/accept`, { method: 'POST' }); await fetch(`/api/quests/${q}/submit`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ language: 'javascript', code: S[q] }) }); } }, SOL);
  await p.reload(); await p.waitForFunction(() => window.__loom?.running); await p.waitForTimeout(800);
  ok(await eng(() => window.__loom.flags.loom_fragment), 'existing Firstlight save loads (fragment I restored)'); await shot('02_loaded_save.png');
  // 3. walk through the opened gate
  await eng(() => { const e = window.__loom; e.player.x = 1440; e.player.y = 768; }); await p.keyboard.down('KeyD'); await p.waitForTimeout(3600); await p.keyboard.up('KeyD');
  const r = await eng(() => [window.__loom.player.x, window.__loom.region]); ok(r[0] > 1570 && r[1] === 'emberforge', `walked through the open gate into Emberforge (x=${Math.round(r[0])}, region=${r[1]})`);
  ok(/EMBERFORGE/.test(await p.locator('body').innerText()), 'region banner / HUD shows EMBERFORGE'); await shot('03_enter_emberforge.png');
  // 4. Bram dialogue
  const talk = async () => { await eng(() => { const e = window.__loom; const m = e.npcs.find((n) => n.id === 'bram'); e.player.x = m.x + 20; e.player.y = m.y + 6; e.scale = 3; }); await p.waitForTimeout(500); await p.keyboard.press('KeyE'); await p.waitForTimeout(350); };
  await talk(); const seen = []; for (let i = 0; i < 8; i++) { seen.push(await p.locator('.dialogue, .dlg').first().innerText().catch(() => '')); if (await p.locator('text=Accept quest').count()) break; await p.keyboard.press('KeyE'); await p.waitForTimeout(200); }
  const all = seen.join('|'); ok(/The forge has been silent for weeks/.test(all) && /Wait\.\.\. where did you find that fragment\?/.test(all) && /Then perhaps there is still hope/.test(all), 'Bram intro lines appear in order'); await shot('04_bram_dialogue.png');
  // 5-6. every quest: accept, visualizer, wrong then right answer, restoration, XP
  const WRONG = { Q09: 'function removeBrokenLink(a,i){return a}', Q10: 'function reverseChain(a){return a}', Q11: 'function balancedPressure(s){return true}', Q12: 'function roundRobin(b,q){return []}', Q13: 'function repairOrder(j){return []}', Q14: 'function kLargest(a,k){return a}', Q15: 'function queueViaStacks(o){return []}', Q16: 'function forgeAwakens(j){return 0}' };
  const FLAG = { Q09: 'chain', Q10: 'conveyor', Q11: 'furnace_small', Q12: 'workorders', Q13: 'repair_machine', Q14: 'main_furnace', Q15: 'forge_workbench', Q16: 'forge_restored' };
  const solve = async (code) => { await p.click('.cm-content'); await p.keyboard.press('Control+A'); await p.keyboard.press('Delete'); await p.keyboard.insertText(code); };
  let xpBefore = (await call('POST', '/auth/login', { email, password: 'password123' }), (await call('GET', '/progress')).progress.xp);
  for (let i = 9; i <= 16; i++) {
    const q = 'Q' + String(i).padStart(2, '0');
    if (i > 9) { await talk(); for (let k = 0; k < 8; k++) { if (await p.locator('text=Accept quest').count()) break; await p.keyboard.press('KeyE'); await p.waitForTimeout(150); } }
    await p.click('text=Accept quest'); await p.waitForSelector('.cm-editor', { timeout: 8000 });
    await p.click('.tabs .tab:has-text("isualizer")'); await p.waitForSelector('.dsviz', { timeout: 5000 }); await p.click('.vizctl >> button:text-is("Next ▶")'); await p.click('.vizctl >> button:text-is("Next ▶")'); const note = await p.locator('.vizexp').first().innerText(); ok(note.length > 5, `${q} visualizer steps + explanation ("${note.slice(0, 50).replace(/\n/g, ' ')}")`);
    if (i === 9 || i === 13 || i === 16) await shot(`06_${q}_visualizer.png`);
    await p.click('.vizctl >> button:text-is("Start")'); await p.waitForTimeout(500); await p.click('.vizctl >> button:text-is("Pause")'); await p.click('.vizctl >> button:text-is("Reset")');
    await solve(WRONG[q]); await p.click('text=Submit'); await p.waitForSelector('.tcase.fail', { timeout: 15000 }); ok(true, `${q} wrong answer fails visible tests`);
    await solve(SOL[q]); await p.click('text=Submit'); await p.waitForSelector('.reward', { timeout: 20000 }); await shot(`07_${q}_reward.png`);
    await p.click('text=Back to the world'); await p.waitForTimeout(1500);
    ok(await eng((f) => window.__loom.flags[f], FLAG[q]), `${q} restoration flag '${FLAG[q]}' visible in world state`);
    await eng((q) => { const e = window.__loom; const pts = { Q09: [1765, 905, 1.3], Q10: [1766, 940, 1.3], Q11: [1700, 760, 1.3], Q12: [1660, 730, 1.3], Q13: [1902, 960, 1.3], Q14: [1900, 760, 1.3], Q15: [1652, 880, 1.3], Q16: [1792, 700, 1.3] }[q]; e.player.x = pts[0]; e.player.y = pts[1] + 30; e.scale = 3; }, q); await p.waitForTimeout(1200); await shot(`08_${q}_restored.png`);
  }
  const prog = (await call('GET', '/progress')).progress; ok(prog.fragments === 2 && prog.xp > xpBefore, `server XP ${xpBefore}→${prog.xp}, fragments=${prog.fragments}`);
  await p.waitForTimeout(2500); ok((await eng(() => window.__loom.mgOpen)) >= 1, 'machinery gate opened'); await eng(() => { const e = window.__loom; e.player.x = 1925; e.player.y = 790; e.scale = 3; }); await p.waitForTimeout(800); await shot('09_machinery_gate_open.png');
  // 7. reload persistence + hud + next region
  await p.reload(); await p.waitForFunction(() => window.__loom?.running); await p.waitForTimeout(1000);
  const fl = await eng(() => window.__loom.flags); ok(['chain', 'conveyor', 'furnace_small', 'workorders', 'repair_machine', 'main_furnace', 'forge_workbench', 'forge_restored'].every((f) => fl[f]), 'all 8 Emberforge flags persist after reload');
  await eng(() => { const e = window.__loom; e.player.x = 1792; e.player.y = 760; e.scale = 3; }); await p.waitForTimeout(1500); await shot('10_after_reload.png'); ok(/100% restored/i.test(await p.locator('body').innerText()), 'HUD shows 100% restored');
  const rg = (await call('GET', '/quests/regions/me')).regions; ok(rg.find((x) => x.id === 'crossroads').unlocked === true, 'Crossroads route unlocked (teaser only)');
  for (const pg of ['world-map', 'quests', 'inventory', 'profile', 'leaderboard']) { await p.goto('http://127.0.0.1:5173/' + pg); await p.waitForTimeout(1000); await shot('11_' + pg + '.png'); }
  // 8. ambient: sim in real world
  await p.goto('http://127.0.0.1:5173/game'); await p.waitForFunction(() => window.__loom?.running); await p.waitForTimeout(800);
  const amb = await eng(async () => { const e = window.__loom; let bad = 0; for (let i = 0; i < 3000; i++) { e.ambient.update(0.1, { x: 5, y: 5 }, e.flags); for (const a of e.ambient.agents) if (e.hits(a.x, a.y, 5, 3)) bad++; } return { bad, states: e.ambient.agents.map((a) => a.state).join(',') }; });
  ok(amb.bad === 0, 'ambient NPCs never inside collision in the real world (5 min simulated)');
  ok(errs.length === 0, 'no console/page errors: ' + JSON.stringify(errs.slice(0, 4)));
  fs.writeFileSync(S + 'e2e.log', log.join('\n')); await b.close();
})().catch(async (e) => { console.log('SCRIPT FAIL', e.message.slice(0, 600)); try { await P.screenshot({ path: S + 'FAILURE.png' }); } catch {} process.exit(1); });
