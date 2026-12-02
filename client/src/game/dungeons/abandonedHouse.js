// The Abandoned House — layout data only (tile coordinates, 16px tiles). No DOM, no art: the builder in
// ../dungeonWorld.js turns this into a world using Pixel Crawler tiles/props. Reward amounts live on the SERVER
// (server/src/data/dungeons.js); `claim` ids below must match its registry.
// Progression flows north → south: Entrance → Broken Corridor → Storage → Combat Chamber → Locked Room → Boss → Exit.
export const ABANDONED_HOUSE = {
  id: 'abandoned_house', type: 'dungeon', name: 'The Abandoned House', difficulty: 'Easy', W: 72, H: 72, dark: 0.62,
  tagline: 'Something still guards these halls.',
  spawn: { tx: 11.5, ty: 7.5 },
  // every walkable rectangle [x1,y1,x2,y2] (inclusive). `room` names are for the HUD + encounter triggers.
  floors: [
    { room: 'entrance', r: [4, 4, 19, 13] },
    { room: 'corridor', r: [11, 14, 13, 23] }, { room: 'corridor', r: [11, 23, 33, 25] },
    { room: 'storage', r: [34, 19, 48, 31] },
    { room: 'corridor', r: [49, 24, 53, 26] },
    { room: 'combat', r: [54, 17, 68, 33] }, { room: 'combat', r: [69, 23, 70, 29] },
    { room: 'locked', r: [54, 37, 68, 46] }, { room: 'locked', r: [52, 40, 53, 44] },
    { room: 'boss', r: [46, 50, 68, 58] }, { room: 'boss', r: [44, 53, 45, 56] },
    { room: 'exit', r: [50, 62, 64, 67] },
    { room: 'hidden', r: [34, 35, 46, 41] },
    // doorway tiles (3 rows tall, 2 wide) — closed by doors below
    { room: null, r: [60, 34, 61, 36] }, { room: null, r: [60, 47, 61, 49] }, { room: null, r: [56, 59, 57, 61] },
    { room: null, r: [39, 32, 40, 34] },
  ],
  cuts: [[4, 4], [19, 4], [4, 13], [19, 13], [54, 17], [68, 17], [54, 33], [68, 33], [54, 37], [68, 37], [54, 46], [68, 46], [46, 50], [68, 50], [46, 58], [68, 58], [34, 19], [48, 19], [34, 31], [48, 31], [50, 62], [64, 62], [50, 67], [64, 67]],
  pillars: [[7, 8], [16, 8], [38, 22], [44, 22], [38, 28], [44, 28], [58, 21], [64, 21], [58, 29], [64, 29], [58, 41], [64, 43], [50, 53], [50, 56], [64, 53], [64, 56], [53, 63], [61, 63]],
  rooms: { entrance: 'Entrance Hall', corridor: 'Broken Corridor', storage: 'Storage Room', combat: 'Combat Chamber', locked: 'Locked Room', hidden: 'Hidden Room', boss: 'Boss Chamber', exit: 'Exit Room' },
  doors: [
    { id: 'door_cellar', r: [60, 34, 61, 36], style: 'wood', openWhen: { claims: ['key_cellar'] }, lockedText: 'The cellar door is locked. A key must be somewhere in the Combat Chamber…', openText: 'You unlock the cellar door with the Cellar Key.' },
    { id: 'door_boss', r: [60, 47, 61, 49], style: 'bars', openWhenAny: ['puzzle_boss_gate', 'chest_locked'], lockedText: 'A rune-lock seals the Guardian’s gate. Solve the rune terminal — or find the Guardian Crest.', openText: 'The rune-lock releases; the Guardian’s gate rises.' },
    { id: 'door_exit', r: [56, 59, 57, 61], style: 'bars', openWhen: { claims: ['boss_guardian'] }, lockedText: 'The gate to the exit room is sealed until the Guardian falls.', openText: 'The exit gate rises.' },
  ],
  secret: { id: 'crack', r: [39, 33, 40, 34], text: 'A cracked section of wall. Something hollow sounds behind it…' },
  // exits: door on a NORTH wall; tx = boundary between the two door tiles, ty = first floor row below the wall
  exits: [{ id: 'exit_front', tx: 12, ty: 4, label: 'Leave the house' }, { id: 'exit_back', tx: 63, ty: 62, label: 'Leave the house' }],
  // enemies: type from ENEMY_TYPES; patrol = tile waypoints; claim = server claim id (null = no reward). `encounter` wakes the whole room.
  enemies: [
    { id: 'sk_corridor_1', type: 'skeleton', tx: 17, ty: 24, patrol: [[14, 24], [22, 24]], claim: 'kill_sk_corridor_1' },
    { id: 'sk_corridor_2', type: 'skeleton', tx: 29, ty: 24, patrol: [[27, 24], [32, 24]], claim: 'kill_sk_corridor_2' },
    { id: 'sk_chamber_1', type: 'skeleton', tx: 58, ty: 25, patrol: [[56, 25], [66, 25]], claim: 'kill_sk_chamber_1', room: 'combat' },
    { id: 'zb_chamber_1', type: 'zombie', tx: 65, ty: 30, claim: 'kill_zb_chamber_1', room: 'combat' },
    { id: 'zb_chamber_2', type: 'zombie_elite', tx: 61, ty: 30, claim: 'kill_zb_chamber_2', room: 'combat', drops: 'key_cellar' },
    { id: 'boss_guardian', type: 'skeleton_guardian', tx: 57, ty: 54, claim: 'boss_guardian', room: 'boss' },
  ],
  encounters: { combat: { enter: [55, 18, 67, 32] }, boss: { enter: [47, 51, 67, 57] } },
  chests: [
    { id: 'chest_storage', claim: 'chest_storage', tx: 46, ty: 21, name: 'Dusty Chest' },
    { id: 'chest_locked', claim: 'chest_locked', tx: 66, ty: 40, name: 'Sealed Chest' },
  ],
  collectibles: [{ id: 'collect_locket', claim: 'collect_locket', tx: 40, ty: 38, name: "Ancestor's Locket" }],
  terminals: [{ id: 'term_gate', puzzle: 'p_boss_gate', claim: 'puzzle_boss_gate', tx: 61, ty: 41, name: 'Rune Terminal' }],
  signs: [
    { tx: 8, ty: 11, text: 'SAFE ROOM — nothing hostile enters here. Move: WASD / arrows · Run: Shift · Attack: Space or J · Interact: E.' },
    { tx: 15, ty: 11, text: 'Skeletons patrol the corridors; zombies shamble and hit hard. Strike, step back, strike again — enemies are open to attack while they recover.' },
  ],
  // decor: t = crate|crate2|barrel|pot|vase|broken|rubble|banner|brazier|chain|bones ; col = collider [w,h] px
  props: [
    ...[[6, 5], [17, 5], [37, 20], [47, 20], [56, 18], [66, 18], [56, 38], [66, 38], [48, 51], [66, 51], [52, 63], [62, 63], [36, 36], [45, 36]].map(([tx, ty]) => ({ t: 'brazier', tx, ty })),
    ...[[9, 4], [14, 4], [40, 19], [60, 17], [60, 37], [55, 50], [60, 50], [66, 50], [57, 62]].map(([tx, ty], i) => ({ t: 'banner', tx, ty, v: i % 3 })),
    { t: 'crate', tx: 36, ty: 24, col: [14, 8] }, { t: 'crate2', tx: 37, ty: 24, col: [14, 8] }, { t: 'barrel', tx: 36, ty: 29, col: [12, 8] }, { t: 'barrel', tx: 47, ty: 29, col: [12, 8] },
    { t: 'crate', tx: 47, ty: 25, col: [14, 8] }, { t: 'pot', tx: 41, ty: 30, col: [10, 6] }, { t: 'vase', tx: 42, ty: 30, col: [10, 6] }, { t: 'crate2', tx: 40, ty: 22, col: [14, 8] },
    { t: 'broken', tx: 16, ty: 15 }, { t: 'rubble', tx: 12, ty: 19, col: [14, 8] }, { t: 'rubble', tx: 24, ty: 25 }, { t: 'rubble', tx: 20, ty: 23 }, { t: 'broken', tx: 31, ty: 23 },
    { t: 'chain', tx: 12, ty: 17 }, { t: 'chain', tx: 22, ty: 23 }, { t: 'bones', tx: 25, ty: 24 }, { t: 'bones', tx: 13, ty: 20 },
    { t: 'barrel', tx: 5, ty: 12, col: [12, 8] }, { t: 'crate', tx: 6, ty: 12, col: [14, 8] }, { t: 'pot', tx: 18, ty: 12, col: [10, 6] },
    { t: 'broken', tx: 56, ty: 30 }, { t: 'bones', tx: 63, ty: 24 }, { t: 'bones', tx: 66, ty: 28 }, { t: 'rubble', tx: 55, ty: 20 }, { t: 'rubble', tx: 70, ty: 26 },
    { t: 'bones', tx: 60, ty: 54 }, { t: 'bones', tx: 53, ty: 56 }, { t: 'rubble', tx: 47, ty: 52 }, { t: 'chain', tx: 56, ty: 50 },
    { t: 'crate', tx: 66, ty: 45, col: [14, 8] }, { t: 'barrel', tx: 55, ty: 45, col: [12, 8] }, { t: 'vase', tx: 36, ty: 40, col: [10, 6] }, { t: 'pot', tx: 44, ty: 40, col: [10, 6] },
  ],
};
// Verification points used by tests: every one must be reachable in the right order.
export const AH_REACH = { entrance: [11, 7], corridor_far: [32, 24], storage_chest: [46, 22], combat: [61, 25], locked: [61, 42], boss: [57, 54], exit_room: [57, 65], hidden: [40, 38], terminal: [61, 42], chest_locked: [66, 41] };
