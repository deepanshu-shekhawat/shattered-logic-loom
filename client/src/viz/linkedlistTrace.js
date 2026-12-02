// Linked-list traces: real node objects with next pointers; every pointer move is recorded.
const snap = (head, ptr, hl = {}) => { const nodes = []; for (let n = head, i = 0; n; n = n.next, i++) nodes.push({ id: n.id, v: n.v, c: hl[n.id] || '' }); return { nodes, ptr }; };
const build = (a) => { let head = null; for (let i = a.length - 1; i >= 0; i--) head = { id: i, v: a[i], next: head }; return head; };
const toArr = (h) => { const o = []; for (; h; h = h.next) o.push(h.v); return o; };
export function removeTrace(values, k) {
  const steps = []; let head = build(values);
  const push = (op, note, ptr, hl, extra = {}) => steps.push({ kind: 'list', op, note, ...snap(head, ptr, hl), vars: `k = ${k}`, ...extra });
  push('start', `List ${JSON.stringify(values)}; remove index ${k}.`, {});
  if (!Number.isInteger(k) || k < 0 || k >= values.length) { push('noop', `Index ${k} is out of range → nothing to remove.`, {}); }
  else if (k === 0) { const old = head; push('head', 'Index 0 is the head: move head to head.next.', { head: old.id }, { [old.id]: 'bad' }); head = head.next; push('unlink', 'Old head is dropped; head now points at the next node.', {}, {}); }
  else {
    let prev = head, i = 0; push('walk', `prev = head (index 0).`, { prev: prev.id }, { [prev.id]: 'cur' });
    while (i < k - 1) { prev = prev.next; i++; push('walk', `Advance prev to index ${i}.`, { prev: prev.id }, { [prev.id]: 'cur' }); }
    const dead = prev.next; push('found', `prev is just before index ${k}; target holds ${dead.v}.`, { prev: prev.id, target: dead.id }, { [prev.id]: 'cur', [dead.id]: 'bad' });
    prev.next = dead.next; push('unlink', `prev.next = target.next — the link is bypassed.`, { prev: prev.id }, { [prev.id]: 'cur' });
  }
  const result = toArr(head); push('done', `Return ${JSON.stringify(result)}.`, {}, {}, { done: true, result });
  return steps;
}
export function reverseTrace(values) {
  const steps = []; let head = build(values); let prev = null, cur = head;
  const ids = (n) => (n ? n.id : null);
  // Reversal is shown on a flat array of nodes with arrows flipped as `rev` set.
  const flipped = new Set();
  const frame = (op, note, done, extra = {}) => steps.push({ kind: 'list', op, note, nodes: values.map((v, i) => ({ id: i, v, c: flipped.has(i) ? 'done' : cur && cur.id === i ? 'cur' : '' })), flipped: [...flipped], ptr: { prev: ids(prev), curr: ids(cur), next: cur ? ids(cur.next) : null }, vars: `prev=${prev ? prev.v : 'null'}  curr=${cur ? cur.v : 'null'}  next=${cur && cur.next ? cur.next.v : 'null'}`, done, ...extra });
  frame('start', 'prev = null, curr = head.', false);
  while (cur) { const nxt = cur.next; frame('save', `Save next = ${nxt ? nxt.v : 'null'} before changing links.`, false); cur.next = prev; flipped.add(cur.id); frame('flip', `curr.next = prev — the link at ${cur.v} now points backwards.`, false); prev = cur; cur = nxt; frame('advance', `prev = ${prev.v}, curr = ${cur ? cur.v : 'null'}.`, false); }
  const result = toArr(prev); steps.push({ kind: 'list', op: 'done', note: `Every link flipped. New head = ${prev ? prev.v : 'null'}. Return ${JSON.stringify(result)}.`, nodes: result.map((v, i) => ({ id: i, v, c: 'done' })), flipped: [], ptr: {}, vars: '', done: true, result });
  return steps;
}
