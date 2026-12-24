const { open, done } = require('./lib.cjs');
(async () => {
  const g = await open(); const { page } = g;
  const probe = (sel) => page.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const c = getComputedStyle(e); return [e.className, c.getPropertyValue('--ssg-accent'), e.getAttribute('style')?.slice(0, 300)]; }, sel);
  console.log('root', await probe('.ssg-root'));
  await g.focus('D-0004', 'owner'); await g.key('F2'); await g.wait(500);
  console.log(await page.evaluate(() => { let e = document.querySelector('.my-option'); const out = []; while (e && e !== document.body) { out.push([e.className, getComputedStyle(e).getPropertyValue('--ssg-accent'), e.getAttribute('style')?.slice(0, 200)]); e = e.parentElement; } return out; }));
  await g.key('Escape');
  await g.focus('D-0001', 'customer'); await g.key('Alt+ArrowDown'); await g.wait(400);
  console.log(await page.evaluate(() => { let e = document.querySelector('.my-menu'); const out = []; while (e && e !== document.body) { out.push([e.className, getComputedStyle(e).getPropertyValue('--ssg-accent'), e.getAttribute('style')?.slice(0, 200)]); e = e.parentElement; } return out; }));
  await done(g);
})();
