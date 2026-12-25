import { launch, runSeq } from './run.mjs'; import { makeCfg, makeOps } from './gen.mjs';
const { browser, context } = await launch(); const t = Date.now();
const { log } = await runSeq(context, makeCfg(100), makeOps(100, 60));
const total = Date.now() - t; const by = {}; let sum = 0; for (const l of log) { (by[l.op.op] ??= []).push(l.ms); sum += l.ms; }
console.log({ total, sum }, Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.join(' ')]))); await browser.close();