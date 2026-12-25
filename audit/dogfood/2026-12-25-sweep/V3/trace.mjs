import { readFileSync } from 'node:fs'; import { launch, runSeq } from './run.mjs';
const d = JSON.parse(readFileSync(`/tmp/audit28/v3-out/${process.argv[2]}.json`)); const { browser, context } = await launch();
const { log, result } = await runSeq(context, d.cfg, d.ops); console.log(JSON.stringify(d.cfg));
for (const l of log.slice(Number(process.argv[3] ?? 0))) if (l.ev || process.argv[4]) console.log(l.i, JSON.stringify(l.op).slice(0, 150), '|', l.ret?.slice?.(0, 100), '|', l.ev); console.log(JSON.stringify(result)?.slice(0, 1200)); await browser.close();