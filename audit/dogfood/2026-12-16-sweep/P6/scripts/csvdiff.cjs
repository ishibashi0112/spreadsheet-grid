// steps.json の console の [csv] / [download] / [exportData] を比べる
const [da, db, idx] = process.argv.slice(2);
const a = require(require('path').resolve(da, 'steps.json'));
const b = require(require('path').resolve(db, 'steps.json'));
const pick = (s) => {
  const o = {};
  for (const l of s.console) {
    const m = l.match(/^\[(csv|download|exportData|clipboard)\] (?:(\S+\.csv) )?(.*)$/s);
    if (m) o[m[1]] = { file: m[2], body: JSON.parse(m[3]) };
  }
  return o;
};
const steps = idx ? [Number(idx)] : a.map((_, i) => i);
for (const i of steps) {
  const pa = pick(a[i]), pb = pick(b[i]);
  for (const k of new Set([...Object.keys(pa), ...Object.keys(pb)])) {
    const xa = pa[k]?.body, xb = pb[k]?.body;
    if (JSON.stringify(xa) === JSON.stringify(xb)) { console.log(`${a[i].step} ${k}: same`); continue; }
    console.log(`${a[i].step} ${k}: DIFF file ${pa[k]?.file} / ${pb[k]?.file}`);
    if (typeof xa === 'string' && typeof xb === 'string') {
      const la = xa.split(/\r\n/), lb = xb.split(/\r\n/);
      for (let j = 0; j < Math.max(la.length, lb.length); j++) if (la[j] !== lb[j]) console.log('  -', JSON.stringify(la[j]), '\n  +', JSON.stringify(lb[j]));
    } else console.log('  -', JSON.stringify(xa), '\n  +', JSON.stringify(xb));
  }
}
