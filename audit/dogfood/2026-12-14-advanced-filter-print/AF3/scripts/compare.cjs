// 新しい props を書かない表(plain)を 1.20.0 と比べる
const fs = require('fs');
const { open } = require('./lib.cjs');
const AXE = fs.readFileSync('/tmp/dogfood-afp/AF3/app/node_modules/axe-core/axe.min.js', 'utf8');
const label = process.argv[2];
(async () => {
  const out = {};
  const { browser, page, logs } = await open('plain&fail=0&rows=20000&headerFilters&columnGroups');
  const f = () => page.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName}.${String(a.className).split(' ')[0]}[${a.getAttribute('aria-label') || ''}]` : null; });
  out.dom = await page.evaluate(() => {
    const root = document.querySelector('.ssg-root');
    const norm = (h) => h.replace(/:r[0-9a-z]+:/g, ':r:').replace(/style="[^"]*"/g, '');
    return {
      elements: root.querySelectorAll('*').length,
      rootAttrs: [...root.attributes].map((a) => a.name + '=' + a.value.replace(/:r[0-9a-z]+:/g, ':r:')).join(' '),
      top: document.querySelector('.ssg-bar--top')?.textContent,
      bottom: document.querySelector('.ssg-bar--bottom')?.textContent,
      headerHtmlLen: norm(document.querySelector('[role=rowgroup]')?.outerHTML || '').length,
      firstRow: [...document.querySelectorAll('[role=row][aria-rowindex]')].slice(0, 3).map((r) => r.getAttribute('aria-rowindex') + ':' + r.textContent).join(' / '),
      classes: [...new Set([...root.querySelectorAll('*')].flatMap((e) => String(e.className).split(' ').filter((c) => c.startsWith('ssg-'))))].sort().join(' '),
    };
  });
  out.state = await page.evaluate(() => JSON.stringify(window.__af3.grid.getState()));
  // 全体の検索 + 見出しの欄 → チップバーのすべてクリア
  await page.locator('.ssg-bar-input').click();
  await page.keyboard.type('山田', { delay: 20 });
  await page.waitForTimeout(600);
  const hf = page.locator('[data-ssg-header-filter-key="memo"] input').first();
  await hf.click();
  await page.keyboard.type('出張');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
  out.withFilters = await page.evaluate(() => ({ shown: window.__af3.grid.getRowCounts().shown, top: document.querySelector('.ssg-bar--top')?.textContent, chips: [...document.querySelectorAll('.ssg-filter-chip')].map((c) => c.textContent) }));
  await page.locator('.ssg-filter-chip-bar-clear-all').focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  out.afterChipBarClearAll = { focus: await f(), global: await page.locator('.ssg-bar-input').inputValue(), state: await page.evaluate(() => JSON.stringify(window.__af3.grid.getState().filters)), shown: await page.evaluate(() => window.__af3.grid.getRowCounts().shown) };
  // 列のチップの ×
  await hf.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('出張');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
  await page.locator('.ssg-filter-chip .ssg-filter-chip-clear').first().focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  out.afterChipX = await f();
  // 列メニュー
  await page.locator('.ssg-body-cell').nth(3).click();
  await page.keyboard.press('Alt+ArrowDown');
  await page.waitForTimeout(500);
  out.columnMenu = await page.evaluate(() => [...document.querySelectorAll('[role=menu] [role^=menuitem]')].map((e) => e.textContent.trim()).join(' | '));
  const manage = page.locator('[role=menu] [role^=menuitem]', { hasText: 'フィルターを管理' });
  if (await manage.count()) {
    await manage.first().focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(800);
    out.panelText = await page.evaluate(() => document.querySelector('.ssg-tool-panel, [role=dialog]')?.textContent?.slice(0, 400));
    await page.addScriptTag({ content: AXE });
    out.axePanel = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map((v) => v.id + ':' + v.nodes.length + ':' + v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(',')));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }
  // Ctrl+P(printShortcut を書かない表)
  await page.evaluate(() => { window.__kp = []; window.addEventListener('keydown', (e) => { if (e.key === 'p') window.__kp.push(e.defaultPrevented); }); window.__ifr = 0; new MutationObserver((m) => m.forEach((r) => r.addedNodes.forEach((n) => { if (n.tagName === 'IFRAME') window.__ifr++; }))).observe(document.body, { childList: true }); });
  await page.locator('.ssg-body-cell').nth(5).click();
  await page.keyboard.press('Control+p');
  await page.waitForTimeout(500);
  out.ctrlP = await page.evaluate(() => ({ prevented: window.__kp, iframes: window.__ifr }));
  out.logs = logs.filter((l) => !l.includes('DevTools'));
  fs.writeFileSync(`/tmp/dogfood-afp/AF3/compare-${label}.json`, JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1).slice(0, 4000));
  await browser.close();
})();
