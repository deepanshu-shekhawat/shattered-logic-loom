import request from 'supertest';
import mongoose from 'mongoose';
import { jest } from '@jest/globals';
process.env.NODE_ENV = 'test';
const { createApp } = await import('../src/app.js');
const { connectDb } = await import('../src/db.js');
const { seed } = await import('../src/seed.js');
const { QUESTS, REGIONS } = await import('../src/data/quests.js');
const { PlayerProgress, WorldState, InventoryItem, RewardClaim, Quest } = await import('../src/models.js');
const uri = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/loom_test';
jest.setTimeout(120000);
let app;
// Reference solutions (JS) — same implementations the quest-level tests validate.
const SOL = {
  Q01: 'function totalWeight(c){return c.reduce((a,b)=>a+b,0)}', Q02: 'function heaviest(c){return Math.max(...c)}', Q03: 'function dedupe(a){return [...new Set(a)]}',
  Q04: 'function reverseText(s){return s.split("").reverse().join("")}', Q05: 'function isPalindrome(s){const t=s.toLowerCase().replace(/[^a-z0-9]/g,"");return t===t.split("").reverse().join("")}',
  Q06: 'function matchBeams(b,g){const m=new Map();for(let i=0;i<b.length;i++){if(m.has(g-b[i]))return [m.get(g-b[i]),i];m.set(b[i],i)}}',
  Q07: 'function rotate(a,k){if(!a.length)return [];k%=a.length;return [...a.slice(a.length-k),...a.slice(0,a.length-k)]}',
  Q08: 'function isAnagram(a,b){return a.split("").sort().join("")===b.split("").sort().join("")}',
  Q09: 'function removeBrokenLink(a,i){if(i<0||i>=a.length)return a.slice();return a.filter((_,j)=>j!==i)}',
  Q10: 'function reverseChain(a){return a.slice().reverse()}',
  Q11: 'function balancedPressure(s){const m={")":"(","]":"[","}":"{"},st=[];for(const c of s){if("([{".includes(c))st.push(c);else if(m[c]){if(st.pop()!==m[c])return false}}return st.length===0}',
  Q12: 'function roundRobin(b,q){const r=b.slice(),qu=b.map((_,i)=>i),o=[];while(qu.length){const i=qu.shift();r[i]-=q;if(r[i]<=0)o.push(i);else qu.push(i)}return o}',
  Q13: 'function repairOrder(j){return j.map((x,i)=>[x[0],i,x[1]]).sort((a,b)=>b[0]-a[0]||a[1]-b[1]).map(x=>x[2])}',
  Q14: 'function kLargest(a,k){return a.slice().sort((x,y)=>y-x).slice(0,Math.max(0,k))}',
  Q15: 'function queueViaStacks(ops){const i=[],o=[],res=[];const mv=()=>{if(!o.length)while(i.length)o.push(i.pop())};for(const op of ops){if(op[0]==="enqueue")i.push(op[1]);else{mv();if(op[0]==="dequeue")res.push(o.length?o.pop():-1);else res.push(o.length?o[o.length-1]:-1)}}return res}',
  Q16: 'function forgeAwakens(j){const a=j.map((x,i)=>[x[0],x[1],i]);let t=0,w=0;const d=[];while(d.length<a.length){const r=a.filter(x=>!d.includes(x)&&x[0]<=t);if(!r.length){t=Math.min(...a.filter(x=>!d.includes(x)).map(x=>x[0]));continue}r.sort((x,y)=>x[1]-y[1]||x[0]-y[0]||x[2]-y[2]);const c=r[0];w+=t-c[0];t+=c[1];d.push(c)}return w}',
};
beforeAll(async () => { await connectDb(uri); await mongoose.connection.dropDatabase(); await seed(); app = createApp(); });
afterAll(async () => { await mongoose.disconnect(); });
const solve = async (a, q) => { await a.post(`/api/quests/${q}/accept`); return a.post(`/api/quests/${q}/submit`).send({ language: 'javascript', code: SOL[q] }); };

test('Q09–Q16 are project-authored, schema-complete and ordered after Firstlight', () => {
  const em = QUESTS.filter((q) => q.region === 'emberforge');
  expect(em.map((q) => q.qid)).toEqual(['Q09', 'Q10', 'Q11', 'Q12', 'Q13', 'Q14', 'Q15', 'Q16']);
  for (const q of em) { expect(q.source).toBe('project-authored'); expect(q.giver).toMatch(/^Bram/); expect(q.complexity).toBeTruthy(); }
  expect(em[0].prerequisites).toEqual(['Q08']);
  expect(REGIONS.find((r) => r.id === 'emberforge').unlockRequires).toEqual(['Q08']);
});

