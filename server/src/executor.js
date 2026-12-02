import { spawn } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'sandbox');
export const LANGUAGES = ['javascript', 'python'];
const MAX_CODE = 20_000, WALL_MS = 6000, MAX_OUT = 256 * 1024;

// Isolation: separate OS process per execution, empty environment, throwaway cwd, wall-clock kill,
// heap/address-space caps, no code generation from strings (JS) / import allow-list + RLIMITs (Python).
// For hostile multi-tenant production use, run this module inside a container/gVisor (see README).
function spawnRunner(language, payload) {
  const [cmd, args] = language === 'python'
    ? ['python3', ['-I', path.join(dir, 'run-py.py')]]
    : [process.execPath, ['--max-old-space-size=64', '--disallow-code-generation-from-strings', path.join(dir, 'run-js.cjs')]];
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd: os.tmpdir(), env: {}, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', killed = false;
    const timer = setTimeout(() => { killed = true; child.kill('SIGKILL'); }, WALL_MS);
    child.stdout.on('data', (d) => { out += d; if (out.length > MAX_OUT) { killed = true; child.kill('SIGKILL'); } });
    child.stderr.on('data', () => {});
    child.on('close', (codeNum, sig) => {
      clearTimeout(timer);
      const i = out.lastIndexOf('@@RESULT@@');
      if (i >= 0) { try { return resolve({ ok: true, data: JSON.parse(out.slice(i + 10)) }); } catch { /* fallthrough */ } }
      resolve({ ok: false, timeout: killed && out.length <= MAX_OUT, crashed: !killed, signal: sig, code: codeNum });
    });
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify(payload));
  });
}

export async function execute({ language, code, fn, tests }) {
  if (!LANGUAGES.includes(language)) return { status: 'compile_error', message: `Unsupported language: ${language}`, results: [] };
  if (typeof code !== 'string' || !code.trim()) return { status: 'compile_error', message: 'Your code is empty.', results: [] };
  if (code.length > MAX_CODE) return { status: 'compile_error', message: 'Code is too long (20,000 character limit).', results: [] };
  const started = Date.now();
  const r = await spawnRunner(language, { code, fn, tests });
  if (!r.ok) return r.timeout
    ? { status: 'timeout', message: 'Time limit exceeded. Check for infinite loops or very slow algorithms.', results: [] }
    : { status: 'runtime_error', message: 'The sandbox stopped your program (memory limit or crash).', results: [] };
  if (r.data.compile) return { status: 'compile_error', message: r.data.compile, results: [] };
  const results = r.data.results.map((x, i) => {
    if (!x.ok) return { index: i, passed: false, error: x.error, ms: x.ms, timedOut: /Time limit|timeout/i.test(x.error) };
    return { index: i, passed: isDeepStrictEqual(x.value, tests[i].expected), actual: x.value, ms: x.ms };
  });
  const anyRuntime = results.some((x) => x.error);
  const allPass = results.length === tests.length && results.every((x) => x.passed);
  return { status: allPass ? 'passed' : results.some((x) => x.timedOut) ? 'timeout' : anyRuntime && results.every((x) => !x.passed) ? 'runtime_error' : 'failed', results, logs: r.data.logs || [], runtimeMs: Date.now() - started };
}
