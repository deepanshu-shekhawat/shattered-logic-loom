// Pixel Crawler asset access. ONLY files from /assets/pixel-crawler/ are ever loaded.
import ATLAS from './atlas.json';
import META from './anim-meta.json';
export const BASE = '/assets/pixel-crawler/';
const cache = new Map();
export function loadImage(rel) {
  if (!cache.has(rel)) cache.set(rel, new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Missing asset: ' + rel)); i.src = BASE + encodeURI(rel); }));
  return cache.get(rel);
}
export const IMG = {}; // rel -> HTMLImageElement, filled by preload()

const CH = 'Entities/Characters/Body_A/Animations/';
const ANIM_FILES = {};
for (const [name, dir, pre] of [['idle', 'Idle_Base', 'Idle'], ['walk', 'Walk_Base', 'Walk'], ['run', 'Run_Base', 'Run'], ['collect', 'Collect_Base', 'Collect'], ['hit', 'Hit_Base', 'Hit'], ['death', 'Death_Base', 'Death'], ['slice', 'Slice_Base', 'Slice']]) {
  for (const d of ['Down', 'Up', 'Side']) ANIM_FILES[`${name}_${d.toLowerCase()}`] = `${CH}${dir}/${pre}_${d}`;
}
const NPC = {
  peasant: { idle: "Entities/Npc's/Citizen_F/Peasant_A/Idle/Idle", run: "Entities/Npc's/Citizen_F/Peasant_A/Walk/Walk" },
  knight: { idle: "Entities/Npc's/Knight/Idle/Idle", run: "Entities/Npc's/Knight/Run/Run" },
  wizard: { idle: "Entities/Npc's/Wizzard/Idle/Idle", run: "Entities/Npc's/Wizzard/Run/Run" },
  rogue: { idle: "Entities/Npc's/Rogue/Idle/Idle", run: "Entities/Npc's/Rogue/Run/Run" },
  orc: { idle: 'Entities/Mobs/Orc Crew/Orc - Warrior/Idle/Idle', run: 'Entities/Mobs/Orc Crew/Orc - Warrior/Run/Run', death: 'Entities/Mobs/Orc Crew/Orc - Warrior/Death/Death' },
  skeleton: { idle: 'Entities/Mobs/Skeleton Crew/Skeleton - Base/Idle/Idle', run: 'Entities/Mobs/Skeleton Crew/Skeleton - Base/Run/Run', death: 'Entities/Mobs/Skeleton Crew/Skeleton - Base/Death/Death' },
  shaman: { idle: 'Entities/Mobs/Orc Crew/Orc - Shaman/Idle/Idle', run: 'Entities/Mobs/Orc Crew/Orc - Shaman/Run/Run' },
};
export const NPC_ANIMS = NPC;
// extra Body_A categories used by ambient workers/farmers (all Pixel Crawler)
export const EXTRA_SHEETS = [];
for (const [dir, pre] of [['Crush_Base', 'Crush'], ['Watering_Base', 'Watering'], ['Carry_Walk', 'Carry_Walk'], ['Carry_Idle', 'Carry_Idle']]) for (const d of ['Down', 'Up', 'Side']) EXTRA_SHEETS.push(`${CH}${dir}/${pre}_${d}`);
const ST = 'Environment/Structures/Stations/';
const STATIC = {
  floors: 'Environment/Tilesets/Floors_Tiles', water: 'Environment/Tilesets/Water_tiles',
  wall: 'Environment/Structures/Buildings/Walls', roof: 'Environment/Structures/Buildings/Roofs', bprop: 'Environment/Structures/Buildings/Props',
  dtiles: 'Environment/Tilesets/Dungeon_Tiles', dungeon: 'Environment/Tilesets/Dungeon_Tiles', veg: 'Environment/Props/Static/Vegetation', rock: 'Environment/Props/Static/Rocks', farm: 'Environment/Props/Static/Farm', furn: 'Environment/Props/Static/Furniture',
  eso: 'Environment/Props/Static/Esoteric', dprop: 'Environment/Props/Static/Dungeon_Props',
  t1s3: 'Environment/Props/Static/Trees/Model_01/Size_03', t1s4: 'Environment/Props/Static/Trees/Model_01/Size_04', t1s5: 'Environment/Props/Static/Trees/Model_01/Size_05', t2s4: 'Environment/Props/Static/Trees/Model_02/Size_04', t2s5: 'Environment/Props/Static/Trees/Model_02/Size_05',
  res: 'Environment/Props/Static/Resources', tool: 'Environment/Props/Static/Tools', wbench: ST + 'Workbench/Workbench', anvil: ST + 'Anvil/Anvil', furnace: ST + 'Furnace/Furnace', bonfire: ST + 'Bonfire/Bonfire',
};
export const SHEETS = { // animated sheets that use .aseprite meta
  fire1: ST + 'Bonfire/Fire_01', fire2: ST + 'Bonfire/Fire_02', smoke: ST + 'Bonfire/Smoke', bonfireLit: ST + 'Bonfire/Bonfire_01',
  anvil1: ST + 'Anvil/Anvil_01', anvil2: ST + 'Anvil/Anvil_02', anvil3: ST + 'Anvil/Anvil_03', furnaceStone: ST + 'Furnace/Stone_02', furnaceBricks: ST + 'Furnace/Bricks_02', furnaceIron: ST + 'Furnace/Iron_02',
};
export async function preload() {
  const paths = [];
  for (const p of Object.values(STATIC)) paths.push(p + '.png');
  for (const p of Object.values(ANIM_FILES)) paths.push(p + '-Sheet.png');
  for (const a of Object.values(NPC)) for (const p of Object.values(a)) paths.push(p + '-Sheet.png');
  for (const p of EXTRA_SHEETS) paths.push(p + '-Sheet.png');
  for (const p of Object.values(SHEETS)) paths.push(p + '-Sheet.png');
  const imgs = await Promise.all(paths.map(loadImage));
  paths.forEach((p, i) => (IMG[p] = imgs[i]));
  return IMG;
}
import NAMED from './named.json';
export const nm = (name) => { const [k, x, y, w, h] = NAMED[name]; return { image: staticImg(k), x, y, w, h }; };
export const staticImg = (k) => IMG[STATIC[k] + '.png'];
export const meta = (base) => META[base];
export function sheet(base) {
  const m = META[base]; const image = IMG[base + '-Sheet.png'];
  if (!m || !image) throw new Error('No sheet/meta for ' + base);
  return { image, w: m.w, h: m.h, n: m.n, d: m.d, cols: Math.max(1, Math.floor(image.width / m.w)) };
}
export const playerSheets = () => Object.fromEntries(Object.entries(ANIM_FILES).map(([k, v]) => [k, sheet(v)]));
export function sprite(key, i) { const a = ATLAS[key]; const b = a.boxes[i]; if (!b) throw new Error(`atlas ${key}[${i}]`); return { image: staticImg(key), x: b[0], y: b[1], w: b[2], h: b[3] }; }
export const rect = (key, x, y, w, h) => ({ image: staticImg(key), x, y, w, h });
export function drawSpr(ctx, s, dx, dy, flip = false, alpha = 1) {
  if (alpha !== 1) ctx.globalAlpha = alpha;
  if (flip) { ctx.save(); ctx.translate(dx + s.w, dy); ctx.scale(-1, 1); ctx.drawImage(s.image, s.x, s.y, s.w, s.h, 0, 0, s.w, s.h); ctx.restore(); }
  else ctx.drawImage(s.image, s.x, s.y, s.w, s.h, dx, dy, s.w, s.h);
  if (alpha !== 1) ctx.globalAlpha = 1;
}
// Bottom-most opaque row & horizontal centre of the first frame, so every character stands on its feet.
export function feetOf(sh) {
  const c = document.createElement('canvas'); c.width = sh.w; c.height = sh.h; const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(sh.image, 0, 0, sh.w, sh.h, 0, 0, sh.w, sh.h);
  const d = x.getImageData(0, 0, sh.w, sh.h).data; let bottom = 0, l = sh.w, r = 0, top = sh.h;
  for (let y = 0; y < sh.h; y++) for (let xx = 0; xx < sh.w; xx++) if (d[(y * sh.w + xx) * 4 + 3] > 20) { bottom = Math.max(bottom, y); top = Math.min(top, y); l = Math.min(l, xx); r = Math.max(r, xx); }
  return { feetY: bottom + 1, cx: Math.round((l + r) / 2), top, left: l, right: r };
}
// Clothe the unclothed Body_A base: re-colour skin pixels in torso/leg bands (art stays Pixel Crawler's own pixels).
export function tintSheet(sh, { shirt = [52, 92, 168], pants = [92, 62, 40], torso = [31, 40], legs = [40, 47] } = {}) {
  const c = document.createElement('canvas'); c.width = sh.image.width; c.height = sh.image.height; const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(sh.image, 0, 0); const id = x.getImageData(0, 0, c.width, c.height); const p = id.data;
  for (let i = 0; i < p.length; i += 4) {
    if (p[i + 3] < 20) continue; const y = Math.floor(i / 4 / c.width) % sh.h; const r = p[i], g = p[i + 1], b = p[i + 2];
    const skin = r > g && g > b && r - b > 30 && r > 120; if (!skin) continue;
    const lum = (r * 0.3 + g * 0.59 + b * 0.11) / 190;
    let col = null; if (y >= torso[0] && y < torso[1]) col = shirt; else if (y >= legs[0] && y < legs[1]) col = pants;
    if (col) { p[i] = Math.min(255, col[0] * lum); p[i + 1] = Math.min(255, col[1] * lum); p[i + 2] = Math.min(255, col[2] * lum); }
  }
  x.putImageData(id, 0, 0); return { ...sh, image: c };
}
export function crop(sh, frame = 0, box) { // portrait: crop actual sprite pixels
  const c = document.createElement('canvas'); const { x, y, w, h } = box; c.width = w; c.height = h; const g = c.getContext('2d');
  const fx = (frame % sh.cols) * sh.w, fy = Math.floor(frame / sh.cols) * sh.h; g.drawImage(sh.image, fx + x, fy + y, w, h, 0, 0, w, h); return c;
}

// Body_A animation path helper for ambient NPCs (name: idle|walk|crush|watering|carry_walk|carry_idle, dir: down|up|side)
export const bodyPath = (name, dir) => CH + ({ idle: 'Idle_Base/Idle', walk: 'Walk_Base/Walk', crush: 'Crush_Base/Crush', watering: 'Watering_Base/Watering', carry_walk: 'Carry_Walk/Carry_Walk', carry_idle: 'Carry_Idle/Carry_Idle' })[name] + '_' + dir[0].toUpperCase() + dir.slice(1);

// Recolour a sheet by multiplying luminance with `mul` after desaturating (sat 0..1). Used for the zombie variant: the pack ships no
// zombie sprites, so zombies are the pack's own Orc Warrior pixels recoloured sickly green-grey.
export function tintMul(sh, mul = [150, 190, 140], sat = 0.5) {
  const c = document.createElement('canvas'); c.width = sh.image.width; c.height = sh.image.height; const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(sh.image, 0, 0); const id = x.getImageData(0, 0, c.width, c.height); const p = id.data;
  for (let i = 0; i < p.length; i += 4) { if (p[i + 3] < 8) continue; const l = p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11; for (let k = 0; k < 3; k++) { const v = l + (p[i + k] - l) * sat; p[i + k] = Math.min(255, (v * mul[k]) / 200); } }
  x.putImageData(id, 0, 0); return { ...sh, image: c };
}
