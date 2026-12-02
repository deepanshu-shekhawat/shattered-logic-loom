// Stack trace for balanced brackets; pop on an empty stack is recorded as an explicit error step.
export function balancedTrace(s) {
  const steps = [], st = [], m = { ')': '(', ']': '[', '}': '{' }; let ok = true;
  const push = (op, note, i, extra = {}) => steps.push({ kind: 'stack', op, note, items: [...st], input: s.split(''), index: i, vars: `depth = ${st.length}`, ...extra });
  push('start', `Scan ${JSON.stringify(s)} left to right.`, -1);
  for (let i = 0; i < s.length && ok; i++) {
    const c = s[i];
    if ('([{'.includes(c)) { st.push(c); push('push', `'${c}' opens → push.`, i, { hl: 'push' }); }
    else if (m[c]) {
      if (!st.length) { ok = false; push('error', `'${c}' closes but the stack is empty → unbalanced.`, i, { hl: 'bad', emptyPop: true }); }
      else { const t = st.pop(); if (t !== m[c]) { ok = false; push('error', `'${c}' does not match popped '${t}' → unbalanced.`, i, { hl: 'bad' }); } else push('pop', `'${c}' matches '${t}' → pop.`, i, { hl: 'pop' }); }
    }
  }
  const result = ok && st.length === 0;
  push('done', ok ? (st.length ? `Input finished but ${st.length} opener(s) remain → false.` : 'Stack empty → balanced (true).') : 'Stopped early → false.', s.length, { done: true, result });
  return steps;
}
