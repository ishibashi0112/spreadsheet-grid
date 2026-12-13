// 高さの関数を切り替えたとき・上の行の高さが変わったときに見ている行が動かないか
const { open, checkLayout } = require('./lib.cjs');
const q = process.argv[2] || '';
const target = Number(process.argv[3] || 500000);
(async () => {
  const { browser, page, consoleMsgs } = await open(q, { reducedMotion: 'reduce' });
  await page.evaluate((t) => window.__rh3.gridRef.current.scrollToRow(t, { align: 'start' }), target);
  await page.waitForTimeout(300);
  // 行の中ほどまで少しスクロール(見ている行が途中から見えている状態)
  const box = await page.locator('.ssg-scroll-container').boundingBox();
  await page.mouse.move(box.x + 500, box.y + 300);
  await page.mouse.wheel(0, 5);
  await page.waitForTimeout(300);
  let r = await checkLayout(page, 'before', { byKey: true });
  const describe = (r) => `first=${r.first} firstTop=${r.firstTop} vis=${r.first}..${r.last} issues=${r.issues.length ? JSON.stringify(r.issues.slice(0, 4)) : 0}`;
  console.log('before', describe(r));
  for (const h of (process.env.SEQ || 'sparse,tall,dense').split(',')) {
    const calls0 = await page.evaluate(() => window.__rh3.stats.heightCalls);
    const t0 = Date.now();
    await page.selectOption('[data-opt="h"]', h);
    await page.waitForTimeout(50);
    await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))));
    const ms = Date.now() - t0;
    await page.waitForTimeout(400);
    const calls = await page.evaluate(() => window.__rh3.stats.heightCalls) - calls0;
    r = await checkLayout(page, h, { byKey: true });
    console.log(`switch -> ${h}: ${ms}ms calls=${calls}`, describe(r));
  }
  // 上の行(画面より上)を書き換えて高くする
  const first = r.first;
  for (const [delta, memo] of [[-5, '長い摘要に書き換えます。'.repeat(8)], [-5, '短い'], [-50, '長い摘要に書き換えます。'.repeat(8)]]) {
    const res = await page.evaluate(({ rowKey, memo }) => window.__rh3.gridRef.current.setCellValues([{ rowKey, columnKey: 'memo', value: memo }]), { rowKey: first + delta + 1, memo });
    await page.waitForTimeout(400);
    r = await checkLayout(page, 'edit above', { byKey: true });
    console.log(`setCellValues row ${first + delta} memo len ${memo.length} written=${res.written}`, describe(r));
  }
  // 見えている行の中で書き換え(見えている行の高さが変わる)
  const vis2 = r.first + 2;
  await page.evaluate(({ rowKey }) => window.__rh3.gridRef.current.setCellValues([{ rowKey, columnKey: 'memo', value: 'x'.repeat(80) }]), { rowKey: vis2 + 1 });
  await page.waitForTimeout(400);
  r = await checkLayout(page, 'edit visible', { byKey: true });
  console.log(`setCellValues visible row ${vis2}`, describe(r));
  // Ctrl+Z で戻す
  await page.evaluate(() => window.__rh3.gridRef.current.focus());
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Control+z'); await page.waitForTimeout(250); }
  r = await checkLayout(page, 'after undo x4', { byKey: true });
  console.log('after undo x4', describe(r));
  console.log('console', consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)));
  await browser.close();
})();
