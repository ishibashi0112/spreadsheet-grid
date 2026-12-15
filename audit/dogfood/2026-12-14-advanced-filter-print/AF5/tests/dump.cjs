const L = require('./lib.cjs');
(async () => {
  const { browser, page } = await L.open('http://127.0.0.1:5815/?fail=0');
  await page.waitForSelector('.ssg-root', { timeout: 20000 });
  await L.sleep(400);
  await page.click('[data-test=sample]');
  await page.click('[data-test=open-af]');
  await L.sleep(600);
  console.log(await page.evaluate(() => { const s = document.querySelector('.ssg-advanced-filter'); let p = s; for (let i = 0; i < 6 && p.parentElement && !p.matches("[role=dialog]"); i++) p = p.parentElement; return p.outerHTML.replace(/<section class="ssg-advanced-filter"[\s\S]*<\/section>/, '[AF]').slice(0, 2500); }));
  console.log('----chipbar');
  console.log(await page.evaluate(() => { const c = [...document.querySelectorAll('.ssg-root [class*=chip]')].map((e) => e.className); return [...new Set(c)].join('\n'); }));
  console.log(await page.evaluate(() => document.querySelector('[class*=filter-chip-bar], [class*=chipbar], [class*=chip-bar]')?.outerHTML.slice(0, 2000)));
  await browser.close();
})();
