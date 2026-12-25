// node fuzz.cjs <dev|prod> <query> <seed0> <seeds> <steps> [noext]
const { open, done, rng } = require('./lib.cjs'); const { plan, run } = require('./ops.cjs'); const { SW } = require('./one.cjs')
const [mode, q, s0, ns, steps, flag] = process.argv.slice(2)
;(async () => { const all = new Map(); for (let seed = +s0; seed < +s0 + +ns; seed++) { const r = rng(seed); const h = await open(q, { prod: mode === 'prod' }); const hist = []; let bad = 0
  // 始めのスイッチ
  const init = {}; for (const k of Object.keys(SW)) if (!['ro', 'loading', 'changedOnly', 'hide', 'autoHeight'].includes(k) && r() < 0.18) init[k] = SW[k]; delete init.rowSel; await h.ev((x) => { T.setS(x) }, init); hist.push(['init', init]); await h.ev(() => P.settle())
  const sw = { ...SW, autoHeight: undefined, rowSel: undefined, removed: 1, changedOnly: 1, original: 1 }
  for (let i = 0; i < +steps && bad < 2; i++) {
    const { cells, ids } = await h.ev(() => ({ cells: P.cells(), ids: T.rows().map((r) => r.id) })).catch((e) => ({ cells: [], ids: [], e }))
    const [name, a] = plan(r, cells, ids, { sw, ext: flag !== 'noext' }); h.step = `${seed}:${i} ${name}`; hist.push([name, a])
    const n0 = h.cons.length
    try { await run(h, name, a) } catch (e) { console.log('台本', seed, i, name, e.message.split('\n')[0]) }
    let d = await h.ev(async () => { await P.settle(30); return { dom: document.querySelector('#main .ssg-search-highlight-none') ? [] : P.dom() } }).catch((e) => ({ dom: ['EV ' + e.message.slice(0, 200)] }))
    if (d.dom.length) { await h.wait(200); d = await h.ev(async () => { await P.settle(30); return { dom: P.dom() } }) }
    const errs = h.cons.slice(n0).filter((c) => /PAGEERROR|error/.test(c[1]) || /REACTIVITY|HALT|STRICT|EFFECT|HUGE/.test(c[2]))
    let rem = null; if (i % 6 === 5 || i === steps - 1) { h.step += ' 作り直し'; const ed = await h.ev(() => !!document.querySelector('#main .ssg-cell-editor,#main .ssg-row-edit-strip,#main .ssg-body-row input:not([type=checkbox]),#main .ssg-body-row textarea,#main .ssg-body-row--new:not([data-ssg-new-row=empty])') || document.activeElement?.closest?.('.ssg-popover')); if (!ed) { rem = await h.ev(() => P.remount()).catch((e) => ({ err: e.message.slice(0, 300) })); if (rem) { await h.wait(200); rem = await h.ev(() => P.remount()).catch((e) => ({ err: e.message.slice(0, 300) })) } } }
    if (d.dom.length || errs.length || rem) { bad++; console.log("rows",JSON.stringify(await h.ev(()=>T.rows().slice(0,16).map(r=>[r.id,r.hours]))));console.log(`== seed ${seed} step ${i} ${name} ${JSON.stringify(a)}\n sw ${JSON.stringify(await h.ev(() => T.S()))}\n 前 ${JSON.stringify(hist.slice(-7, -1))}`); if (d.dom.length) console.log(' dom', d.dom.slice(0, 4)); if (errs.length) console.log(' errs', errs.slice(0, 3).map((x) => x.join(' ').slice(0, 900))); if (rem) { const [A, B] = await h.ev(() => window.LAST ?? [[], []]); const fs = require('fs'), f = '/tmp/audit28/a4/tmp' + process.pid; fs.writeFileSync(f + 'a', A.join('\n')); fs.writeFileSync(f + 'b', B.join('\n')); console.log(' 作り直しとの差', rem.err ?? '', require('child_process').spawnSync('diff', ['-U2', f + 'a', f + 'b'], { encoding: 'utf8' }).stdout.split('\n').slice(2, 42).map((x) => x.slice(0, 330)).join('\n')) }; }
  }
  for (const c of h.cons) { const s = c.slice(1).join(' ').slice(0, 230); if (!all.has(s)) all.set(s, c[0]) } await h.close() }
  console.log('--- 知らせ'); for (const [k, v] of all) console.log(v, k); await done() })().catch((e) => { console.error(e); process.exit(1) })