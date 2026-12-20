// 人がセルを打っている間に AI が行を足す・消す(打ちかけの文字はどの行へ入るか)
const { open } = require('./lib.cjs');
const editorValue = (h) => h(() => { const el = document.querySelector('.ssg-cell-editor-input'); return el ? el.value : null; });
async function run(path, prefix, keyOfId, step) {
  const { browser, page, exec, h, show, clean } = await open(path);
  // id 3 の行の備考のセルを押して打ち始める
  await page.locator('[data-pane="center"].ssg-body-row[data-row-key="' + keyOfId(3) + '"] [data-ssg-col-key="note"]').click();
  await page.keyboard.type('human');
  await page.waitForTimeout(150);
  show(`${path} [${step}] editor before`, { value: await editorValue(h), editingRow: await h(() => window.grid.getActiveCell()) });
  if (step === 'delete') {
    const r = await exec(`${prefix}_delete_rows`, { rowKeys: [keyOfId(1)] });
    show(`${path} delete id1 while editing`, { ok: r.ok, deleted: r.deleted, error: r.error });
  } else {
    const r2 = await exec(`${prefix}_add_rows`, { rows: [{ cells: [{ column: 'note', value: 'AI 先頭' }] }], before: keyOfId(1), after: null });
    show(`${path} add before id1 while editing`, { ok: r2.ok, added: r2.added, error: r2.error });
  }
  show(`${path} [${step}] editor after`, { value: await editorValue(h), active: await h(() => window.grid.getActiveCell()), focus: await h(() => document.activeElement?.className) });
  await page.keyboard.type('-more');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  const rows = await exec(`${prefix}_read_rows`, { start: 0, count: 5, columns: ['id', 'note'] });
  show(`${path} [${step}] rows after Enter`, rows.rows.map((x) => `${x.key}:${x.cells.join('/')}`).join('  '));
  show(`${path} console`, clean().filter((l) => !l.includes('cellNotes')).join('\n'));
  await browser.close();
}
(async () => {
  await run('/lite-notes', 'notes', (id) => id, 'delete');
  await run('/lite-notes', 'notes', (id) => id, 'add');
  await run('/unkeyed', 'unkeyed', (id) => id - 1, 'delete');
  await run('/unkeyed', 'unkeyed', (id) => id - 1, 'add');
})();