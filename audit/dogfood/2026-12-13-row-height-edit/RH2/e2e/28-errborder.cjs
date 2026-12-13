const { open } = require('./lib.cjs');
async function inspect(page, label, shot) {
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => {
    const ed = document.querySelector('.ssg-cell-editor-input');
    const host = ed?.closest('[class*="editor"]');
    const cs = ed ? getComputedStyle(ed) : null;
    const hcs = host ? getComputedStyle(host) : null;
    const strip = document.querySelector('.ssg-row-edit-strip');
    const others = [...document.querySelectorAll('body *')].filter((e) => e.children.length === 0 && /Enter hours greater than 0/.test(e.textContent) && !strip?.contains(e)).map((e) => { const r = e.getBoundingClientRect(); const sr = strip?.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return `${e.className} [${Math.round(r.top)}-${Math.round(r.bottom)}] covered=${top && !e.contains(top) ? String(top.className).split(' ')[0] : 'no'}`; });
    return { edBorder: cs && cs.borderColor + ' ' + cs.outline + ' ' + cs.boxShadow, hostCls: host?.className, hostBorder: hcs && hcs.borderColor + ' ' + hcs.boxShadow, bubbles: others, edInvalid: ed?.getAttribute('aria-invalid') };
  });
  console.log(label, JSON.stringify(r));
  if (shot) await page.screenshot({ path: shot });
}
(async () => {
  for (const mode of (process.env.MODES || 'desk-enter,desk-click,mobile-tap,mobile-enter').split(',')) {
    const mobile = mode.startsWith('mobile');
    const { browser, page } = await open('/', { mobile });
    const cell = page.locator('.ssg-body-row[data-row-key="2"] [data-ssg-col-key="hours"]').first();
    if (mobile) { const d = page.locator('.ssg-body-row[data-row-key="2"] [data-ssg-col-key="date"]').first(); const b = await d.boundingBox(); await page.touchscreen.tap(b.x + 20, b.y + 10); await page.waitForTimeout(60); await page.touchscreen.tap(b.x + 20, b.y + 10); await page.waitForTimeout(300); for (let i = 0; i < 3; i++) await page.keyboard.press('Tab'); }
    else await cell.dblclick();
    await page.waitForTimeout(300);
    await page.keyboard.press('Control+a'); await page.keyboard.type('0');
    if (mode.endsWith('enter')) await page.keyboard.press('Enter');
    else if (mode === 'desk-click') await page.locator('[data-ssg-row-edit-button=save]').click();
    else { const b = await page.locator('[data-ssg-row-edit-button=save]').boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); }
    await inspect(page, mode, `e2e/shots/28-${mode}.png`);
    if (mode === 'desk-click') {
      // 直してから: 5 に直すと赤い枠は消えるか / もう一度 Enter で
      await page.keyboard.press('Control+a'); await page.keyboard.type('0');
      await page.keyboard.press('Enter');
      await inspect(page, 'desk-click then Enter', null);
    }
    await browser.close();
  }
})();
