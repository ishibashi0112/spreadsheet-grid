const { open, checkLayout } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open(process.argv[2] || 'page=1', { reducedMotion: 'reduce' });
  const pi = async () => page.evaluate(() => JSON.stringify(window.__rh3.gridRef.current.getPageInfo()));
  console.log('init', await pi(), 'calls', await page.evaluate(() => window.__rh3.stats.heightCalls));
  for (const [t, align] of [[500000, 'start'], [500050, 'end'], [999999, 'start'], [150, 'center']]) {
    await page.evaluate(({ t, align }) => window.__rh3.gridRef.current.scrollToRow(t, { align }), { t, align });
    await page.waitForTimeout(500);
    const r = await checkLayout(page, `scrollToRow ${t}`, { byKey: true });
    const first = r.vis[0], last = r.vis[r.vis.length - 1];
    const tgt = r.vis.find((v) => v.aria === t + 2);
    console.log(t, align, await pi(), `vis idx ${first.idx}..${last.idx} aria ${first.aria}..${last.aria} key ${first.key}..${last.key}`, tgt ? `target top-hb=${(tgt.top - r.headerBottom).toFixed(1)} bb=${(r.bodyBottom - tgt.bottom).toFixed(1)}` : 'TARGET NOT VISIBLE', r.issues, 'calls', await page.evaluate(() => window.__rh3.stats.heightCalls));
  }
  // ページを替えるボタンを押す
  const next = page.getByRole('button', { name: /次のページ|次へ/ }).first();
  console.log('next button count', await page.getByRole('button', { name: /次/ }).count());
  await page.screenshot({ path: '/tmp/dogfood-rh/RH3/shots/page.png' });
  console.log(consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)));
  await browser.close();
})();
