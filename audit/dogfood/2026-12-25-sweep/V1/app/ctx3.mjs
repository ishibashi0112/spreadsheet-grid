// 右クリックのメニューを開いている間に、開いた行の番号より行が少なくなる
import { start, done, log, cell, ms, FW } from './h.mjs';
const CASES = {
  '最後の行を右クリック→ほかの行が 1 つ消える': (g) => g.setRows((p) => p.filter((r) => r.id !== 1)),
  '最後の行を右クリック→その行が消える': (g) => g.setRows((p) => p.slice(0, -1)),
  '最後の行を右クリック→行が空になる(読み直し)': (g) => g.setRows([]),
  '最後の行を右クリック→絞り込みで減る': (g) => g.h.applyState({ filters: { globalFilter: 'n1' } }),
};
for (const [name, move] of Object.entries(CASES)) {
  const { page, errs, close } = await start();
  await page.evaluate(() => {
    const rows = Array.from({ length: 6 }, (_, i) => ({ id: i + 1, name: 'n' + (i + 1), qty: i }));
    window.mount('g', { rows, rowKeyGetter: (r) => r.id, enableContextMenu: 'standard', columns: [{ key: 'name', title: '名前', width: 160, editable: true }, { key: 'qty', title: '数', width: 100, editable: true }] });
  });
  await cell(page, 5, 'name').click({ button: 'right' }); await ms(page, 200);
  const opened = await page.locator('.ssg-menu-panel').count();
  await page.evaluate(`(${move})(window.grids.g)`).catch((e) => log('evaluate', e.message.slice(0, 200)));
  await ms(page, 400);
  log(name, { opened, menu: await page.locator('.ssg-menu-panel').count(), grid: await page.locator('.ssg-root').count(), cells: await page.locator('.ssg-body-cell').count(), handle: await page.evaluate(() => !!window.grids.g.h), errs: errs.slice(0, 2) });
  await close();
}
await done();