import React from 'react';
import VizShell from './VizShell.jsx';
import { useTrace } from './useTrace.js';
export default function StackViz({ qid, tests }) {
  const c = useTrace(qid, tests); if (!c.trace) return <p className="muted">No visualizer for this quest yet.</p>;
  const s = c.step;
  return (<VizShell c={c} tests={tests}>
    <div className="st-input">{s.input.map((ch, k) => <span key={k} className={'st-ch' + (k === s.index ? ' cur ' + (s.hl || '') : k < s.index ? ' seen' : '')}>{ch}</span>)}{!s.input.length && <span className="muted">(empty string)</span>}</div>
    <div className="st-stack"><div className="st-col">{[...s.items].reverse().map((x, k) => <div key={s.items.length - k} className={'st-item' + (k === 0 ? ' top' : '')}>{x}{k === 0 && <small>top</small>}</div>)}{!s.items.length && <div className={'st-empty' + (s.emptyPop ? ' bad' : '')}>empty</div>}</div></div>
  </VizShell>);
}
