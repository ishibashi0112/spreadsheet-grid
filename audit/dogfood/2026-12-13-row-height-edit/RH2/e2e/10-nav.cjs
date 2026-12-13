const { open, snap, cellBox, clearLog, rowRects, checkContiguous } = require('./lib.cjs');
async function activeInfo(page) {
  return page.evaluate(() => {
    const shell = document.querySelector('.ssg-scroll-container');
    const body = shell.getBoundingClientRect();
    const header = document.querySelector('.ssg-header-row, [role=row][aria-rowindex="1"]')?.getBoundingClientRect();
    const pinned = document.querySelector('[data-ssg-pinned-row], .ssg-pinned-rows, .ssg-body-row--pinned')?.getBoundingClientRect();
    const bar = document.querySelector('.ssg-bar--bottom').getBoundingClientRect();
    const sel = document.querySelector('.ssg-body-cell[aria-selected="true"]');
    const row = sel?.closest('.ssg-body-row');
    const r = row?.getBoundingClientRect();
    const allRows = [...document.querySelectorAll('.ssg-body-row[data-pane=center][data-row-index]')].map((e) => ({ i: +e.dataset.rowIndex, aria: +e.getAttribute('aria-rowindex'), top: e.getBoundingClientRect().top, h: e.getBoundingClientRect().height })).sort((a, b) => a.i - b.i);
    const ariaGaps = allRows.filter((x, k) => k > 0 && x.aria !== allRows[k - 1].aria + 1).map((x) => x.i);
    return { activeRow: row?.dataset.rowIndex, activeKey: row?.dataset.rowKey, rowTop: r?.top, rowBottom: r?.bottom, visTop: pinned ? pinned.bottom : header?.bottom, visBottom: bar.top - (shell.offsetHeight - shell.clientHeight), scrollTop: shell.scrollTop, scrollHeight: shell.scrollHeight, ariaGaps, nrows: allRows.length };
  });
}
(async () => {
  const { browser, page, consoleMsgs } = await open('/');
  await page.waitForTimeout(500);
  const head = await page.evaluate(() => [...document.querySelectorAll('.ssg-header-cell')].slice(0,2).map((e) => e.closest('[role=row]')?.className + ' ' + e.closest('[role=row]')?.getBoundingClientRect().bottom));
  console.log('header rows', head);
  console.log('pinned el', await page.evaluate(() => { const r = document.querySelector('.ssg-body-row[data-row-key="0"]'); return r && (r.className + ' ' + r.parentElement.className + ' ' + r.getBoundingClientRect().bottom); }));
  let b = await cellBox(page, 1, 'project');
  await page.mouse.click(b.x, b.y);
  for (let k = 0; k < 6; k++) {
    await page.keyboard.press('PageDown');
    await page.waitForTimeout(120);
    const a = await activeInfo(page);
    const rects = await rowRects(page);
    console.log(`PageDown ${k + 1}`, JSON.stringify(a), 'contig', checkContiguous(rects.center).length, checkContiguous(rects.left).length);
  }
  await page.keyboard.press('Control+End');
  await page.waitForTimeout(300);
  let a = await activeInfo(page);
  console.log('Ctrl+End', JSON.stringify(a));
  await page.screenshot({ path: 'e2e/shots/10-ctrlend.png' });
  await page.keyboard.press('Control+Home');
  await page.waitForTimeout(300);
  console.log('Ctrl+Home', JSON.stringify(await activeInfo(page)));
  for (const n of [0, 1, 2500, 4999]) {
    await page.evaluate((n) => window.__rh2.grid().scrollToRow(n), n);
    await page.waitForTimeout(300);
    const rects = await rowRects(page);
    const target = rects.center.find((r) => r.i === n);
    console.log(`scrollToRow(${n})`, target ? `top=${target.top} h=${target.h}` : 'not rendered', 'contig', checkContiguous(rects.center));
  }
  // revealRow
  await page.evaluate(() => window.__rh2.grid().revealRow(3333, { columnKey: 'summary' }));
  await page.waitForTimeout(300);
  console.log('revealRow(3333)', JSON.stringify(await page.evaluate(() => { const r = document.querySelector('.ssg-body-row[data-pane=center][data-row-key="3333"]')?.getBoundingClientRect(); return r && [r.top, r.bottom]; })));
  // find
  await page.keyboard.press('Control+f');
  await page.waitForTimeout(200);
  await page.keyboard.type('Osaka');
  await page.waitForTimeout(800);
  for (let k = 0; k < 4; k++) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(250);
    const info = await page.evaluate(() => {
      const m = document.querySelector('.ssg-find-mark--current, mark.ssg-find-mark[data-current], .ssg-find-current');
      const c = m?.closest('.ssg-body-cell') || document.querySelector('.ssg-body-cell[aria-selected="true"]');
      const r = c?.closest('.ssg-body-row');
      const rr = r?.getBoundingClientRect();
      const bar = document.querySelector('.ssg-bar--bottom').getBoundingClientRect();
      return { key: r?.dataset.rowKey, top: rr?.top, bottom: rr?.bottom, barTop: bar.top, findbar: document.querySelector('.ssg-find-bar, [class*=find-bar]')?.textContent?.slice(0, 60) };
    });
    console.log('find next', JSON.stringify(info));
  }
  await page.keyboard.press('Escape');
  console.log('CONSOLE\n' + consoleMsgs.filter((m) => !m.includes('DevTools') && !m.includes('HMR')).join('\n'));
  await browser.close();
})();
