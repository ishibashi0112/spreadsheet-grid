// 失敗した種を最小の手順へ縮める: node shrink.mjs <種|ファイル> [合わせる文字]
import { readFileSync, writeFileSync } from 'node:fs';
import { launch, runSeq } from './run.mjs';
const id = process.argv[2]; const want = process.argv[3] ? new RegExp(process.argv[3]) : null;
const d = JSON.parse(readFileSync(id.endsWith('.json') ? id : `/tmp/audit28/v3-out/${id}.json`, 'utf8'));
let { browser, context } = await launch(); let runs = 0;
const norm = (b) => b.replace(/[0-9]+/g, '#').slice(0, 30);
const target = want ?? null; const sig = norm(d.result.bad[0]);
const fails = async (cfg, ops) => { runs += 1; if (runs % 40 === 0) { await browser.close(); ({ browser, context } = await launch()); } const { result } = await runSeq(context, cfg, ops); return result && result.bad.some((b) => (target ? target.test(b) : norm(b) === sig)) ? result : null; };
let cfg = d.cfg; let ops = d.ops;
let r = await fails(cfg, ops) ?? await fails(cfg, ops);
if (!r) { console.log('再現しない(2 回)', sig); await browser.close(); process.exit(1); }
ops = ops.slice(0, r.step + 1);
for (let size = Math.ceil(ops.length / 2); size >= 1; size = size === 1 ? 0 : Math.ceil(size / 2)) {
  for (let i = 0; i < ops.length;) { const t = [...ops.slice(0, i), ...ops.slice(i + size)]; if (t.length > 0 && t.length < ops.length) { const q = await fails(cfg, t); if (q) { ops = t.slice(0, q.step + 1); r = q; continue; } } i += size; }
  if (size === 1) break;
}
for (const k of Object.keys(cfg)) { if (k === 'rows') continue; const c = { ...cfg }; delete c[k]; const q = await fails(c, ops); if (q) { cfg = c; r = q; } }
for (let i = 0; i < ops.length; i += 1) for (const f of ['during', 'mod', 'then']) if (ops[i][f]) { const t = ops.map((o, j) => (j === i ? { ...o, [f]: null } : o)); const q = await fails(cfg, t); if (q) { ops = t; r = q; } }
console.log(`${runs} 回\ncfg ${JSON.stringify(cfg)}\nops ${JSON.stringify(ops, null, 0)}\nbad ${r.bad.join('\n    ').slice(0, 1500)}`);
writeFileSync(`/tmp/audit28/v3-out/min-${String(id).replace(/.*\//, '').replace('.json', '')}.json`, JSON.stringify({ cfg, ops, result: r }, null, 1));
await browser.close();