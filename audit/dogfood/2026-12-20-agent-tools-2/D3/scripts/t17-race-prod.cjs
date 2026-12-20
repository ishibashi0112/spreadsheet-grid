const { open } = require('./lib.cjs');
const fs = require('fs');
const init = require('./mock.cjs');
(async () => {
  const { browser, page, h } = await open('/?webmcp=1', { init });
  await page.waitForFunction(() => window.registerResults && window.registerResults.length > 0);
  await h(() => window.abortAgent());
  await page.waitForTimeout(50);
  const before = await h(() => window.__mcp.calls.length);
  // 1 回目を始めて同じ tick で止め、すぐに同じ名前で 2 回目(アンマウント → 再マウントと同じ形)
  const res = await h(async () => {
    const p1 = window.registerAgent();
    window.abortAgent();
    const p2 = window.registerAgent();
    return JSON.stringify(await Promise.all([p1, p2]));
  });
  console.log('results', res);
  console.log('registry', await h(() => JSON.stringify([...window.__mcp.registry.keys()])));
  console.log('calls', await h((b) => JSON.stringify(window.__mcp.calls.slice(b).slice(0, 8)), before));
  await browser.close();
})();