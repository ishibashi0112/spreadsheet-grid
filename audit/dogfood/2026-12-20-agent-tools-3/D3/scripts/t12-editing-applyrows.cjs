// 比べるため: 2.2.0 の前からある applyRows で上の行を消したときも、rowKeyGetter の無い表で打ちかけが別の行へ入るか
const { open } = require('./lib.cjs');
const editorValue = (h) => h(() => { const el = document.querySelector('.ssg-cell-editor-input'); return el ? el.value : null; });
async function run(path, keyOfId) {
  const { browser, page, exec, h, show } = await open(path);
  const prefix = path === '/unkeyed' ? 'unkeyed' : 'notes';
  await page.locator('[data-pane="center"].ssg-body-row[data-row-key="' + keyOfId(3) + '"] [data-ssg-col-key="note"]').click();
  await page.keyboard.type('human');
  await page.waitForTimeout(150);
  // 先頭の行を applyRows で消す(関数の形 = 今の行から作る)
  await h(() => window.grid.applyRows((prev) => prev.slice(1)));
  await page.waitForTimeout(300);
  show(`${path} applyRows slice(1) editor after`, { value: await editorValue(h), active: await h(() => window.grid.getActiveCell()) });
  await page.keyboard.type('-more');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  const rows = await exec(`${prefix}_read_rows`, { start: 0, count: 4, columns: ['id', 'note'] });
  show(`${path} rows after Enter`, rows.rows.map((x) => `${x.key}:${x.cells.join('/')}`).join('  '));
  await browser.close();
}
(async () => {
  await run('/lite-notes', (id) => id);
  await run('/unkeyed', (id) => id - 1);
})();