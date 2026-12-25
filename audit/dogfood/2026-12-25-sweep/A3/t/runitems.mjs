import { spawn } from 'node:child_process';
import fs from 'node:fs';
const jobs = [
  ['5422', '200', '8', '100', 'mode=state&sse&edit=row', '0'],
  ['5423', '300', '8', '100', 'mode=noshare&sse&poll=700', '0'],
  ['5425', '400', '8', '100', 'mode=late&sse', '0'],
  ['5426', '500', '8', '100', 'mode=state&sse&poll=300', '1'],
];
const pickJobs = process.argv[2] ? jobs.filter((_, i) => process.argv[2].includes(String(i))) : jobs;
await Promise.all(pickJobs.map(([port, ...a], i) => new Promise((done) => {
  const out = fs.openSync(`/tmp/audit28/a3/t/k${i + 1}.log`, 'w');
  const c = spawn('node', ['/tmp/audit28/a3/t/fuzz-items.mjs', ...a], { env: { ...process.env, BASE: 'http://localhost:' + port, API: port }, stdio: ['ignore', out, out] });
  const t = setTimeout(() => c.kill(), 570000);
  c.on('exit', () => { clearTimeout(t); done(); });
})));
for (let i = 0; i < pickJobs.length; i++) console.log(pickJobs[i][4] + '\n' + fs.readFileSync(`/tmp/audit28/a3/t/k${i + 1}.log`, 'utf8').slice(0, 5000));