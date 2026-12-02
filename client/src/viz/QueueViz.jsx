import React from 'react';
import VizShell from './VizShell.jsx';
import { useTrace } from './useTrace.js';
const Stack = ({ title, items }) => (<div className="q-stack"><b>{title}</b><div className="st-col">{[...items].reverse().map((x, k) => <div key={items.length - k} className={'st-item' + (k === 0 ? ' top' : '')}>{x}</div>)}{!items.length && <div className="st-empty">empty</div>}</div></div>);
export default function QueueViz({ qid, tests }) {
  const c = useTrace(qid, tests); if (!c.trace) return <p className="muted">No visualizer for this quest yet.</p>;
  const s = c.step;
  return (<VizShell c={c} tests={tests}>
    {s.kind === 'queue' ? (<><div className="q-lane"><span className="q-end">front ▶</span>{s.items.map((x) => <div key={x.label} className={'q-item' + (x.label === `P${s.current}` ? ' cur' : '')}>{x.label}<small>needs {x.v}</small></div>)}{!s.items.length && <span className="muted">queue empty</span>}<span className="q-end">◀ back</span></div>
      <div className="q-out">finished: {s.output.map((i) => <span key={i} className="q-chip">P{i}</span>)}</div></>)
      : (<><div className="q-two"><Stack title="IN (enqueue here)" items={s.inStack} /><span className="q-arrow">⇄</span><Stack title="OUT (dequeue here)" items={s.outStack} /></div>
        <div className="q-out">results: {s.output.map((v, k) => <span key={k} className="q-chip">{v}</span>)}</div></>)}
  </VizShell>);
}
