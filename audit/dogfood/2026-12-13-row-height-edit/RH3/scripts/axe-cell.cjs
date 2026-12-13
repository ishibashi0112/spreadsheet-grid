const { open } = require('./lib.cjs');
const fs = require('fs');
const AXE = fs.readFileSync('/tmp/dogfood-rh/RH3/app/node_modules/axe-core/axe.min.js', 'utf8');
(async () => {
  const { browser, page } = await open('n=1000', { reducedMotion: 'reduce' });
  await page.addScriptTag({ content: AXE });
  await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 4, col: 4 }); g.focus(); });
  await page.keyboard.press('F2'); await page.waitForTimeout(300);
  const r = await page.evaluate(async () => (await window.axe.run(document.querySelector('.ssg-root'), { resultTypes: ['violations'] })).violations.map((v) => v.id + ' ' + v.nodes.length + ' ' + v.nodes[0].target.join(' ')));
  console.log(r);
  await browser.close();
})();
