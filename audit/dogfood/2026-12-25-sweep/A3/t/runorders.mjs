// 使い方: node runorders.mjs <seed> <本数> — 3 つの組み合わせを並行に
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const [, , s0 = '1', n = '8', steps = '60'] = process.argv;
const jobs = [['5424', s0, 'keep', '{"props":{"activeCellFollows":"row"}}'], ['5425', String(+s0 + 100), 'skeleton', '{"props":{"activeCellFollows":"row"}}'], ['5426', String(+s0 + 200), 'keep', '{"pagination":{"pageSize":100},"props":{"activeCellFollows":"row","editMode":"cell"}}']];
await Promise.all(jobs.map(([port, s, mode, extra], i) => new Promise((done) => {
  const out = fs.openSync(`/tmp/audit28/a3/t/h${i + 1}.log`, 'w');
  const c = spawn('node', ['/tmp/audit28/a3/t/fuzz-orders.mjs', s, n, steps, mode, extra], { env: { ...process.env, BASE: 'http://localhost:' + port, API: port }, stdio: ['ignore', out, out] });
  const t = setTimeout(() => c.kill(), 560000);
  c.on('exit', () => { clearTimeout(t); done(); });
})));
for (const i of [1, 2, 3]) console.log(fs.readFileSync(`/tmp/audit28/a3/t/h${i}.log`, 'utf8'));