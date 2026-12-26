import { run, open, sleep, devices, diff } from './lib.mjs'
const act = (p) => p.evaluate(() => { const e = document.activeElement; const f = e.closest?.('[data-ssg-card-field]'); return `${e.tagName}.${String(e.className).split(' ')[0]} [${f?.dataset.ssgCardField ?? ''}] "${e.getAttribute('aria-label') ?? e.textContent?.slice(0, 20) ?? ''}"` })
await run('42-pick', async (b, r) => {
  const S = await open(b, '?screen=quotes&view=cards', { device: devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } }); const p = S.page; const k = (x) => p.keyboard.press(x).then(() => sleep(120))
  const before = await S.rows(); await p.locator('.ssg-shell').first().focus(); await k('ArrowDown'); await k('ArrowDown'); await k('Enter'); await sleep(400)
  const to = async (key) => { for (let i = 0; i < 30; i++) { if ((await act(p)).includes(`[${key}]`)) return true; await k('Tab') } return false }
  for (const [q, keys] of [['ステン', ['Enter']], ['ステン', ['ArrowDown', 'Enter']], ['銅', ['ArrowDown', 'ArrowDown', 'Enter']]]) {
    await to('material'); await k('Enter'); await sleep(400); await p.keyboard.type(q); await sleep(700)
    console.log(q, '候補', await p.evaluate(() => [...document.querySelectorAll('[data-ssg-card-panel] [role=option]')].slice(0, 4).map((e) => e.textContent + (e.getAttribute('aria-selected')) + '|' + e.className)), await p.evaluate(() => document.activeElement.getAttribute('aria-activedescendant')))
    for (const x of keys) await k(x); await sleep(400); console.log('  ', keys, '→', await act(p), JSON.stringify((await S.text()).match(/材料[\s\S]{0,20}/)?.[0]), 'panel', await p.locator('[data-ssg-card-panel]').count()); await S.shot('pc-pick2')
    if (await p.locator('[data-ssg-card-panel]').count()) { await k('Escape'); await sleep(400); console.log('  Esc →', await act(p), await S.form().count()) }
  }
  await to('tags'); await k('Enter'); await sleep(400); console.log('複数', await act(p)); await k('ArrowDown'); await k('Enter'); await k('ArrowDown'); await k('Enter'); await S.shot('pc-multi'); console.log(await p.evaluate(() => [...document.querySelectorAll('[data-ssg-card-panel] [role=option]')].slice(0, 5).map((e) => e.textContent + e.getAttribute('aria-selected')))); for (let i = 0; i < 6; i++) { const a = await act(p); console.log('  ', a); await k('Tab') }
  await k('Escape'); await sleep(300); console.log('Esc 後', await act(p), JSON.stringify((await S.text()).match(/札[\s\S]{0,20}/)?.[0]))
  await k('Control+Enter'); await sleep(400); console.log(diff(before, await S.rows()), S.errors)
})