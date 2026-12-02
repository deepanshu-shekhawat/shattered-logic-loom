import { useEffect, useMemo, useRef, useState } from 'react';
import { TRACERS } from './traces.js';
// Shared controller: Start/Pause/Reset/Prev/Next + speed, driven by a real execution trace.
export function useTrace(qid, tests) {
  const [ti, setTi] = useState(0), [i, setI] = useState(0), [play, setPlay] = useState(false), [speed, setSpeed] = useState(700), timer = useRef();
  const trace = useMemo(() => { try { return TRACERS[qid]?.(JSON.parse(JSON.stringify(tests[ti].args))) || null; } catch { return null; } }, [qid, tests, ti]);
  useEffect(() => { setI(0); setPlay(false); }, [qid, ti]);
  useEffect(() => { clearInterval(timer.current); if (play && trace) timer.current = setInterval(() => setI((x) => { if (x >= trace.length - 1) { setPlay(false); return x; } return x + 1; }), speed); return () => clearInterval(timer.current); }, [play, trace, speed]);
  const last = trace ? trace.length - 1 : 0;
  return { trace, step: trace ? trace[Math.min(i, last)] : null, i, last, play, speed, ti, setTi, setSpeed,
    toggle: () => { if (i >= last) setI(0); setPlay((p) => !p); }, prev: () => { setPlay(false); setI((x) => Math.max(0, x - 1)); }, next: () => { setPlay(false); setI((x) => Math.min(last, x + 1)); }, reset: () => { setI(0); setPlay(false); } };
}
