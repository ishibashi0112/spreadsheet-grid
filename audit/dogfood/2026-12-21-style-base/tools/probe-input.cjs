const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  for (const [name, url] of [['D1', 'http://127.0.0.1:4361/?dark=1'], ['D3', 'http://127.0.0.1:4363/?dark=1'], ['D2', 'http://127.0.0.1:4362/?dark=1']]) {
    const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
    await p.goto(url); await p.waitForSelector('.ssg-bar-input');
    if (!(await p.evaluate(() => document.documentElement.classList.contains('dark')))) {
      await p.evaluate(() => document.documentElement.classList.add('dark'));
    }
    await p.waitForTimeout(300);
    const r = await p.evaluate(() => {
      const i = document.querySelector('.ssg-bar-input');
      const cs = getComputedStyle(i);
      const g = document.querySelector('.ssg-bar--top') || i.closest('.ssg-bar-container');
      return { color: cs.color, fill: cs.webkitTextFillColor, caret: cs.caretColor, bg: getComputedStyle(i.closest('.ssg-bar-input-group')).backgroundColor, bar: g && getComputedStyle(g).backgroundColor, rootColor: getComputedStyle(document.querySelector('.ssg-root')).color };
    });
    console.log(name, JSON.stringify(r));
    await p.close();
  }
  await b.close();
})();