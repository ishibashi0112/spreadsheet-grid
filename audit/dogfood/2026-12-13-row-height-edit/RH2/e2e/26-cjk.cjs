const { open } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open('/');
  const cell = (k, c) => page.locator(`.ssg-body-row[data-row-key="${k}"] [data-ssg-col-key="${c}"]`).first();
  await cell(2, 'hours').dblclick();
  await page.keyboard.press('Control+a'); await page.keyboard.type('0');
  await page.keyboard.press('Tab'); // summary
  await page.keyboard.press('Control+a'); await page.keyboard.press('Delete');
  await page.keyboard.press('Tab'); // status
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  const res = await page.evaluate(() => {
    const cjk = /[　-〿぀-ヿ一-鿿＀-￯]/;
    const out = [];
    const root = document.querySelector('.ssg-root');
    for (const el of [root, ...root.querySelectorAll('*'), ...document.querySelectorAll('body > div *')]) {
      for (const a of ['aria-label', 'aria-description', 'title', 'data-ssg-tooltip', 'aria-roledescription', 'placeholder', 'aria-keyshortcuts']) {
        const v = el.getAttribute?.(a);
        if (v && cjk.test(v)) out.push(`${el.tagName}.${String(el.className).split(' ')[0]} ${a}=${v.slice(0, 80)}`);
      }
    }
    const strip = document.querySelector('.ssg-row-edit-strip');
    const attrs = strip ? [...strip.attributes].map((a) => `${a.name}=${a.value}`) : null;
    const errs = [...document.querySelectorAll('.ssg-body-cell--row-edit-error')].map((e) => `${e.getAttribute('data-ssg-col-key')} desc=${e.getAttribute('aria-description')} tip=${e.getAttribute('data-ssg-tooltip')}`);
    const msgs = [...document.querySelectorAll('.ssg-row-edit-strip-messages button')].map((b) => b.textContent + ' | ' + (b.getAttribute('aria-label') || ''));
    const live = [...document.querySelectorAll('[aria-live]')].map((e) => `${e.className.split(' ')[0]}: ${e.textContent.slice(0, 120)}`);
    return { out: [...new Set(out)].slice(0, 30), attrs, errs, msgs, live };
  });
  console.log(JSON.stringify(res, null, 1));
  console.log('CONSOLE', consoleMsgs.filter((m) => !m.includes('[HMR]') && !m.includes('React DevTools')).join('\n'));
  await browser.close();
})();
