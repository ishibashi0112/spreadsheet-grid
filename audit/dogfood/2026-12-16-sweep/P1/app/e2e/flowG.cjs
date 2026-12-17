// 列のグループのある表の選んだ範囲の印刷
const { open, shot, cellBox } = require('./lib.cjs');
const fs = require('fs');
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await page.addInitScript(() => {
    if (window !== window.top) return;
    window.__prints = [];
    new MutationObserver((ms) => {
      for (const m of ms) for (const n of m.addedNodes) {
        if (n.tagName === 'IFRAME') {
          const grab = () => { try { const d = n.contentDocument; if (d && d.body && d.body.innerHTML.length > 50) window.__prints.push(d.documentElement.outerHTML); } catch (e) { window.__prints.push('ERR ' + e.message); } };
          n.addEventListener('load', grab);
          setTimeout(grab, 300);
        }
      }
    }).observe(document, { childList: true, subtree: true });
  });
  await page.reload(); await page.locator('.ssg-root').first().waitFor(); await page.waitForTimeout(500);
  const a = await cellBox(page, 'L000002', 'customer');
  const b = await cellBox(page, 'L000005', 'qty');
  await page.mouse.move(a.x + 10, a.y + 10); await page.mouse.down();
  await page.mouse.move(b.x + 10, b.y + 10, { steps: 6 }); await page.mouse.up();
  console.log('sel', JSON.stringify(await page.evaluate(() => window.__app.main().getSelectionRanges())));
  await page.locator('[data-testid="orders-main"]').getByRole('button', { name: '選んだ範囲を印刷' }).click();
  await page.waitForTimeout(2500);
  const prints = await page.evaluate(() => window.__prints);
  console.log('prints', prints.length, JSON.stringify(await page.evaluate(() => window.__logs.slice(-2))));
  if (prints[0]) {
    fs.writeFileSync('/tmp/dogfood/P1/print-selection.html', prints[prints.length - 1]);
    const p = prints[prints.length - 1];
    const thead = (p.match(/<thead[\s\S]*?<\/thead>/) || ['none'])[0];
    console.log(thead.replace(/style="[^"]*"/g, '').slice(0, 3000));
    const firstRow = (p.match(/<tbody[\s\S]*?<\/tr>/) || ['none'])[0];
    console.log(firstRow.replace(/style="[^"]*"/g, '').slice(0, 1500));
  }
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
