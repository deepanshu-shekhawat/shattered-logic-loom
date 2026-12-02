import React from 'react';
import VizShell from './VizShell.jsx';
import { useTrace } from './useTrace.js';
export default function LinkedListViz({ qid, tests }) {
  const c = useTrace(qid, tests); if (!c.trace) return <p className="muted">No visualizer for this quest yet.</p>;
  const s = c.step, flipped = new Set(s.flipped || []);
  const tags = (id) => Object.entries(s.ptr || {}).filter(([, v]) => v === id).map(([k]) => k);
  return (<VizShell c={c} tests={tests}><div className="ll">
    {s.nodes.map((n, k) => (<React.Fragment key={n.id}>
      <div className={'ll-node ' + n.c}><div className="ll-tags">{tags(n.id).map((t) => <span key={t}>{t}</span>)}</div><div className="ll-box">{n.v}</div></div>
      {k < s.nodes.length - 1 && <div className={'ll-arrow' + (flipped.has(n.id) ? ' rev' : '')}>{flipped.has(n.id) ? '◀' : '▶'}</div>}
    </React.Fragment>))}
    {!s.nodes.length && <span className="muted">null (empty list)</span>}<div className="ll-null">null</div></div></VizShell>);
}
