// 行のキーの無い表で打っている間に AI が上の行を消したとき、エディタはどの行の上にあるか(画面)
const { open } = require('./lib.cjs');
(async () => {
  for (const [path, prefix, key3, key1] of [['/unkeyed', 'unkeyed', 2, 0], ['/lite-notes', 'notes', 3, 1]]) {
    const { browser, page, exec, h, show } = await open(path);
    await page.locator(`[data-pane="center"].ssg-body-row[data-row-key="${key3}"] [data-ssg-col-key="note"]`).click();
    await page.keyboard.type('human');
    await page.waitForTimeout(150);
    const pos = () => h(() => {
      const ed = document.querySelector('.ssg-cell-editor');
      const r = ed?.getBoundingClientRect();
      const rows = Array.from(document.querySelectorAll('[data-pane="center"].ssg-body-row')).map((el) => ({ key: el.getAttribute('data-row-key'), id: el.querySelector('[data-ssg-col-key="id"]')?.textContent, top: Math.round(el.getBoundingClientRect().top) }));
      const under = rows.find((x) => Math.abs(x.top - Math.round(r?.top ?? -1)) < 4);
      const active = document.querySelector('.ssg-active-cell, [class*="active-cell"]')?.getBoundingClientRect();
      return { editorTop: Math.round(r?.top ?? -1), rowUnderEditor: under, activeTop: active ? Math.round(active.top) : null };
    });
    show(`${path} before`, await pos());
    await exec(`${prefix}_delete_rows`, { rowKeys: [key1] });
    await page.waitForTimeout(800);
    show(`${path} after delete`, await pos());
    await page.screenshot({ path: `shot-edit-${prefix}.png`, clip: { x: 0, y: 100, width: 1400, height: 300 } });
    await browser.close();
  }
})();