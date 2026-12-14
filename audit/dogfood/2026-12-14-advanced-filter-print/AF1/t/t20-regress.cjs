// plain(新しい props なし)の表で同じ操作をして記録する。node t20-regress.cjs <label>
const fs = require('fs');
const { open, counts, logs, clearLog, active, viewIds } = require('./lib.cjs');
const keyHook = () => { window.__keys = []; document.addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'p') { const rec = {}; window.__keys.push(rec); setTimeout(() => { rec.prevented = e.defaultPrevented; }, 0); } }, true); };
(async () => {
  const label = process.argv[2];
  const out = [];
  const rec = (k, v) => out.push(`${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
  const { browser, page, consoleMsgs } = await open({ query: '?plain=1', init: `(${keyHook.toString()})();` });
  const g = (fn, arg) => page.evaluate(fn, arg);
  const norm = (h) => h.replace(/_r_[0-9a-z]+_/g, 'ID').replace(/\s+style="[^"]*"/g, '');
  await clearLog(page);
  rec('state0', await g(() => window.__af1.grid().getState()));
  // 見出しの欄
  await page.click('[data-ssg-header-filter-key=product] input'); await page.keyboard.type('Mac', { delay: 30 }); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
  await page.click('[data-ssg-header-filter-key=qty] input'); await page.keyboard.type('>=20', { delay: 30 }); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
  rec('after header', { counts: await counts(page), filters: await g(() => window.__af1.grid().getState().filters) });
  // 全体の検索
  await page.click('.ssg-root input[placeholder*=グローバル]'); await page.keyboard.type('Air', { delay: 60 }); await page.waitForTimeout(800);
  rec('after global', { counts: await counts(page) });
  rec('filters logs', (await logs(page, 'filters')).map((l) => l.payload));
  rec('state logs n', (await logs(page, 'state')).length);
  rec('chipbar', await g(() => document.querySelector('.ssg-filter-chip-bar')?.innerText));
  rec('topbar', await g(() => document.querySelector('.ssg-root [aria-haspopup=dialog]')?.textContent));
  // ツールパネルを開く(上部バーの要約)
  await page.click('.ssg-root [aria-haspopup=dialog]'); await page.waitForTimeout(600);
  rec('panel active', await active(page));
  rec('panel rect', await g(() => { const p = document.querySelector('.ssg-toolpanel'); const r = p.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
  rec('panel html', norm(await g(() => document.querySelector('.ssg-toolpanel').outerHTML)));
  await page.screenshot({ path: `../shots/reg-${label}-panel.png` });
  // パネルのすべてクリア
  await clearLog(page);
  await page.click('.ssg-filter-manage-clear-all'); await page.waitForTimeout(400);
  rec('after panel clear', { f: await g(() => window.__af1.grid().getState().filters), active: await active(page), logs: (await logs(page, 'filters')).length });
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  rec('after esc', await active(page));
  // applyState columnFilters だけ
  await clearLog(page);
  await g(() => window.__af1.grid().applyState({ filters: { columnFilters: { region: { kind: 'select', value: '四国' }, product: { kind: 'text', value: 'mac' } } } })); await page.waitForTimeout(400);
  rec('applyState cf', { f: await g(() => window.__af1.grid().getState().filters), counts: await counts(page), logs: (await logs(page, 'filters')).length });
  // チップの ×
  await page.click('.ssg-filter-chip-clear >> nth=0'); await page.waitForTimeout(400);
  rec('after chip x', { f: await g(() => window.__af1.grid().getState().filters), active: await active(page) });
  await page.click('.ssg-filter-chip-bar-clear-all'); await page.waitForTimeout(400);
  rec('after clear all', { f: await g(() => window.__af1.grid().getState().filters), active: await active(page), logs: (await logs(page, 'filters')).length });
  // Ctrl+P
  await page.click('.ssg-body-cell[data-ssg-col-key=branch] >> nth=1');
  await page.keyboard.press('Control+p'); await page.waitForTimeout(500);
  rec('ctrl+p in cell', await g(() => window.__keys));
  // 列メニューから列フィルター(状態)
  await page.hover('.ssg-header-cell:has-text("状態") >> nth=0'); await page.waitForTimeout(200);
  // 最終の DOM
  rec('root html hash', require('crypto').createHash('md5').update(norm(await g(() => document.querySelector('.ssg-root').outerHTML))).digest('hex'));
  fs.writeFileSync(`../shots/reg-${label}-root.html`, norm(await g(() => document.querySelector('.ssg-root').outerHTML)));
  rec('state final', await g(() => window.__af1.grid().getState()));
  rec('console', consoleMsgs);
  fs.writeFileSync(`../shots/reg-${label}.txt`, out.join('\n'));
  console.log(out.join('\n').slice(0, 3000));
  await browser.close();
})();
