import React, { useEffect, useRef, useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { api } from '../api.js';
import Visualizer from './Visualizer.jsx';
const draftKey = (q, l) => `loom:draft:${q}:${l}`;
const ld = (k) => { try { return localStorage.getItem(k); } catch { return null; } }; const sv = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };
// `source` lets the same console serve dungeon puzzles: { get: '/dungeons/x/puzzles/y', post: (kind) => path, key: 'puzzle' }. Default = quests.
export default function Challenge({ qid, onClose, onSolved, source }) {
  const SRC = source || { get: '/quests/' + qid, post: (k) => `/quests/${qid}/${k}`, key: 'quest', hist: true };
  const [q, setQ] = useState(null); const [lang, setLang] = useState('javascript'); const [code, setCode] = useState(''); const [res, setRes] = useState(null); const [busy, setBusy] = useState(null); const [hints, setHints] = useState(0); const [err, setErr] = useState(null); const [tab, setTab] = useState('tests'); const [hist, setHist] = useState([]);
  useEffect(() => { api.get(SRC.get).then((r) => { setQ(r[SRC.key]); }).catch((e) => setErr(e.message)); }, [qid]);
  useEffect(() => { if (q) setCode(ld(draftKey(qid, lang)) ?? q.starter?.[lang] ?? ''); }, [q, lang, qid]);
  useEffect(() => { if (q) sv(draftKey(qid, lang), code); }, [code]);
  const loadHist = () => !SRC.hist ? null : api.get(`/quests/${qid}/attempts`).then((r) => setHist(r.items)).catch(() => {});
  useEffect(() => { loadHist(); }, [qid]);
  const run = async (kind) => { setBusy(kind); setErr(null); setTab('tests'); try { const r = await api.post(SRC.post(kind), { language: lang, code }); setRes({ ...r, kind }); if (r.awarded) onSolved(r); loadHist(); } catch (e) { setErr(e.status === 429 ? '⏳ ' + e.message : e.message); } setBusy(null); };
  if (err && !q) return <div className="overlay"><div className="pane" style={{ margin: 20 }}>{err}<br /><button className="btn" onClick={onClose}>Close</button></div></div>;
  if (!q) return <div className="overlay"><div className="center-screen">Unrolling the scroll…</div></div>;
  const stat = res && ({ passed: 'All tests passed', failed: 'Some tests failed', compile_error: 'Compile error', runtime_error: 'Runtime error', timeout: 'Time limit exceeded' })[res.status];
  return (<div className="overlay" role="dialog" aria-label={q.title}>
    <div className="edbar" style={{ background: '#2b1d12' }}><b style={{ color: '#f4d58d' }}>{q.qid} · {q.title}</b><span className={'badge b-' + q.difficulty}>{q.difficulty}</span><span className="chip">+{q.xp} XP</span><button className="btn small" style={{ marginLeft: 'auto' }} onClick={onClose}>Close (Esc)</button></div>
    <div className="chal">
      <div className="pane"><h3>Story</h3><p><i>{q.story}</i></p><h3>Problem</h3><p dangerouslySetInnerHTML={{ __html: q.statement.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/`([^`]+)`/g, '<code>$1</code>') }} />
        <h3>Input / Output</h3><p><b>In:</b> {q.inputFormat}</p><p><b>Out:</b> {q.outputFormat}</p><h3>Examples</h3>{q.examples.map((e, i) => <pre key={i}>input:  {e.input}{'\n'}output: {e.output}</pre>)}
        <h3>Constraints</h3><ul style={{ margin: 0, paddingLeft: 18 }}>{q.constraints.map((c, i) => <li key={i}>{c}</li>)}</ul>
        <h3>Hints</h3>{q.hints.slice(0, hints).map((h, i) => <p key={i}>💡 {h}</p>)}{hints < q.hints.length && <button className="btn small" onClick={() => setHints(hints + 1)}>Reveal hint {hints + 1}/{q.hints.length}</button>}</div>
      <div className="editor"><div className="edbar"><select value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Language"><option value="javascript">JavaScript</option><option value="python">Python 3</option></select>
        <button className="btn small" onClick={() => { if (confirm('Reset to starter code?')) setCode(q.starter?.[lang] ?? ''); }}>Reset</button><button className="btn small" disabled={!!busy} onClick={() => run('run')}>{busy === 'run' ? 'Running…' : '▶ Run'}</button><button className="btn small gold" disabled={!!busy} onClick={() => run('submit')}>{busy === 'submit' ? 'Judging…' : 'Submit'}</button></div>
        <div className="cm-host"><CodeMirror value={code} onChange={setCode} theme="dark" height="100%" extensions={[lang === 'python' ? python() : javascript()]} basicSetup={{ lineNumbers: true, foldGutter: false }} /></div></div>
      <div className="pane"><div className="tabs" style={{ margin: 0 }}>{['tests', 'visualizer', 'complexity', 'history'].map((t) => <button key={t} className={'tab' + (tab === t ? ' on' : '')} onClick={() => setTab(t)}>{t}</button>)}</div>
        {err && <div className="err">{err}</div>}
        {tab === 'tests' && <>{res ? <><h3 style={{ color: res.status === 'passed' ? '#2d7a2a' : '#8a2418' }}>{stat}</h3>{res.message && <div className="consolebox">{res.message}</div>}
          {res.results?.map((r, i) => <div key={i} className={'tcase ' + (r.passed ? 'pass' : 'fail')}><b>Test {i + 1}</b> {r.passed ? '✓' : '✗'} <span className="muted">{r.ms}ms</span><br />in: <code>{JSON.stringify(q.tests[i]?.args)}</code>{!r.passed && <><br />expected: <code>{JSON.stringify(q.tests[i]?.expected)}</code><br />got: <code>{r.error ? r.error : JSON.stringify(r.actual)}</code></>}</div>)}
          {res.kind === 'submit' && <div className="tcase"><b>Hidden tests:</b> {res.hiddenPassed}/{res.hiddenTotal} passed <span className="muted">(inputs are never shown)</span></div>}
          {res.logs?.length > 0 && <div className="consolebox">{res.logs.join('\n')}</div>}</> : <p className="muted">Run to try the visible examples. Submit judges hidden tests too — XP is awarded by the server only.</p>}
          <h3>Visible tests</h3>{q.tests.map((t, i) => <div key={i} className="tcase"><code>{JSON.stringify(t.args)}</code> → <code>{JSON.stringify(t.expected)}</code></div>)}</>}
        {tab === 'visualizer' && <Visualizer qid={q.qid} kind={q.visualizer} tests={q.tests} />}
        {tab === 'complexity' && <><h3>Expected complexity</h3><p>Time <code>{q.complexity?.time}</code> · Space <code>{q.complexity?.space}</code></p><p>{q.complexity?.explain}</p></>}
        {tab === 'history' && <><h3>Submission history</h3>{hist.map((h) => <div key={h._id} className="tcase"><b>{h.kind}</b> · {h.language} · {h.status} · {h.passed}/{h.total} <span className="muted">{new Date(h.createdAt).toLocaleTimeString()}</span></div>)}{!hist.length && <p className="muted">No attempts yet.</p>}</>}
      </div></div></div>);
}
