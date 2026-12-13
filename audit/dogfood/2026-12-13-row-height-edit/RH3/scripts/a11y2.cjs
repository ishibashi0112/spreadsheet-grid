const { open } = require('./lib.cjs');
(async () => {
  const { browser, page } = await open('rowEdit=1&n=1000', { reducedMotion: 'reduce' });
  await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 4, col: 4 }); g.focus(); });
  await page.keyboard.press('F2'); await page.keyboard.press('Control+a'); await page.keyboard.press('Backspace');
  await page.keyboard.press('Tab'); await page.keyboard.press('Control+a'); await page.keyboard.type('0');
  await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  console.log(await page.evaluate(() => {
    const c = document.querySelector('.ssg-body-cell--row-edit-error[data-ssg-col-key=amount]');
    const attrs = [...c.attributes].map((a) => a.name + '=' + a.value).join(' ');
    const sc = document.querySelector('.ssg-scroll-container');
    const strip = document.querySelector('.ssg-row-edit-strip');
    const chain = []; let p = strip.parentElement; while (p && chain.length < 6) { chain.push(p.className.split(' ')[0] + '[role=' + p.getAttribute('role') + ']'); p = p.parentElement; }
    const ed = document.activeElement; const edAttrs = [...ed.attributes].map((a) => a.name + '=' + a.value.slice(0, 60)).join(' ');
    const shell = document.querySelector('.ssg-shell');
    return { cellAttrs: attrs, scRole: sc.getAttribute('role'), stripParents: chain, editorAttrs: edAttrs, shellAd: shell.getAttribute('aria-activedescendant'), adEl: document.getElementById(shell.getAttribute('aria-activedescendant'))?.getAttribute('data-ssg-col-key') };
  }));
  // メモ欄(memo)を直して金額の欄にフォーカスがあるときの読み上げ
  await browser.close();
})();
