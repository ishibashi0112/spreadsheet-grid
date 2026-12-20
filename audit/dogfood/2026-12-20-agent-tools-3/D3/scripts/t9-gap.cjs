// 行を消した直後と 1 秒後の画面(行の間のすき間が残るか)
const { open } = require('./lib.cjs');
(async () => {
  const { browser, page, exec, h, show } = await open('/lite-notes');
  await exec('notes_delete_rows', { rowKeys: [5] });
  const tops = () => h(() => Array.from(document.querySelectorAll('[data-pane="center"] .ssg-body-row, .ssg-body-row')).slice(0, 12).map((el) => `${el.getAttribute('data-row-key')}@${Math.round(el.getBoundingClientRect().top)}`).join(' '));
  show('right after', await tops());
  await page.screenshot({ path: 'shot-gap-0.png' });
  await page.waitForTimeout(1000);
  show('after 1s', await tops());
  await page.screenshot({ path: 'shot-gap-1.png' });
  await browser.close();
})();