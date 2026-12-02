// Server-side dungeon registry. The CLIENT owns layout/visuals (client/src/game/dungeons/*); the SERVER owns every
// reward amount, prerequisite and puzzle test, so a modified client cannot invent XP or items.
// To add a dungeon: add an entry here (claims + puzzles) and a layout file in the client registry. Nothing else changes.
const js = (sig, body) => `function ${sig} {\n${body}\n}`;
const py = (sig, body) => `def ${sig}:\n${body}`;

export const DUNGEONS = {
  abandoned_house: {
    id: 'abandoned_house', name: 'The Abandoned House', difficulty: 'Easy', implemented: true,
    // claim kinds: enemy (normal) | elite | chest | key | collectible | puzzle | boss
    claims: {
      kill_sk_corridor_1: { kind: 'enemy', xp: 8, minSeconds: 2 },
      kill_sk_corridor_2: { kind: 'enemy', xp: 8, minSeconds: 4 },
      chest_storage: { kind: 'chest', xp: 20, item: { id: 'rusty_lantern', name: 'Rusty Lantern' }, minSeconds: 5 },
      key_cellar: { kind: 'key', xp: 5, item: { id: 'cellar_key', name: 'Cellar Key' }, requires: ['kill_zb_chamber_2'], minSeconds: 12 },
      kill_sk_chamber_1: { kind: 'enemy', xp: 10, minSeconds: 10 },
      kill_zb_chamber_1: { kind: 'enemy', xp: 12, minSeconds: 10 },
      kill_zb_chamber_2: { kind: 'elite', xp: 30, item: { id: 'bone_charm', name: 'Bone Charm' }, minSeconds: 12 },
      collect_locket: { kind: 'collectible', xp: 15, item: { id: 'ancestors_locket', name: "Ancestor's Locket" }, minSeconds: 10 },
      chest_locked: { kind: 'chest', xp: 40, item: { id: 'guardian_crest', name: 'Guardian Crest' }, requires: ['key_cellar'], minSeconds: 15 },
      puzzle_boss_gate: { kind: 'puzzle', xp: 40, puzzle: 'p_boss_gate', minSeconds: 15 },
      boss_guardian: { kind: 'boss', xp: 150, item: { id: 'guardian_sigil', name: 'Guardian Sigil' }, requiresAny: ['chest_locked', 'puzzle_boss_gate'], minSeconds: 25, completes: true },
    },
    puzzles: {
      p_boss_gate: {
        id: 'p_boss_gate', title: 'The Sealed Gate', topic: 'Stacks', difficulty: 'Easy', functionName: 'sealRunes', visualizer: 'stack',
        inputFormat: 'An array of strings `ops`.', outputFormat: 'An array of strings (bottom → top).', constraints: ['0 ≤ ops.length ≤ 10^4', 'Runes are non-empty strings other than "POP"'],
        story: 'A rune-lock guards the guardian’s chamber. Runes are pushed onto the lock in order, and every "POP" removes the most recent rune. Report the runes that remain, from first pushed to last.',
        statement: 'Given an array `ops` of strings: any string other than "POP" is pushed onto a stack; "POP" removes the top (ignored if the stack is empty). Return the remaining stack from bottom to top.',
        examples: [{ input: '["a","b","POP","c"]', output: '["a","c"]' }],
        starter: {
          javascript: js('sealRunes(ops)', '  // push runes, pop on "POP"\n  return [];'),
          python: py('sealRunes(ops)', '    # push runes, pop on "POP"\n    return []'),
        },
        hints: ['A stack is last-in, first-out: the last rune pushed is the first removed.', 'Use an array: push() for runes, pop() for "POP". Guard against popping an empty stack.'],
        complexity: { time: 'O(n)', space: 'O(n)', explain: 'One pass; each rune is pushed and popped at most once.' },
        tests: [
          { args: [['a', 'b', 'POP', 'c']], expected: ['a', 'c'], label: 'basic' },
          { args: [[]], expected: [], label: 'empty' },
          { args: [['POP']], expected: [], label: 'pop on empty' },
        ],
        hidden: [
          { args: [['x', 'POP', 'POP', 'y', 'z']], expected: ['y', 'z'] },
          { args: [['q']], expected: ['q'] },
          { args: [['a', 'b', 'c', 'POP', 'POP', 'POP', 'POP']], expected: [] },
        ],
      },
    },
  },
};
export const getDungeon = (id) => DUNGEONS[id] || null;
export const publicDungeon = (d) => ({ id: d.id, name: d.name, difficulty: d.difficulty, implemented: d.implemented, claims: Object.keys(d.claims) });
