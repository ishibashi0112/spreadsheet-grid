// 開発サーバーで、Solid の知らせがどの操作で出るか(1 場面 = 新しいページ)
import { launch, open, sleep } from './lib.mjs'
const q = process.argv[2] ?? ''; const only = process.argv[3]
const b = await launch(); const base = 'http://localhost:7230/'
const typeInto = async (s, k, v) => { await s.tapEl(s.field(k)); await s.page.keyboard.press('Control+A'); await s.page.keyboard.type(v) }
const scenes = {
  '開いて閉じる x3': async (s) => { for (let i = 0; i < 3; i++) { await s.tapEl(s.card('受変電盤 01')); await sleep(400); await s.tapEl('.ssg-card-form-back'); await sleep(400) } },
  '次へ x4': async (s) => { await s.tapEl(s.card('受変電盤 01')); await sleep(400); for (let i = 0; i < 4; i++) { await s.main(); await sleep(200) } },
  '直して保存 x4': async (s) => { await s.tapEl(s.card('受変電盤 01')); await sleep(400); for (let i = 0; i < 4; i++) { await typeInto(s, 'measure', String(40 + i)); await s.field('status').selectOption({ label: '良好' }); await s.main(); await sleep(200) } },
  '直しかけで表 1 回': async (s) => { await s.tapEl(s.card('受変電盤 01')); await sleep(400); await typeInto(s, 'measure', '66'); await s.ev((a) => a.setForced('table')); await sleep(500); await s.tapEl(s.page.getByRole('button', { name: '保存して一覧へ' })); await sleep(500) },
  '直さずに表 x3': async (s) => { for (let i = 0; i < 3; i++) { await s.tapEl(s.card('受変電盤 01')); await sleep(400); await s.ev((a) => a.setForced('table')); await sleep(500); await s.ev((a) => a.setForced('cards')); await sleep(500) } },
  '確かめ x3': async (s) => { await s.tapEl(s.card('受変電盤 01')); await sleep(400); await typeInto(s, 'measure', '66'); for (let i = 0; i < 3; i++) { await s.tapEl('.ssg-card-form-back'); await sleep(200); await s.tapEl(s.page.getByRole('button', { name: '続けて直す' })); await sleep(200) } },
  '選ぶ画面 x3': async (s) => { await s.tapEl(s.card('受変電盤 01')); await sleep(400); for (let i = 0; i < 3; i++) { await s.tapEl(s.field('staff')); await sleep(300); await s.tapEl(s.page.locator('.ssg-card-form [role=option]').nth(i)); await s.tapEl(s.page.locator('.ssg-card-form button', { hasText: '完了' }).first()); await sleep(300) } },
  '選ぶ画面の列が消える 1 回': async (s) => { await s.tapEl(s.card('受変電盤 01')); await sleep(400); await s.tapEl(s.field('staff')); await sleep(300); await s.ev((a) => a.setColSet('noStaff')); await sleep(300) },
  'columns を替える x3(直しなし)': async (s) => { await s.tapEl(s.card('受変電盤 01')); await sleep(400); for (let i = 0; i < 3; i++) { await s.ev((a) => a.setColSet('noStaff')); await sleep(200); await s.ev((a) => a.setColSet('all')); await sleep(200) } },
  '外の更新 x4': async (s) => { await s.tapEl(s.card('受変電盤 01')); await sleep(400); for (let i = 0; i < 4; i++) { await s.ev((a, i) => a.patch(3, { note: 'n' + i, measure: i }), i); await sleep(200) } },
  'アプリの openCard x3': async (s) => { for (const k of [3, 5, 7]) { await s.ev((a, k) => a.grid().openCard(k), k); await sleep(500) } await s.ev((a) => a.grid().closeCard()); await sleep(400) },
  'readOnly x3': async (s) => { await s.tapEl(s.card('受変電盤 01')); await sleep(400); await typeInto(s, 'measure', '66'); for (let i = 0; i < 3; i++) { await s.ev((a) => a.setReadOnly(true)); await sleep(200); await s.ev((a) => a.setReadOnly(false)); await sleep(200) } },
  '行が消える': async (s) => { await s.tapEl(s.card('受変電盤 01')); await sleep(400); await typeInto(s, 'measure', '66'); await s.ev((a) => a.remove(3)); await sleep(500) },
  '一覧のスクロールと絞り込み': async (s) => { const vp = s.page.viewportSize(); for (let i = 0; i < 4; i++) await s.drag({ x: 200, y: vp.height - 150 }, { x: 200, y: 260 }); await s.tapEl('.ssg-root input'); await s.page.keyboard.type('ポンプ'); await sleep(600); await s.tapEl(s.page.getByRole('button', { name: /並び替え/ })); await sleep(700) },
}
for (const [n, f] of Object.entries(scenes)) {
  if (only && !n.includes(only)) continue
  const s = await open(b, { query: q, base }); try { await f(s) } catch (e) { console.log('  例外', n, e.message.slice(0, 200)) } await sleep(300)
  const w = [...new Set(s.errors)]; console.log(w.length ? 'NG' : 'ok', n, w.length); for (const x of w) console.log('     ', x.slice(0, 230)); await s.context.close()
}
await b.close()