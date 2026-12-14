const { open } = require('./lib.cjs');
(async () => {
  const { browser, page, logs } = await open('fail=0');
  await page.getByRole('button', { name: '詳細フィルター' }).click();
  await page.waitForTimeout(500);
  await page.keyboard.press('Enter'); // + 条件
  await page.waitForTimeout(300);
  const info = await page.evaluate(() => {
    const a = document.activeElement;
    const s = document.querySelector('.ssg-advanced-filter');
    return { active: a && a.outerHTML.slice(0, 300), items: s.querySelector('.ssg-advanced-filter-items').outerHTML };
  });
  console.log(JSON.stringify(info, null, 1));
  // まとまりも
  await page.getByRole('button', { name: '+ まとまり' }).click();
  await page.waitForTimeout(300);
  const info2 = await page.evaluate(() => {
    const a = document.activeElement;
    const s = document.querySelector('.ssg-advanced-filter');
    return { active: a && a.outerHTML.slice(0, 300), items: s.querySelector('.ssg-advanced-filter-items').outerHTML };
  });
  console.log(JSON.stringify(info2, null, 1));
  await page.screenshot({ path: '/tmp/dogfood-afp/AF3/shots/af-cond.png' });
  console.log(logs.filter(l=>!l.includes('vite')).join('\n'));
  await browser.close();
})();
