// 追加(2.12.0 / アクセシビリティ): 引かずに動かす操作(案 A)の実ブラウザでの確かめ。
//   - 列: 列メニューの「左へ移動」「右へ移動」と Alt+Shift+← / →(アクティブセルは列に付いていく・読み上げの文・端では動かない)
//   - 列のグループ: メニューの「{グループ} を左へ / 右へ移動」
//   - 幅: 列メニューの「列の幅…」(↑↓・− ＋・打つ・Enter・Escape で元の幅・押すだけの操作)
import { open, check, summary, waitIdle, unexpectedPageErrors, header, FRAMEWORK, OUT } from './pw.mjs';

const only = process.env.ONLY;
const section = async (name, run) => {
  if (only === undefined || only === name) {
    await run();
  }
};

const announced = (page) => page.evaluate(() => document.querySelector('[data-ssg-announcer]')?.textContent?.replace(/\u00a0/g, '') ?? null);
const headerKeys = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.ssg-header-cell[data-ssg-col-key]')]
      .map((el) => [el.getBoundingClientRect().x, el.dataset.ssgColKey])
      .sort((a, b) => a[0] - b[0])
      .map(([, key]) => key),
  );
const headerWidth = (page, key) =>
  page.evaluate((k) => Math.round(document.querySelector(`.ssg-header-cell[data-ssg-col-key="${k}"]`).getBoundingClientRect().width), key);
const activeKey = (page) =>
  page.evaluate(() => {
    const id = document.activeElement?.getAttribute('aria-activedescendant');
    return (id && document.getElementById(id)?.getAttribute('data-ssg-col-key')) ?? id ?? null;
  });
const menuItem = (page, name) => page.locator('.ssg-menu-panel [role="menuitem"]', { hasText: name });

const openMenu = async (page, key) => {
  await header(page, key).hover();
  await header(page, key).locator('.ssg-icon-btn').click();
  await page.waitForSelector('.ssg-menu-panel');
};
const errorsOf = (label, pageErrors) =>
  check(`${label}: ページのエラーなし`, unexpectedPageErrors(pageErrors).length === 0, pageErrors);

await section('columns', async () => {
  const { page, close, pageErrors } = await open('basic', { viewport: { width: 1100, height: 640 } });
  await waitIdle(page, 400);
  const before = await headerKeys(page);
  const key = before[3];
  await openMenu(page, key);
  await page.screenshot({ path: `${OUT}/keyboard-moves-menu-${FRAMEWORK}.png` });
  const right = menuItem(page, '右へ移動').first();
  check('メニューにショートカットの文字', (await right.textContent()).includes('Alt+Shift+→'), await right.textContent());
  check('aria-keyshortcuts', (await right.getAttribute('aria-keyshortcuts')) === 'Alt+Shift+ArrowRight', await right.getAttribute('aria-keyshortcuts'));
  await right.click();
  await waitIdle(page, 200);
  const after = await headerKeys(page);
  check('押すだけで右へ 1 つ動く', after.indexOf(key) === before.indexOf(key) + 1, { before, after });
  check('読み上げの文', /を \d+ 列目へ動かしました$/.test((await announced(page)) ?? ''), await announced(page));
  check('メニューは閉じる', (await page.locator('.ssg-menu-panel').count()) === 0);

  // キーで動かす(アクティブセルは列に付いていく)。
  await page.locator(`.ssg-body-cell[data-ssg-col-key="${key}"]`).first().click();
  await page.keyboard.press('Alt+Shift+ArrowLeft');
  await waitIdle(page, 200);
  check('Alt+Shift+← で戻る', (await headerKeys(page)).join() === before.join(), await headerKeys(page));
  check('アクティブセルは列に付いていく', (await activeKey(page)) === key, await activeKey(page));
  // 端まで動かし続ける: 見えている所に残り、端で「動かせません」。
  let last = '';
  for (let i = 0; i < 20; i += 1) {
    await page.keyboard.press('Alt+Shift+ArrowRight');
    await waitIdle(page, 60);
    last = (await announced(page)) ?? '';
    if (last.includes('動かせません')) break;
  }
  check('端で「これより先へは動かせません」', last === 'これより先へは動かせません', last);
  const inView = await page.evaluate((k) => {
    const cell = [...document.querySelectorAll('.ssg-body-cell')].find((el) => el.dataset.ssgColKey === k);
    const box = document.querySelector('.ssg-scroll-container').getBoundingClientRect();
    const r = cell?.getBoundingClientRect();
    return r === undefined ? null : [Math.round(r.left - box.left), Math.round(box.right - r.right)];
  }, key);
  check('動かした列は見えている所に残る', inView !== null && inView[0] >= 0 && inView[1] >= -1, inView);
  errorsOf('列', pageErrors);
  await close();
});

