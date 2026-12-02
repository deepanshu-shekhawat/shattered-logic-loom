// A NORMAL enterable house (no combat, no rewards) — proves the interior system serves both dungeons and ordinary buildings.
export const MIRAS_HOUSE = {
  id: 'miras_house', type: 'house', name: "Mira's House", difficulty: null, W: 24, H: 20, dark: 0.34, floorStyle: 'wood',
  tagline: 'Warm, tidy, and smelling faintly of bread.',
  spawn: { tx: 12, ty: 7.5 },
  floors: [{ room: 'house', r: [5, 5, 18, 14] }],
  cuts: [], pillars: [], rooms: { house: "Mira's House" }, doors: [], secret: null,
  exits: [{ id: 'exit_front', tx: 12, ty: 5, label: 'Step outside' }],
  enemies: [], encounters: {}, chests: [], collectibles: [], terminals: [],
  signs: [{ tx: 8, ty: 8, text: 'A note on the table: “Gone to the plaza — Mira. The bread is for whoever restores the bonfire.”' }, { tx: 16, ty: 8, text: 'Shelves of neatly labelled jars. Mira keeps everything sorted.' }],
  props: [{ t: 'brazier', tx: 6, ty: 6 }, { t: 'brazier', tx: 17, ty: 6 }, { t: 'barrel', tx: 6, ty: 13, col: [12, 8] }, { t: 'crate', tx: 7, ty: 13, col: [14, 8] }, { t: 'crate2', tx: 17, ty: 13, col: [14, 8] }, { t: 'pot', tx: 16, ty: 13, col: [10, 6] }, { t: 'vase', tx: 10, ty: 6 }, { t: 'pot', tx: 13, ty: 6 }, { t: 'banner', tx: 8, ty: 5, v: 2 }, { t: 'banner', tx: 15, ty: 5, v: 1 }],
};
export const MH_REACH = { door: [12, 6], note: [8, 9], shelf: [16, 9] };
