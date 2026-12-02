// Queue traces: round robin scheduling (Q12) and a queue built from two stacks (Q15).
export function roundRobinTrace(burst, q) {
  const steps = [], rem = burst.slice(), qu = burst.map((_, i) => i), order = [];
  const push = (op, note, cur, extra = {}) => steps.push({ kind: 'queue', op, note, items: qu.map((i) => ({ label: `P${i}`, v: rem[i] })), current: cur, output: [...order], vars: `quantum = ${q}  finished = ${JSON.stringify(order)}`, ...extra });
  push('start', `Queue holds every job in index order. Quantum = ${q}.`, null);
  let guard = 0;
  while (qu.length && guard++ < 100000) {
    const i = qu.shift(); push('dequeue', `Dequeue P${i} (needs ${rem[i]}).`, i);
    rem[i] -= q;
    if (rem[i] <= 0) { order.push(i); push('finish', `P${i} ran its slice and is finished.`, i); }
    else { qu.push(i); push('enqueue', `P${i} still needs ${rem[i]} → back of the queue.`, i); }
  }
  push('done', `Finish order: ${JSON.stringify(order)}.`, null, { done: true, result: order });
  return steps;
}
export function queueViaStacksTrace(ops) {
  const steps = [], inn = [], out = [], res = [];
  const push = (op, note, extra = {}) => steps.push({ kind: 'queue2', op, note, inStack: [...inn], outStack: [...out], output: [...res], vars: `results = ${JSON.stringify(res)}`, ...extra });
  push('start', 'Two empty stacks: IN receives enqueues, OUT serves dequeues/front.');
  const move = () => { if (!out.length && inn.length) { while (inn.length) out.push(inn.pop()); push('transfer', 'OUT was empty → pop everything from IN onto OUT (order reverses).'); } };
  for (const o of ops) {
    if (o[0] === 'enqueue') { inn.push(o[1]); push('enqueue', `enqueue(${o[1]}) → push onto IN.`); }
    else { move(); if (o[0] === 'dequeue') { const v = out.length ? out.pop() : -1; res.push(v); push('dequeue', out.length || v !== -1 ? `dequeue → pop OUT, gives ${v}.` : 'dequeue on empty queue → -1.'); } else { const v = out.length ? out[out.length - 1] : -1; res.push(v); push('front', `front → peek OUT, gives ${v}.`); } }
  }
  push('done', `Return ${JSON.stringify(res)}.`, { done: true, result: res });
  return steps;
}
