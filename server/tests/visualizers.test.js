import { QUESTS } from '../src/data/quests.js';
import { TRACERS } from '../../client/src/viz/traces.js';
// Visualizer traces come from really executing the algorithm; their final result must equal each quest's expected output.
const EM = QUESTS.filter((q) => ['Q09','Q10','Q11','Q12','Q13','Q14','Q15','Q16'].includes(q.qid));
const clone = (x) => JSON.parse(JSON.stringify(x));
for (const q of EM) {
  test(`${q.qid} trace matches expected output for every visible+hidden test, is deterministic and well-formed`, () => {
    for (const t of [...q.tests, ...q.hidden]) {
      const a = TRACERS[q.qid](clone(t.args)), b = TRACERS[q.qid](clone(t.args));
      expect(a.length).toBeGreaterThan(1); expect(a).toEqual(b);
      const last = a[a.length - 1]; expect(last.done).toBe(true); expect(last.result).toEqual(t.expected);
      expect(a.slice(0, -1).every((s) => !s.done)).toBe(true);
      for (const s of a) { expect(typeof s.note).toBe('string'); expect(s.op).toBeTruthy(); expect(s.kind).toBeTruthy(); }
    }
  });
}
test('stack: pop on empty is flagged as an explicit error step, never silent', () => {
  const t = TRACERS.Q11(['])']); expect(t.some((s) => s.emptyPop && s.op === 'error')).toBe(true); expect(t.at(-1).result).toBe(false);
});
test('stack depth never negative; queue-via-stacks dequeue on empty yields -1', () => {
  for (const s of TRACERS.Q11(['(()))('])) expect(s.items.length).toBeGreaterThanOrEqual(0);
  expect(TRACERS.Q15([[['dequeue']]]).at(-1).result).toEqual([-1]);
});
test('heap steps keep the heap property after each extract', () => {
  for (const s of TRACERS.Q13([[[3, 7], [9, 8], [3, 9], [9, 10]]])) if (s.op === 'extract' || s.op === 'insert') for (let i = 1; i < s.heap.length; i++) { const p = +s.heap[(i - 1) >> 1].split('·')[0], c = +s.heap[i].split('·')[0]; expect(p).toBeGreaterThanOrEqual(c); }
});
test('linked-list reverse flips every link and shows prev/curr/next', () => {
  const t = TRACERS.Q10([[1, 2, 3]]); expect(t.filter((s) => s.op === 'flip').length).toBe(3); expect(t[1].ptr).toHaveProperty('prev'); expect(t[1].ptr).toHaveProperty('next');
});
