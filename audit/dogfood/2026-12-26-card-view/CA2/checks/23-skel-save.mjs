// skeleton の取り直しの間に保存を押す
import { run, open, sleep, diff } from './lib.mjs'
await run('23-skel-save', async (b, r) => {
  for (const withType of [false, true]) {
    const S = await open(b, '?screen=orders'); const p = S.page; const ev = (f, a) => p.evaluate(f, a)
    const srv = () => ev(() => window.app.server.rows.map((x) => ({ ...x })))
    const type = async (key, text) => { await S.tap(S.field(key)); await p.keyboard.press('Control+A'); await p.keyboard.press('Delete'); if (text) await p.keyboard.type(text); await sleep(60) }
    const st = async (n) => console.log(n, '| 題', await S.title(), '| 案内', (await S.text()).split('\n').filter((t) => /読み込|できません|やめ/.test(t)), '| main', await S.main().innerText(), await S.main().isDisabled(), await S.main().getAttribute('aria-disabled'), '| load', await ev(() => window.app.grid().getRowCounts().loading), '| amount', await S.field('amount').inputValue().catch(() => '無'), 'gets', await ev(() => window.app.server.gets.length), 'fields', await p.locator('.ssg-card-form [data-ssg-card-field]').count())
    const R0 = await srv(); await ev(() => { window.app.server.readMs = 2500 }); await S.openCard('2'); await type('customer', '取り直し中'); await st('前'); await ev(() => window.app.grid().refreshServerSide()); await sleep(300); await st('直後')
    if (withType) { await type('amount', '777'); await st('打った後') }
    await S.tap(S.main()); await sleep(60); await st('押した直後'); await S.shot('sk1' + withType); await sleep(300); await st('300ms'); await sleep(3800); await st('終わった後'); await sleep(500)
    r.check(`withType=${withType} 保存された`, diff(R0, await srv()).length === (withType ? 2 : 1), diff(R0, await srv())); await S.context.close()
  }
})