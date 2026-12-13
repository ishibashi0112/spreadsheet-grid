const { open, checkLayout } = require('../scripts/lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open('auto=1', { reducedMotion: 'reduce' });
  const r = await checkLayout(page, 'top');
  console.log('heights', r.vis.map((v) => v.h).join(','), 'issues', JSON.stringify(r.issues));
  console.log(JSON.stringify(consoleMsgs.filter((m) => /auto-height|autoHeight/.test(m.text))));
  await browser.close();
})();
