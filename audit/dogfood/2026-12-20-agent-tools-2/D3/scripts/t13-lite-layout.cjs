const { open, j } = require('./lib.cjs');
(async () => {
  const { browser, page, exec, h, logs } = await open(process.env.P || '/lite');
  const base = { filters: [], sort: null, search: null, hide: [], show: [], pin: [], order: null };
  console.log(JSON.stringify(await exec('lite_set_view', { ...base, mode: 'refine', pin: [{ column: 'product', side: 'left' }] })));
  let gv = await exec('lite_get_view', {});
  console.log('layout', JSON.stringify(gv.view.columnLayout));
  console.log('header order on screen', await h(() => [...document.querySelectorAll('.ssg-header-cell')].map((e) => e.textContent.trim()).join('|')));
  console.log(JSON.stringify(await exec('lite_set_view', { ...base, mode: 'refine', order: ['qty', 'id'] })));
  gv = await exec('lite_get_view', {});
  console.log('layout', JSON.stringify(gv.view.columnLayout));
  console.log(JSON.stringify(await exec('lite_set_view', { ...base, mode: 'refine', pin: [{ column: 'cost', side: 'left' }] })));
  console.log(JSON.stringify(await exec('lite_set_view', { ...base, mode: 'refine', order: ['cost', 'id'] })));
  console.log(JSON.stringify(await exec('lite_set_view', { ...base, mode: 'refine', order: ['id', 'id'] })));
  console.log(JSON.stringify(await exec('lite_set_view', { ...base, mode: 'refine', pin: [{ column: 'zzz', side: 'right' }] })));
  console.log('LOGS', logs.filter((l) => !l.includes('[HMR]') && !l.includes('React DevTools') && !l.includes('機能セット') && !l.includes('feature set')).join('\n'));
  await browser.close();
})();