const { open } = require('./lib-pw.cjs');
const { cell, findRow, grid, filterLogs } = require('./helpers.cjs');
(async () => {
  const base = process.argv[2] ?? 'http://localhost:3502';
  const { browser, page, logs } = await open(base + '/');
  await page.locator('.ssg-body-row').first().waitFor();
  await page.waitForTimeout(800);
  const k = await page.evaluate(() => window.__rows.find((r) => r.wbs === '1.1.2').id);
  console.log('before', JSON.stringify(await findRow(page, k)));
  // date: 打って Enter
  await cell(page, k, 'start').click();
  await page.keyboard.type('3/15');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'shots/07-calendar.png' });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  console.log('start', (await findRow(page, k)).start);
  // date: カレンダーで日を押す
  await cell(page, k, 'start').dblclick();
  await page.waitForTimeout(500);
  const days = page.locator('[role="gridcell"] button, .ssg-calendar button, [class*="calendar"] button');
  console.log('calendar buttons', await days.count());
  const day20 = page.getByRole('button', { name: /20/ }).first();
  const calHtml = await page.locator('[class*="calendar"]').first().evaluate((e) => e.outerHTML.slice(0, 600)).catch(() => 'no calendar');
  console.log(calHtml);
  await page.keyboard.press('Escape');
  // datetime: 時刻だけ打つ
  await cell(page, k, 'due').click();
  await page.keyboard.type('15:45');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  console.log('due', (await findRow(page, k)).due);
  // datetime: 日付だけ → defaultTime 18:00
  await cell(page, k, 'due').click();
  await page.keyboard.type('4/1');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  console.log('due2', (await findRow(page, k)).due);
  // tags: 複数選択
  await cell(page, k, 'tags').click();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'shots/07-tags.png' });
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  console.log('tags', JSON.stringify((await findRow(page, k)).tags), 'cell', await cell(page, k, 'tags').innerText());
  // コピーして貼る(tags の文字)
  await cell(page, k, 'tags').click();
  await page.keyboard.press('Control+c');
  await page.waitForTimeout(200);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  console.log('clip', JSON.stringify(clip));
  // 状態の列: 'Done' を貼り付け(label か value か)
  await page.evaluate(() => navigator.clipboard.writeText('Done'));
  await cell(page, k, 'status').click();
  await page.keyboard.press('Control+v');
  await page.waitForTimeout(300);
  console.log('status after paste "Done"', (await findRow(page, k)).status);
  console.log('changes', JSON.stringify(await grid(page, (g) => g.getChanges().rows.map((r) => r.columnKeys))));
  console.log(filterLogs(logs).join('\n---\n'));
  await browser.close();
})();
