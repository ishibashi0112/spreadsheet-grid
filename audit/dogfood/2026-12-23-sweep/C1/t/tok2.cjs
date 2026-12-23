const { open, done } = require('./lib.cjs');
(async () => {
  const g = await open(); const { page } = g;
  await page.locator('label', { hasText: '日だけ自前' }).click();
  const info = (sel) => page.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return sel + ' none'; const c = getComputedStyle(e); return [e.className, 'bg', c.backgroundColor, 'color', c.color, 'strong', c.getPropertyValue('--ssg-accent-strong'), c.getPropertyValue('--ssg-accent')]; }, sel);
  await g.focus('D-0004', 'owner'); await g.key('F2'); await g.wait(500);
  console.log(await info('.ssg-select-editor-option[aria-selected=true]'), await page.evaluate(()=>getComputedStyle(document.querySelector('.ssg-root')).getPropertyValue('--ssg-accent-strong')));
  await g.key('Escape');
  await g.focus('D-0004', 'due'); await g.key('F2'); await g.wait(500);
  console.log(await info('.closed-dot'), await page.evaluate(()=>[...document.querySelectorAll('button[aria-pressed=true]')].map(e=>[e.className,getComputedStyle(e).backgroundColor])));
  await done(g);
})();
