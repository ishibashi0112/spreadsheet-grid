// 実アプリでの確かめ(style.base.css): 3 本のアプリを Chromium で開いて、動きと見た目の要点を確かめる。
const { chromium } = require('playwright');
const OUT = '/tmp/df-base/shots';
const apps = process.argv.slice(2);
let fails = 0;
const ok = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!cond) fails += 1; };
(async () => {
  const b = await chromium.launch();
  for (const spec of apps) {
    const [label, url] = spec.split('=');
    for (const dark of [false, true]) {
      const tag = `${label}-${dark ? 'dark' : 'light'}`;
      const p = await b.newPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1 });
      const logs = [];
      p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text().slice(0, 200)}`); });
      p.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
      await p.goto(url + (dark ? '?dark=1' : ''));
      await p.waitForSelector('.ssg-body-cell');
      await p.waitForTimeout(400);
      await p.screenshot({ path: `${OUT}/${tag}-0.png` });
      // 重なって動く所が不透明か(見出し・行番号・合計行)
      const bgs = await p.evaluate(() => {
        const bg = (sel) => { const e = document.querySelector(sel); return e ? getComputedStyle(e).backgroundColor : 'none'; };
        return { header: bg('.ssg-header-cell[data-ssg-col-key="name"]'), rowHeader: bg('.ssg-body-row .ssg-row-header-cell') !== 'none' ? bg('.ssg-body-row .ssg-row-header-cell') : bg('.ssg-row-header-cell'), total: bg('.ssg-total-cell'), cell: bg('.ssg-body-row .ssg-body-cell') };
      });
      const opaque = (c) => c !== 'none' && !/rgba\(.*, 0\)$/.test(c) && c !== 'transparent';
      ok(`${tag}: 見出し・行番号・合計行・セルが不透明`, opaque(bgs.header) && opaque(bgs.rowHeader) && opaque(bgs.total) && opaque(bgs.cell), JSON.stringify(bgs));
      // 縦の線が無い(自分で書いていない。Tailwind の `border-b border-slate-100` のような色のユーティリティでも縦の線が出ない)
      const br = await p.evaluate(() => getComputedStyle(document.querySelector('.ssg-body-row .ssg-body-cell[data-ssg-col-key="name"]')).borderRightWidth);
      ok(`${tag}: セルの右に線が無い`, br === '0px', br);
      // 横にスクロールして見出しと本体の列がそろう・固定列が残る
      const before = await p.evaluate(() => document.querySelector('.ssg-body-cell[data-ssg-col-key="code"]').getBoundingClientRect().left);
      await p.mouse.move(700, 300);
      await p.mouse.wheel(400, 0);
      await p.waitForTimeout(300);
      const align = await p.evaluate(() => ['qty', 'price', 'arrivedAt', 'status'].map((k) => {
        const h = document.querySelector(`.ssg-header-cell[data-ssg-col-key="${k}"]`);
        const c = document.querySelector(`.ssg-body-row .ssg-body-cell[data-ssg-col-key="${k}"]`);
        if (!h || !c) return null;
        return Math.abs(h.getBoundingClientRect().left - c.getBoundingClientRect().left) + Math.abs(h.getBoundingClientRect().width - c.getBoundingClientRect().width);
      }));
      const after = await p.evaluate(() => document.querySelector('.ssg-body-cell[data-ssg-col-key="code"]').getBoundingClientRect().left);
      ok(`${tag}: 横のスクロールの後も見出しと本体の列がそろう`, align.every((d) => d === null || d < 0.6), JSON.stringify(align));
      ok(`${tag}: 固定列が残る`, Math.abs(before - after) < 0.6, `${before} → ${after}`);
      await p.mouse.wheel(-400, 0);
      await p.waitForTimeout(200);
      // 縦に遠くへ(Ctrl+End)と戻る
      const cell = (row, key) => p.locator(`.ssg-body-row[data-row-index="${row}"] .ssg-body-cell[data-ssg-col-key="${key}"]`).first();
      await cell(1, 'name').click();
      await p.keyboard.press('Control+End');
      await p.waitForTimeout(400);
      const lastVisible = await p.evaluate(() => !!document.querySelector('.ssg-body-row[data-row-index="9999"]'));
      ok(`${tag}: Ctrl+End で最後の行へ`, lastVisible);
      await p.keyboard.press('Control+Home');
      await p.waitForTimeout(400);
      // 編集: 品名を打って Enter
      await cell(2, 'name').click();
      await p.keyboard.type('TestItem');
      await p.waitForTimeout(100);
      const editorShown = await p.evaluate(() => !!document.querySelector('.ssg-cell-editor'));
      await p.screenshot({ path: `${OUT}/${tag}-1-edit.png` });
      await p.keyboard.press('Enter');
      await p.waitForTimeout(200);
      ok(`${tag}: 打ち始めてエディタが開き、確定でセルに入る`, editorShown && (await cell(2, 'name').innerText()).includes('TestItem'));
      // 検査のエラーの印
      await cell(3, 'qty').click();
      await p.keyboard.type('-3');
      await p.keyboard.press('Enter');
      await p.waitForTimeout(250);
      const invalid = await p.evaluate(() => !!document.querySelector('.ssg-body-row[data-row-index="3"] .ssg-body-cell--invalid[data-ssg-col-key="qty"]'));
      ok(`${tag}: 検査のエラーの印が付く`, invalid);
      // 範囲選択と集計
      const a = await cell(1, 'qty').boundingBox();
      const z = await cell(5, 'price').boundingBox();
      await p.mouse.move(a.x + 10, a.y + 10);
      await p.mouse.down();
      await p.mouse.move(z.x + 10, z.y + 10, { steps: 6 });
      await p.mouse.up();
      await p.waitForTimeout(300);
      const sel = await p.evaluate(() => ({ overlay: [...document.querySelectorAll('[class*="selection-overlay"]')].some((e) => e.getBoundingClientRect().width > 50), bar: document.querySelector('.ssg-bar--bottom')?.textContent ?? '' }));
      ok(`${tag}: 範囲選択の塗りと下部バーの集計`, sel.overlay && /合計/.test(sel.bar), sel.bar.slice(0, 80));
      await p.screenshot({ path: `${OUT}/${tag}-2-range.png` });
      // 列のフィルター
      await p.locator('.ssg-header-cell[data-ssg-col-key="status"]').hover();
      await p.locator('.ssg-header-cell[data-ssg-col-key="status"] .ssg-icon-btn').last().click();
      await p.waitForTimeout(400);
      const pop = await p.evaluate(() => { const e = document.querySelector('.ssg-filter-popover, .ssg-menu-panel'); if (!e) return null; const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, bg: getComputedStyle(e).backgroundColor, cls: e.className }; });
      ok(`${tag}: 見出しのメニュー / フィルターが開き、不透明`, !!pop && pop.w > 150 && opaque(pop.bg), JSON.stringify(pop));
      await p.screenshot({ path: `${OUT}/${tag}-3-header-popup.png` });
      await p.keyboard.press('Escape');
      await p.keyboard.press('Escape');
      await p.waitForTimeout(200);
      // 右クリックのメニュー
      const rc = await cell(4, 'category').boundingBox();
      await p.mouse.click(rc.x + 20, rc.y + 10, { button: 'right' });
      await p.waitForTimeout(300);
      const menu = await p.evaluate(() => { const e = document.querySelector('[role="menu"]'); return e ? { items: e.querySelectorAll('[role="menuitem"]').length, bg: getComputedStyle(e).backgroundColor } : null; });
      ok(`${tag}: 右クリックのメニュー`, !!menu && menu.items >= 4 && opaque(menu.bg), JSON.stringify(menu));
      await p.screenshot({ path: `${OUT}/${tag}-4-context.png` });
      await p.keyboard.press('Escape');
      await p.waitForTimeout(200);
      // 選択のエディタ
      await cell(4, 'category').dblclick();
      await p.waitForTimeout(300);
      const selPop = await p.evaluate(() => { const e = document.querySelector('.ssg-select-editor-popover'); return e ? { bg: getComputedStyle(e).backgroundColor, h: e.getBoundingClientRect().height } : null; });
      ok(`${tag}: 選択のエディタの一覧`, !!selPop && opaque(selPop.bg) && selPop.h > 40, JSON.stringify(selPop));
      await p.screenshot({ path: `${OUT}/${tag}-5-select.png` });
      await p.keyboard.press('Escape');
      await p.waitForTimeout(200);
      // 検索
      await cell(1, 'name').click();
      await p.keyboard.press('Control+f');
      await p.waitForTimeout(200);
      await p.keyboard.type('TestItem');
      await p.waitForTimeout(500);
      const find = await p.evaluate(() => { const e = document.querySelector('[class*="find-bar"]'); return e ? { bg: getComputedStyle(e).backgroundColor, marks: document.querySelectorAll('.ssg-find-mark').length } : null; });
      ok(`${tag}: 検索バーと当たりの印`, !!find && opaque(find.bg) && find.marks >= 1, JSON.stringify(find));
      await p.screenshot({ path: `${OUT}/${tag}-6-find.png` });
      await p.keyboard.press('Escape');
      ok(`${tag}: console のエラー・警告なし`, logs.length === 0, logs.join(' | ').slice(0, 300));
      await p.close();
    }
  }
  await b.close();
  console.log(fails === 0 ? 'ALL PASS' : `FAILS ${fails}`);
})();