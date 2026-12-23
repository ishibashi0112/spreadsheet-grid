const { open, ok, done } = require('./lib.cjs');
(async () => {
  const g = await open(); const { page } = g;
  const st = () => page.evaluate(() => [document.activeElement.tagName, document.activeElement.value, JSON.stringify(window.__app.grid.current.getSelection?.()), JSON.stringify(window.__app.grid.current.getActiveCell())]);
  for (const [col, text] of [['customer', '山手電機'], ['title', 'まとめて'], ['owner', '伊藤'], ['qty', '7'], ['due', '2027/1/2'], ['status', '']]) {
    await g.range('D-0001', col, 'D-0004', col); console.log(col, await st());
    if (text) await page.keyboard.type(text); else { await g.key('F2'); await g.key('ArrowDown'); }
    await g.wait(300); console.log('  打った後', await st()); await g.key('Control+Enter'); await g.wait(300);
    console.log('  結果', JSON.stringify((await g.rows()).slice(0, 5).map((r) => r[col]?.name ?? r[col])), await st()); await g.key('Escape');
  }
  await done(g);
})();