test('locked-gate bypass: Emberforge quests cannot be accepted/run/submitted before Q08; admin edits persist', async () => {
  const a = request.agent(app); await a.post('/api/auth/register').send({ username: 'ember1', email: 'ember1@t.io', password: 'password123' });
  expect((await a.post('/api/quests/Q09/accept')).status).toBe(403);
  expect((await a.post('/api/quests/Q09/submit').send({ language: 'javascript', code: SOL.Q09 })).status).toBe(403);
  const rg = (await a.get('/api/quests/regions/me')).body.regions;
  expect(rg.find((x) => x.id === 'emberforge')).toMatchObject({ unlocked: false, percent: 0 });
  expect(rg.find((x) => x.id === 'crossroads').unlocked).toBe(false);
  const adm = request.agent(app); await adm.post('/api/auth/login').send({ email: 'admin@loom.test', password: 'ChangeMe123!' });
  expect((await adm.put('/api/quests/Q10').send({ xp: 130 })).body.quest.xp).toBe(130);
  await adm.put('/api/quests/Q10').send({ xp: (QUESTS.find((q) => q.qid === 'Q10')).xp });
});

test('full Firstlight→Emberforge playthrough: XP once, restoration flags, fragment II once, Crossroads unlock, persistence', async () => {
  const a = request.agent(app); await a.post('/api/auth/register').send({ username: 'ember2', email: 'ember2@t.io', password: 'password123' });
  for (const q of QUESTS) {
    const r = await solve(a, q.qid);
    expect(r.body).toMatchObject({ status: 'passed', awarded: true, xp: q.xp });
    // duplicate submit gives nothing
    const dup = await a.post(`/api/quests/${q.qid}/submit`).send({ language: 'javascript', code: SOL[q.qid] });
    expect(dup.body.awarded).toBe(false);
  }
  const total = QUESTS.reduce((s, q) => s + q.xp, 0);
  const prog = (await a.get('/api/progress')).body.progress;
  expect(prog.xp).toBe(total); expect(prog.fragments).toBe(2);
  expect(prog.achievements).toEqual(expect.arrayContaining(['first_quest', 'loom_fragment_1', 'loom_fragment_2', 'region_emberforge_restored', 'forge_first_link']));
  const world = (await a.get('/api/world')).body;
  for (const f of ['chain', 'conveyor', 'furnace_small', 'workorders', 'repair_machine', 'main_furnace', 'forge_workbench', 'forge_restored']) expect(world.flags[f]).toBe(true);
  expect(world.regions.emberforge).toBe('restored');
  const inv = (await a.get('/api/inventory')).body.items.map((i) => i.itemId);
  expect(inv).toEqual(expect.arrayContaining(['loom_fragment_1', 'loom_fragment_2', 'iron_chain_link']));
  const rg = (await a.get('/api/quests/regions/me')).body.regions;
  expect(rg.find((x) => x.id === 'emberforge')).toMatchObject({ unlocked: true, percent: 100, restored: true });
  expect(rg.find((x) => x.id === 'crossroads')).toMatchObject({ unlocked: true, implemented: false });
  // exactly one claim per quest, one inventory row per item
  const u = await mongoose.model('User').findOne({ username: 'ember2' });
  expect(await RewardClaim.countDocuments({ userId: u._id })).toBe(QUESTS.length);
  expect(await InventoryItem.countDocuments({ userId: u._id, itemId: 'loom_fragment_2' })).toBe(1);
});

test('concurrent final-quest submits award the second fragment once', async () => {
  const a = request.agent(app); await a.post('/api/auth/register').send({ username: 'ember3', email: 'ember3@t.io', password: 'password123' });
  for (const q of QUESTS.slice(0, 15)) await solve(a, q.qid);
  await a.post('/api/quests/Q16/accept');
  const rs = await Promise.all([1, 2, 3].map(() => a.post('/api/quests/Q16/submit').send({ language: 'javascript', code: SOL.Q16 })));
  expect(rs.filter((r) => r.body.awarded).length).toBe(1);
  expect((await a.get('/api/progress')).body.progress.fragments).toBe(2);
});

test('hidden tests of Emberforge quests are never exposed', async () => {
  const a = request.agent(app); await a.post('/api/auth/register').send({ username: 'ember4', email: 'ember4@t.io', password: 'password123' });
  const body = JSON.stringify((await a.get('/api/quests?pageSize=50')).body);
  expect(body).not.toMatch(/"hidden"\s*:\s*\[\s*\{/);
  expect(await Quest.countDocuments({ region: 'emberforge' })).toBe(8);
});
