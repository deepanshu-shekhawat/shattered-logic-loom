# Runs in a SEPARATE python process (spawned by executor.js). Reads {code, fn, tests} from stdin.
import sys, json, resource, signal
try:
    as_limit = 256 * 1024 * 1024
    as_soft, as_hard = resource.getrlimit(resource.RLIMIT_AS)
    if as_hard != resource.RLIM_INFINITY:
        as_limit = min(as_limit, as_hard)
    resource.setrlimit(resource.RLIMIT_AS, (as_limit, as_hard))
except (ValueError, OSError):
    pass
resource.setrlimit(resource.RLIMIT_CPU, (4, 4))
resource.setrlimit(resource.RLIMIT_NPROC, (0, 0)) if hasattr(resource, 'RLIMIT_NPROC') else None
resource.setrlimit(resource.RLIMIT_FSIZE, (0, 0))
payload = json.loads(sys.stdin.read())
out = {'compile': None, 'results': []}
import builtins, time
SAFE = {k: getattr(builtins, k) for k in ['abs','all','any','bool','dict','enumerate','filter','float','int','isinstance','len','list','map','max','min','range','reversed','round','set','sorted','str','sum','tuple','zip','print','ord','chr','divmod','pow','Exception','ValueError','IndexError','KeyError','TypeError','StopIteration','__build_class__','object','type','bytes','frozenset','iter','next','hash','repr','format','slice','bin','hex','id','callable','getattr','hasattr','setattr']}
SAFE['__import__'] = lambda name, *a, **k: __import__(name, *a, **k) if name in ('math','collections','heapq','bisect','itertools','functools','string') else (_ for _ in ()).throw(ImportError('import of ' + name + ' is not allowed'))
env = {'__builtins__': SAFE, '__name__': 'solution'}
def tmo(*_): raise TimeoutError('Time limit exceeded')
signal.signal(signal.SIGALRM, tmo)
try:
    exec(compile(payload['code'], 'solution.py', 'exec'), env)
    f = env.get(payload['fn'])
    if not callable(f): raise NameError('Function "%s" is not defined' % payload['fn'])
except BaseException as e:
    out['compile'] = '%s: %s' % (type(e).__name__, e)
    f = None
if f:
    for t in payload['tests']:
        t0 = time.time()
        try:
            signal.setitimer(signal.ITIMER_REAL, 1.5)
            v = f(*json.loads(json.dumps(t['args'])))
            signal.setitimer(signal.ITIMER_REAL, 0)
            out['results'].append({'ok': True, 'value': json.loads(json.dumps(v)), 'ms': int((time.time() - t0) * 1000)})
        except BaseException as e:
            signal.setitimer(signal.ITIMER_REAL, 0)
            out['results'].append({'ok': False, 'error': '%s: %s' % (type(e).__name__, e), 'ms': int((time.time() - t0) * 1000)})
sys.stdout.write('\n@@RESULT@@' + json.dumps(out))
