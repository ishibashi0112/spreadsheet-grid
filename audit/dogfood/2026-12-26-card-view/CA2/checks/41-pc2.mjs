import { run, open, sleep, devices, diff } from './lib.mjs'
const act = (p) => p.evaluate(() => { const e = document.activeElement; const f = e.closest?.('[data-ssg-card-field]'); const lab = e.labels?.[0]?.textContent; return `${e.tagName}${e.type ? ':' + e.type : ''}.${String(e.className).split(' ')[0]} [${f?.dataset.ssgCardField ?? ''}] "${e.getAttribute('aria-label') ?? lab ?? e.textContent?.slice(0, 20) ?? ''}"` })
await run('41-pc2', async (b, r) => {
  const S = await open(b, '?screen=quotes&view=cards', { device: devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } }); const p = S.page; const k = (x) => p.keyboard.press(x).then(() => sleep(120))
  const before = await S.rows()
  await p.locator('.ssg-shell').first().focus(); await k('ArrowDown'); await k('ArrowDown'); await k('Enter'); await sleep(400)
  await k('Tab'); console.log(await act(p)); await k('Control+a'); await p.keyboard.type('7'); await k('Enter'); console.log('Enter の後', await act(p))
  await k('Shift+Tab'); console.log('Shift+Tab', await act(p)); await S.shot('pc-2')
  // 検索つき select をキーだけで
  const to = async (key) => { for (let i = 0; i < 30; i++) { if ((await act(p)).includes(`[${key}]`)) return true; await k('Tab') } return false }
  r.check('材料へ', await to('material')); await k('Enter'); await sleep(400); console.log('選ぶ画面', await act(p)); await S.shot('pc-pick')
  await p.keyboard.type('ステン'); await sleep(500); await k('ArrowDown'); await k('Enter'); await sleep(400); console.log('選んだ後', await act(p), JSON.stringify((await S.text()).match(/材料[\s\S]{0,30}/)?.[0]))
  r.check('複数選択へ', await to('tags')); await k('Enter'); await sleep(400); console.log('複数', await act(p)); await k('ArrowDown'); await k('Enter'); await k('ArrowDown'); await k('Enter'); await S.shot('pc-multi'); console.log('複数の中', await act(p)); 
  // 決定まで Tab
  for (let i = 0; i < 6; i++) { const a = await act(p); console.log('  ', a); if (/決定|完了|閉じ|戻/.test(a)) break; await k('Tab') }
  await k('Enter'); await sleep(400); console.log('複数の後', await act(p), JSON.stringify((await S.text()).match(/タグ[\s\S]{0,30}/)?.[0]))
  // 色(custom)
  r.check('色へ', await to('color')); await k('Enter'); await sleep(300); console.log('色', await act(p)); await k('Tab'); console.log('色の中', await act(p)); await k('Escape'); await sleep(200); console.log('色 Esc', await act(p), await S.title())
  // チェック
  r.check('検収へ', await to('checked')); await k('Space')
  await k('Control+Enter'); await sleep(500); console.log('保存の後', await S.title(), diff(before, await S.rows()))
  await k('Escape'); await sleep(400); r.check('一覧へ', await S.form().count() === 0)
  const saved = diff(before, await S.rows()).length
  await k('Control+z'); r.check('Ctrl+Z 1 回で全部戻る', saved > 0 && diff(before, await S.rows()).length === 0, [saved, diff(before, await S.rows())])
  await k('Control+y'); r.check('Ctrl+Y', diff(before, await S.rows()).length === saved)
  await k('Control+Home'); await k('End'); console.log('End', await act(p))
  await k('Enter'); await sleep(400); console.log(await S.title()); console.log((await S.form().ariaSnapshot()).slice(0, 1800)); console.log(S.errors)
  // 検証の文の読み上げ
  await k('Tab'); await k('Control+a'); await p.keyboard.type('0'); await k('Tab'); await sleep(200); console.log(await S.field('qty').evaluate((e) => e.outerHTML.slice(0, 900)))
})