const { open } = require('./lib.cjs');
(async () => {
  for (const v of ['cellmode']) {
    const { browser, page, consoleMsgs } = await open('/variants/' + v);
    await page.waitForTimeout(800);
    console.log('=====', v);
    console.log(consoleMsgs.filter((m) => !m.includes('[HMR]') && !m.includes('React DevTools') && !m.includes('[Fast Refresh]')).join('\n---\n'));
    await browser.close();
  }
})();
