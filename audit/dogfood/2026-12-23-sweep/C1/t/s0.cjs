const { open, done } = require('./lib.cjs');
(async () => {
  const g = await open();
  await g.shot('s0');
  const html = await g.page.evaluate(() => document.querySelector('.ssg-body-row')?.outerHTML.slice(0, 1500));
  console.log(html);
  await done(g);
})();
