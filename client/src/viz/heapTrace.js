// Binary heap with every sift swap recorded. cmp(a,b)<0 means a has higher priority (sits nearer the root).
function makeHeap(cmp, log) {
  const h = [];
  const swap = (i, j, why) => { [h[i], h[j]] = [h[j], h[i]]; log(why, [i, j]); };
  return {
    h,
    push(x) { h.push(x); let i = h.length - 1; log(`insert ${lab(x)} at the end`, [i]); while (i > 0) { const p = (i - 1) >> 1; if (cmp(h[i], h[p]) < 0) { swap(i, p, `sift up: ${lab(h[i])} beats parent ${lab(h[p])} → swap`); i = p; } else { log(`${lab(h[i])} does not beat parent ${lab(h[p])} → stop`, [i, p]); break; } } },
    pop() { const top = h[0], last = h.pop(); if (h.length) { h[0] = last; log(`move last (${lab(last)}) to the root`, [0]); let i = 0; for (;;) { let b = i; const l = 2 * i + 1, r = l + 1; if (l < h.length && cmp(h[l], h[b]) < 0) b = l; if (r < h.length && cmp(h[r], h[b]) < 0) b = r; if (b === i) { log(`${lab(h[i])} is in place → stop`, [i]); break; } swap(i, b, `sift down: swap ${lab(h[i])} with child ${lab(h[b])}`); i = b; } } return top; },
  };
}
const lab = (x) => (Array.isArray(x) ? String(x[0]) : String(x));
const frame = (heap, hl, op, note, out, vars, extra = {}) => ({ kind: 'heap', op, note, heap: heap.map((x) => (Array.isArray(x) ? x.join('·') : String(x))), hl: hl || [], output: [...out], vars, ...extra });
// Q13: jobs [priority, id]; highest priority first; ties by arrival (input order)
export function repairTrace(jobs) {
  const steps = [], out = []; let seq = 0;
  const cmp = (a, b) => b[0] - a[0] || a[2] - b[2];
  let H; const log = (n, hl) => steps.push(frame(H.h.map((x) => [x[0], x[1]]), hl, 'sift', n, out, `served = ${JSON.stringify(out)}`));
  H = makeHeap(cmp, log);
  steps.push(frame([], [], 'start', 'Max-priority heap (priority·id). Ties are served in arrival order.', out, ''));
  for (const [p, id] of jobs) { steps.push(frame(H.h.map((x) => [x[0], x[1]]), [], 'insert', `Add job id ${id} with priority ${p}.`, out, `served = ${JSON.stringify(out)}`)); H.push([p, id, seq++]); }
  while (H.h.length) { const t = H.pop(); out.push(t[1]); steps.push(frame(H.h.map((x) => [x[0], x[1]]), [], 'extract', `Extract highest priority: id ${t[1]} (priority ${t[0]}).`, out, `served = ${JSON.stringify(out)}`)); }
  steps.push(frame([], [], 'done', `Service order: ${JSON.stringify(out)}.`, out, '', { done: true, result: out }));
  return steps;
}
// Q14: k largest using a min-heap of size k
export function kLargestTrace(a, k) {
  const steps = [], out = [], kk = Math.max(0, k); let H; const log = (n, hl) => steps.push(frame(H.h, hl, 'sift', n, out, `k = ${kk}`));
  H = makeHeap((x, y) => x - y, log);
  steps.push(frame([], [], 'start', `Keep a min-heap of at most ${kk} values; its root is the smallest of the best ${kk}.`, out, `k = ${kk}`));
  if (kk > 0) for (const x of a) {
    if (H.h.length < kk) { steps.push(frame(H.h, [], 'insert', `Heap not full → push ${x}.`, out, `k = ${kk}`)); H.push(x); }
    else if (x > H.h[0]) { steps.push(frame(H.h, [0], 'replace', `${x} > root ${H.h[0]} → pop root, push ${x}.`, out, `k = ${kk}`)); H.pop(); H.push(x); }
    else steps.push(frame(H.h, [0], 'skip', `${x} ≤ root ${H.h[0]} → ignore.`, out, `k = ${kk}`));
  }
  const res = H.h.slice().sort((x, y) => y - x); out.push(...res);
  steps.push(frame(H.h, [], 'done', `Heap holds the ${res.length} largest. Sorted descending: ${JSON.stringify(res)}.`, out, `k = ${kk}`, { done: true, result: res }));
  return steps;
}
// Q16: non-preemptive shortest-job-first; jobs [arrival, burst]; result total waiting time
export function sjfTrace(jobs) {
  const steps = [], a = jobs.map((x, i) => [x[0], x[1], i]).sort((x, y) => x[0] - y[0] || x[2] - y[2]); let t = 0, w = 0, i = 0, H; const out = [];
  const cmp = (x, y) => x[1] - y[1] || x[0] - y[0] || x[2] - y[2];
  const view = () => H.h.map((x) => [`J${x[2]}`, x[1]]);
  const log = (n, hl) => steps.push(frame(view(), hl, 'sift', n, out, `time = ${t}  wait = ${w}`));
  H = makeHeap(cmp, log);
  steps.push(frame([], [], 'start', 'Min-heap keyed by burst time (J·burst). Jobs enter when they arrive.', out, `time = 0  wait = 0`));
  while (i < a.length || H.h.length) {
    if (!H.h.length && a[i][0] > t) { t = a[i][0]; steps.push(frame([], [], 'idle', `Forge idle until time ${t}.`, out, `time = ${t}  wait = ${w}`)); }
    while (i < a.length && a[i][0] <= t) { steps.push(frame(view(), [], 'arrive', `J${a[i][2]} arrives (burst ${a[i][1]}).`, out, `time = ${t}  wait = ${w}`)); H.push(a[i]); i++; }
    const c = H.pop(); w += t - c[0]; out.push(`J${c[2]}`); steps.push(frame(view(), [], 'run', `Run shortest J${c[2]}: waited ${t - c[0]}, runs ${c[1]}.`, out, `time = ${t + c[1]}  wait = ${w}`)); t += c[1];
  }
  steps.push(frame([], [], 'done', `Total waiting time = ${w}.`, out, `time = ${t}  wait = ${w}`, { done: true, result: w }));
  return steps;
}
