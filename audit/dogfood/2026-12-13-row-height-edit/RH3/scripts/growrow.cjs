// 行の高さが変わる保存の前後で、上の行・その行・下の行の位置を比べる
const { open } = require('./lib.cjs');
const Q = process.env.Q || 'rowEdit=1';
const R = Number(process.env.R || 500010);
(async () => {
  const { browser, page } = await open(Q, { reducedMotion: 'reduce' });
  const g = (fn, arg) => page.evaluate(fn, arg);
  await g((R) => { const gr = window.__rh3.gridRef.current; gr.setActiveCell({ row: R, col: 4 }, { scrollIntoView: true }); gr.focus(); }, R);
  await page.waitForTimeout(400);
  const pos = () => g((R) => [...document.querySelectorAll('.ssg-body-row[data-pane=center]')].filter((r) => Math.abs(Number(r.getAttribute('data-row-index')) - R) <= 2).sort((a, b) => a.getAttribute('data-row-index') - b.getAttribute('data-row-index')).map((r) => r.getAttribute('data-row-index') + ':' + Math.round(r.getBoundingClientRect().top) + '-' + Math.round(r.getBoundingClientRect().bottom)).join(' '), R);
  const st = () => g(() => Math.round(document.querySelector('.ssg-scroll-container').scrollTop));
  console.log('before', await pos(), 'scrollTop', await st());
  await page.keyboard.press('F2'); await page.keyboard.press('Control+a');
  await page.keyboard.type('とても長い摘要にして行の高さを変える。高さの関数は摘要の文字の数で決まるので、六十文字を超えると百二十ピクセルになるはずです。さらに足す。');
  await page.keyboard.press('Enter'); await page.waitForTimeout(800);
  console.log('after ', await pos(), 'scrollTop', await st(), 'h', await g((R) => window.__rh3.heightOf(R), R));
  await page.keyboard.press('Control+z'); await page.waitForTimeout(800);
  console.log('undo  ', await pos(), 'scrollTop', await st(), 'h', await g((R) => window.__rh3.heightOf(R), R));
  await browser.close();
})();
