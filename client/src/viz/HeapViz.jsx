import React from 'react';
import VizShell from './VizShell.jsx';
import { useTrace } from './useTrace.js';
// Lay out a complete binary tree in SVG.
export default function HeapViz({ qid, tests }) {
  const c = useTrace(qid, tests); if (!c.trace) return <p className="muted">No visualizer for this quest yet.</p>;
  const s = c.step, h = s.heap, depth = h.length ? Math.floor(Math.log2(h.length)) + 1 : 1, W = 320, H = 34 + depth * 46;
  const pos = (i) => { const d = Math.floor(Math.log2(i + 1)), idx = i + 1 - 2 ** d; return { x: ((idx + 0.5) / 2 ** d) * W, y: 24 + d * 46 }; };
  return (<VizShell c={c} tests={tests}>
    <svg className="hp-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Binary heap">
      {h.map((_, i) => i > 0 && (() => { const a = pos(i), b = pos((i - 1) >> 1); return <line key={'l' + i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="hp-edge" />; })())}
      {h.map((v, i) => { const p = pos(i); return (<g key={i} className={'hp-node' + (s.hl.includes(i) ? ' hl' : '')}><circle cx={p.x} cy={p.y} r="17" /><text x={p.x} y={p.y + 4} textAnchor="middle">{v}</text><text x={p.x + 17} y={p.y - 14} className="hp-i">{i}</text></g>); })}
      {!h.length && <text x={W / 2} y="30" textAnchor="middle" className="hp-i">empty heap</text>}
    </svg>
    <div className="hp-arr">array: {h.map((v, i) => <span key={i} className={'q-chip' + (s.hl.includes(i) ? ' cur' : '')}>{v}</span>)}</div>
    <div className="q-out">output: {s.output.map((v, k) => <span key={k} className="q-chip">{v}</span>)}</div>
  </VizShell>);
}
