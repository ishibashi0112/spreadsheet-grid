// 2 つの steps.json を並べて違いを出す。usage: node cmp.cjs out/A-v1 out/A-v2 [--full]
const fs = require('fs');
const path = require('path');
const [a, b] = process.argv.slice(2).map((d) => JSON.parse(fs.readFileSync(path.join(d, 'steps.json'), 'utf8')));
const full = process.argv.includes('--full');
const only = (process.argv.find((x) => x.startsWith('--only=')) || '').slice(7);
const js = (x) => JSON.stringify(x);

function lineDiff(xa, xb) {
  const out = [];
  const n = Math.max(xa.length, xb.length);
  for (let i = 0; i < n; i++) {
    if (xa[i] !== xb[i]) out.push(`    - ${xa[i] ?? '<none>'}\n    + ${xb[i] ?? '<none>'}`);
  }
  return out;
}

for (let i = 0; i < Math.max(a.length, b.length); i++) {
  const sa = a[i] || {};
  const sb = b[i] || {};
  const name = sa.step || sb.step;
  if (only && !name.includes(only)) continue;
  const diffs = [];
  for (const k of ['log', 'state', 'active', 'selection', 'undo', 'bars', 'focus', 'popups', 'console']) {
    if (js(sa[k]) !== js(sb[k])) {
      if (k === 'log' || k === 'console' || k === 'popups' || k === 'bars') {
        const la = (sa[k] || []).map(js);
        const lb = (sb[k] || []).map(js);
        diffs.push(`  [${k}]\n` + (full ? `    v1: ${la.join('\n        ')}\n    v2: ${lb.join('\n        ')}` : lineDiff(la, lb).join('\n')));
      } else diffs.push(`  [${k}]\n    v1: ${js(sa[k])}\n    v2: ${js(sb[k])}`);
    }
  }
  const ta = sa.table || [];
  const tb = sb.table || [];
  if (js(ta) !== js(tb)) diffs.push('  [table]\n' + lineDiff(ta, tb).join('\n'));
  console.log(`== ${name}${diffs.length ? '' : '  (same)'}`);
  if (diffs.length) console.log(diffs.join('\n'));
}
