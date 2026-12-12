// 2 つの記録を手順ごとに比べる
// node compare.cjs a.json b.json [--html]
const fs = require('fs');
const [, , A, B] = process.argv;
const SHOW_HTML = process.argv.includes('--html');
const a = JSON.parse(fs.readFileSync(A, 'utf8'));
const b = JSON.parse(fs.readFileSync(B, 'utf8'));

function htmlDiff(x, y) {
  // タグ単位で分けて最初の違いの前後を出す
  const tx = x.split(/(?=<)/);
  const ty = y.split(/(?=<)/);
  const n = Math.max(tx.length, ty.length);
  const out = [];
  let i = 0;
  let j = 0;
  let count = 0;
  while (i < tx.length || j < ty.length) {
    if (tx[i] === ty[j]) {
      i++;
      j++;
      continue;
    }
    count++;
    if (out.length < 12) out.push(`  - ${(tx[i] ?? '').slice(0, 300)}\n  + ${(ty[j] ?? '').slice(0, 300)}`);
    // 片方だけに入った要素を探して揃える
    const ahead = ty.indexOf(tx[i], j);
    const ahead2 = tx.indexOf(ty[j], i);
    if (ahead !== -1 && (ahead2 === -1 || ahead - j <= ahead2 - i)) j = ahead;
    else if (ahead2 !== -1) i = ahead2;
    else {
      i++;
      j++;
    }
  }
  return { count, out, n };
}

let total = 0;
for (const key of Object.keys(a)) {
  const sa = a[key];
  const sb = b[key] ?? [];
  if (sa.length !== sb.length) console.log(`## ${key}: 手順の数が違う ${sa.length} / ${sb.length}`);
  for (let k = 0; k < Math.max(sa.length, sb.length); k++) {
    const x = sa[k] ?? {};
    const y = sb[k] ?? {};
    const diffs = [];
    for (const f of ['label', 'error', 'selection', 'active', 'selectedRows', 'state', 'aria', 'overlays', 'bottom', 'notices', 'focus', 'menu', 'log', 'console']) {
      const vx = JSON.stringify(x[f]);
      const vy = JSON.stringify(y[f]);
      if (vx !== vy) diffs.push(`  [${f}]\n    1.18.0: ${String(vx).slice(0, 1500)}\n    候補  : ${String(vy).slice(0, 1500)}`);
    }
    if (x.html !== y.html) {
      const d = htmlDiff(x.html ?? '', y.html ?? '');
      diffs.push(`  [html] ${d.count} か所\n${SHOW_HTML ? d.out.join('\n') : d.out.slice(0, 3).join('\n')}`);
    }
    if (diffs.length) {
      total++;
      console.log(`## ${key} #${k} ${x.label ?? y.label}\n${diffs.join('\n')}`);
    }
  }
}
console.log(`\n違いのある手順: ${total}`);
