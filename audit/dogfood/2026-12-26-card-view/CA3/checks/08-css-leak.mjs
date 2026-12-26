// アプリの 1 行の CSS が編集画面に漏れるか(1 つずつ)
import { launch, open, sleep } from './lib.mjs'
const b = await launch()
for (const css of ['', 'input{min-height:48px}', 'label{margin-bottom:8px}', 'button{min-height:44px;min-width:88px}', 'input{box-shadow:inset 0 1px 2px #0008}', 'input[type=checkbox]{width:20px;height:20px}', 'input,select,textarea{margin-bottom:12px;max-width:200px}', 'button{width:100%}', 'button{position:relative;overflow:hidden}', 'button:hover{transform:translateY(-1px)}', 'span{display:block}', 'textarea{height:40px}']) {
  const s = await open(b, {}); if (css) await s.page.addStyleTag({ content: css }); await sleep(150)
  // 前後: head の先頭(アプリの CSS が先)も同じ特異度なら順に関係なし
  await s.tapEl(s.card('送風機 01')); await sleep(400)
  console.log(css || '(なし)', JSON.stringify(await s.page.evaluate(() => { const r = (e) => { const b = e.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)] }; const mid = (e) => { const b = e.getBoundingClientRect(); return b.top + b.height / 2 }; const f = (k) => document.querySelector(`[data-ssg-card-field="${k}"]`); const row = f('measure').closest('[class*=field], [class*=row]'); const lab = f('measure').labels?.[0] ?? document.querySelector(`label[for="${f('measure').id}"]`); const cs = getComputedStyle(f('measure')); return { sw: r(f('abnormal')), measure: r(f('measure')), staff: r(f('staff')), note: r(f('note')), rowH: row && r(row), labelOff: lab ? Math.round((mid(lab) - mid(f('measure'))) * 10) / 10 : null, sh: cs.boxShadow, back: r(document.querySelector('.ssg-card-form-back') ?? f('note')) } })))
  await s.shot('08-' + (css.replace(/[^a-z]/g, '').slice(0, 24) || 'none')); await s.context.close()
}
await b.close()