await section('groups', async () => {
  const { page, close, pageErrors } = await open('groups', { viewport: { width: 1300, height: 640 } });
  await waitIdle(page, 400);
  const before = await headerKeys(page);
  await openMenu(page, 'qty');
  const texts = await page.locator('.ssg-menu-panel [role="menuitem"]').allTextContents();
  console.log(texts);
  await page.screenshot({ path: `${OUT}/keyboard-moves-groups-${FRAMEWORK}.png` });
  await menuItem(page, /売上 を右へ移動/).click();
  await waitIdle(page, 200);
  const after = await headerKeys(page);
  check('グループごと右へ動く', after.indexOf('qty') > before.indexOf('qty') && after.indexOf('price') === after.indexOf('qty') + 1, after);
  check('グループの読み上げ', /^売上 を \d+ 列目へ/.test((await announced(page)) ?? ''), await announced(page));
  errorsOf('グループ', pageErrors);
  await close();
});

await section('width', async () => {
  const { page, close, pageErrors } = await open('basic', { viewport: { width: 1100, height: 640 } });
  await waitIdle(page, 400);
  const key = (await headerKeys(page))[2];
  const start = await headerWidth(page, key);
  const openWidth = async () => {
    await openMenu(page, key);
    await menuItem(page, '列の幅…').click();
    await page.waitForSelector('.ssg-menu-width');
    await waitIdle(page, 100);
  };
  await openWidth();
  await page.screenshot({ path: `${OUT}/keyboard-moves-width-${FRAMEWORK}.png` });
  const input = page.locator('.ssg-menu-width input');
  check('役割はダイアログ', (await page.locator('.ssg-menu-panel').getAttribute('role')) === 'dialog');
  check('欄にフォーカス', await input.evaluate((el) => el === document.activeElement));
  check('今の幅が入っている', (await input.inputValue()) === String(start), [await input.inputValue(), start]);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await waitIdle(page, 100);
  check('↑ 2 回で +20px', (await headerWidth(page, key)) === start + 20, await headerWidth(page, key));
  await page.keyboard.press('Escape');
  await waitIdle(page, 150);
  check('Escape で元の幅へ', (await headerWidth(page, key)) === start, await headerWidth(page, key));
  check('Escape で閉じる', (await page.locator('.ssg-menu-panel').count()) === 0);
  await openWidth();
  await page.locator('.ssg-menu-width button').nth(1).click();
  await waitIdle(page, 100);
  check('＋ で +10px', (await headerWidth(page, key)) === start + 10, await headerWidth(page, key));
  check('押した後の読み上げ', ((await page.locator('.ssg-menu-panel [role="status"]').textContent()) ?? '').includes(`${start + 10} ピクセル`));
  await page.locator('.ssg-menu-width button').nth(2).click();
  await waitIdle(page, 150);
  check('決定で閉じて幅は残る', (await page.locator('.ssg-menu-panel').count()) === 0 && (await headerWidth(page, key)) === start + 10);
  await openWidth();
  await page.keyboard.type('200');
  await waitIdle(page, 100);
  check('打った幅がその場で効く', (await headerWidth(page, key)) === 200, await headerWidth(page, key));
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  check('Tab は欄の中を回る', await input.evaluate((el) => el === document.activeElement), await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120)));
  await page.keyboard.press('Enter');
  await waitIdle(page, 150);
  check('Enter で閉じて表へ戻る', (await page.locator('.ssg-menu-panel').count()) === 0 && (await headerWidth(page, key)) === 200);
  check('閉じた後のフォーカスは画面の中', await page.evaluate(() => document.activeElement !== document.body), await page.evaluate(() => document.activeElement?.className));
  errorsOf('幅', pageErrors);
  await close();
});

summary();