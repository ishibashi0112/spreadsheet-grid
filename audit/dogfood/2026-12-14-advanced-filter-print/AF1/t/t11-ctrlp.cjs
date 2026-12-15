const { open, active } = require('./lib.cjs');
const hook = require('./printhook.cjs');
const keyHook = () => { window.__keys = []; document.addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'p') { const rec = { target: String(e.target.className || e.target.tagName).slice(0, 50) }; window.__keys.push(rec); setTimeout(() => { rec.prevented = e.defaultPrevented; }, 0); } }, true); };
(async () => {
  const { browser, page, consoleMsgs } = await open({ init: `(${hook.toString()})(); (${keyHook.toString()})();` });
  const g = (fn, arg) => page.evaluate(fn, arg);
  const nPrints = () => g(() => window.__prints.length);
  const endPrint = () => g(() => window.__lastPrintWin && window.__lastPrintWin.dispatchEvent(new Event('afterprint')));
  await g(() => window.__af1.grid().applyState({ filters: { columnFilters: { status: { kind: 'select', value: '出荷済' } }, advancedFilter: { join: 'and', items: [{ columnKey: 'region', filter: { kind: 'set', values: ['四国'] } }] } } }));
  await page.waitForTimeout(300);
  const places = [
    ['cell', async () => page.click('.ssg-body-cell[data-ssg-col-key=branch] >> nth=1')],
    ['header filter input', async () => page.click('[data-ssg-header-filter-key=product] input')],
    ['header filter choice button', async () => page.click('[data-ssg-header-filter-key=region] button')],
    ['global search', async () => page.click('.ssg-root input[placeholder*=グローバル]')],
    ['column header', async () => page.click('.ssg-header-cell:has-text("支店") >> nth=0')],
    ['builder', async () => { await page.click('[data-testid=open-adv]'); await page.waitForTimeout(300); }],
    ['outside mantine input', async () => { await page.keyboard.press('Escape'); await page.click('[data-testid=outside-input]'); }],
    ['select editor open', async () => { await page.dblclick('.ssg-body-cell[data-ssg-col-key=region] >> nth=1'); await page.waitForTimeout(300); }],
  ];
  for (const [name, go] of places) {
    await go(); await page.waitForTimeout(200);
    const act = await active(page);
    const b = await nPrints();
    await page.keyboard.press('Control+p'); await page.waitForTimeout(1000);
    const k = await g(() => window.__keys[window.__keys.length - 1]);
    console.log(`${name}: active=${act} → grid prints +${(await nPrints()) - b}, defaultPrevented=${k && k.prevented}`);
    await endPrint(); await page.waitForTimeout(300);
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  }
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
