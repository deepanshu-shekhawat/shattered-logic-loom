import { jest } from '@jest/globals';
import { QUESTS } from '../src/data/quests.js';
import { execute } from '../src/executor.js';
jest.setTimeout(60000);
// Reference solutions prove every seeded quest (visible + hidden tests) is solvable and its expected values are right.
const JS = {
  Q01: 'function totalWeight(c){return c.reduce((a,b)=>a+b,0)}', Q02: 'function heaviest(c){return Math.max(...c)}', Q03: 'function dedupe(a){return [...new Set(a)]}',
  Q04: 'function reverseText(s){return s.split("").reverse().join("")}', Q05: 'function isPalindrome(s){const t=s.toLowerCase().replace(/[^a-z0-9]/g,"");return t===t.split("").reverse().join("")}',
  Q06: 'function matchBeams(b,g){const m=new Map();for(let i=0;i<b.length;i++){if(m.has(g-b[i]))return [m.get(g-b[i]),i];m.set(b[i],i)}}',
  Q07: 'function rotate(a,k){if(!a.length)return [];k%=a.length;return [...a.slice(a.length-k),...a.slice(0,a.length-k)]}',
  Q08: 'function isAnagram(a,b){return a.split("").sort().join("")===b.split("").sort().join("")}',
  Q09: 'function removeBrokenLink(a,i){if(i<0||i>=a.length)return a.slice();return a.filter((_,j)=>j!==i)}',
  Q10: 'function reverseChain(a){let p=null,n=null;const o=[];for(let i=a.length-1;i>=0;i--)o.push(a[i]);return o}',
  Q11: 'function balancedPressure(s){const m={")":"(","]":"[","}":"{"},st=[];for(const c of s){if("([{".includes(c))st.push(c);else if(m[c]){if(st.pop()!==m[c])return false}}return st.length===0}',
  Q12: 'function roundRobin(b,q){const r=b.slice(),qu=b.map((_,i)=>i),o=[];while(qu.length){const i=qu.shift();r[i]-=q;if(r[i]<=0)o.push(i);else qu.push(i)}return o}',
  Q13: 'function repairOrder(j){return j.map((x,i)=>[x[0],i,x[1]]).sort((a,b)=>b[0]-a[0]||a[1]-b[1]).map(x=>x[2])}',
  Q14: 'function kLargest(a,k){return a.slice().sort((x,y)=>y-x).slice(0,Math.max(0,k))}',
  Q15: 'function queueViaStacks(ops){const i=[],o=[],res=[];const mv=()=>{if(!o.length)while(i.length)o.push(i.pop())};for(const op of ops){if(op[0]==="enqueue")i.push(op[1]);else{mv();if(op[0]==="dequeue")res.push(o.length?o.pop():-1);else res.push(o.length?o[o.length-1]:-1)}}return res}',
  Q16: 'function forgeAwakens(j){const a=j.map((x,i)=>[x[0],x[1],i]);let t=0,w=0;const d=[];while(d.length<a.length){const r=a.filter(x=>!d.includes(x)&&x[0]<=t);if(!r.length){t=Math.min(...a.filter(x=>!d.includes(x)).map(x=>x[0]));continue}r.sort((x,y)=>x[1]-y[1]||x[0]-y[0]||x[2]-y[2]);const c=r[0];w+=t-c[0];t+=c[1];d.push(c)}return w}',
};
const PY = {
  Q01: 'def totalWeight(c):\n    return sum(c)', Q02: 'def heaviest(c):\n    return max(c)', Q03: 'def dedupe(a):\n    s=set()\n    o=[]\n    for x in a:\n        if x not in s:\n            s.add(x); o.append(x)\n    return o',
  Q04: 'def reverseText(s):\n    return s[::-1]', Q05: 'def isPalindrome(s):\n    t=[c.lower() for c in s if c.isalnum()]\n    return t==t[::-1]',
  Q06: 'def matchBeams(b,g):\n    m={}\n    for i,x in enumerate(b):\n        if g-x in m:\n            return [m[g-x],i]\n        m[x]=i',
  Q07: 'def rotate(a,k):\n    if not a:\n        return []\n    k%=len(a)\n    return a[len(a)-k:]+a[:len(a)-k]', Q08: 'def isAnagram(a,b):\n    return sorted(a)==sorted(b)',
  Q09: 'def removeBrokenLink(a,i):\n    if i<0 or i>=len(a):\n        return list(a)\n    return a[:i]+a[i+1:]',
  Q10: 'def reverseChain(a):\n    return a[::-1]',
  Q11: 'def balancedPressure(s):\n    m={")":"(","]":"[","}":"{"}\n    st=[]\n    for c in s:\n        if c in "([{":\n            st.append(c)\n        elif c in m:\n            if not st or st.pop()!=m[c]:\n                return False\n    return not st',
  Q12: 'def roundRobin(b,q):\n    r=list(b)\n    qu=list(range(len(b)))\n    o=[]\n    while qu:\n        i=qu.pop(0)\n        r[i]-=q\n        if r[i]<=0:\n            o.append(i)\n        else:\n            qu.append(i)\n    return o',
  Q13: 'def repairOrder(j):\n    t=sorted([(-x[0],i,x[1]) for i,x in enumerate(j)])\n    return [x[2] for x in t]',
  Q14: 'def kLargest(a,k):\n    return sorted(a,reverse=True)[:max(0,k)]',
  Q15: 'def queueViaStacks(ops):\n    i=[]\n    o=[]\n    res=[]\n    for op in ops:\n        if op[0]=="enqueue":\n            i.append(op[1])\n        else:\n            if not o:\n                while i:\n                    o.append(i.pop())\n            if op[0]=="dequeue":\n                res.append(o.pop() if o else -1)\n            else:\n                res.append(o[-1] if o else -1)\n    return res',
  Q16: 'def forgeAwakens(j):\n    a=[(x[0],x[1],i) for i,x in enumerate(j)]\n    t=0\n    w=0\n    left=list(a)\n    while left:\n        r=[x for x in left if x[0]<=t]\n        if not r:\n            t=min(x[0] for x in left)\n            continue\n        c=min(r,key=lambda x:(x[1],x[0],x[2]))\n        w+=t-c[0]\n        t+=c[1]\n        left.remove(c)\n    return w',
};
test('exactly the seeded quests have stable IDs and complete content', () => {
  const ids = QUESTS.map((q) => q.qid); expect(new Set(ids).size).toBe(ids.length);
  for (const q of QUESTS) { expect(q.qid).toMatch(/^Q(0[1-9]|[1-4]\d|50)$/); for (const f of ['story', 'statement', 'inputFormat', 'outputFormat', 'functionName']) expect(q[f]).toBeTruthy(); expect(q.examples.length).toBeGreaterThan(0); expect(q.hidden.length).toBeGreaterThan(0); expect(q.hints.length).toBeGreaterThan(1); expect(q.starter.javascript && q.starter.python).toBeTruthy(); expect(q.restoration.flag).toBeTruthy(); }
});
for (const q of QUESTS) for (const [lang, table] of [['javascript', JS], ['python', PY]]) {
  test(`${q.qid} reference solution passes all tests in ${lang}`, async () => {
    const r = await execute({ language: lang, code: table[q.qid], fn: q.functionName, tests: [...q.tests, ...q.hidden] });
    expect(r.results.filter((x) => !x.passed)).toEqual([]); expect(r.status).toBe('passed');
  });
}
