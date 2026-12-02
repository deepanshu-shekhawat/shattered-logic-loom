// Runs in a SEPARATE node process (spawned by executor.js). Reads {code, fn, tests} from stdin.
const vm = require('vm');
let raw = ''; process.stdin.on('data', (d) => (raw += d)).on('end', () => {
  const { code, fn, tests } = JSON.parse(raw);
  const out = { compile: null, results: [] };
  const logs = [];
  const sandbox = { console: { log: (...a) => logs.length < 50 && logs.push(a.map(String).join(' ')) }, Math, JSON, Array, Object, String, Number, Map, Set, BigInt, Date: undefined };
  const ctx = vm.createContext(sandbox, { codeGeneration: { strings: false, wasm: false } });
  try { new vm.Script(code, { filename: 'solution.js' }).runInContext(ctx, { timeout: 1500 }); }
  catch (e) { out.compile = String(e && e.message || e); return finish(); }
  const f = vm.runInContext(`typeof ${fn} === 'function' ? ${fn} : null`, ctx);
  if (!f) { out.compile = `Function "${fn}" is not defined`; return finish(); }
  for (const t of tests) {
    const t0 = Date.now();
    try {
      const res = vm.runInContext('(function(f,a){return f.apply(null,a)})', ctx, { timeout: 1500 })(f, JSON.parse(JSON.stringify(t.args)));
      out.results.push({ ok: true, value: res === undefined ? null : JSON.parse(JSON.stringify(res)), ms: Date.now() - t0 });
    } catch (e) { out.results.push({ ok: false, error: String(e && e.message || e), ms: Date.now() - t0 }); }
  }
  out.logs = logs; finish();
  function finish() { process.stdout.write('\n@@RESULT@@' + JSON.stringify(out)); }
});
