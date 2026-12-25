// 追加(2.5.0 / ポップアップの差し替え口の 3 回目): 列の自前のフィルター画面(列の renderFilter / filterValueFormatter /
//   collectFilterOptions)の実ブラウザでの確かめ(`?s=basic&ps=3` に headerFilters。描く中身は main.tsx / solid/main.tsx の
//   harnessFilters、列の割り当ては shared.ts の withCustomFilters)。
//   - すぐ効くチップ(カテゴリ): 枠が中身の幅・最初のボタンへフォーカス・候補・押すと効いて開いたまま・フォーカスが残る・欄とチップの
//     文字・全部外すと条件なし・Escape でフォーカスが戻る・Tab が中を回る。
//   - 打ちかけ(単価): 打っても表は変わらない・Enter で効いて開いたまま・「適用」で閉じる・Escape と外側で捨てる・「クリア」。
//   - <form>(カスタム): Enter は送信 1 回・body の下の部品を押しても閉じない・その中の Escape でも閉じない。
//   - 候補が届くまで undefined(状態): 中身に替わってもフォーカスが画面の中(S3-7)。
//   - 背の高い中身(備考)・狭い画面: 画面の中に収まりスクロールできる。undefined の列(名前): 今の文字の入力欄。
//   - 閉じた後に遅れて読む ctx(S3-1)・消えた列への apply(R3-4)・列を作り直しても入力が続く・口を使わない表に印なし。
//   Solid 版は SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/。スクリーンショットは .out/popup-slots-3-<版>-<ブラウザ>-*.png。
import { open, check, summary, waitIdle, unexpectedPageErrors, events, clearEvents, BROWSER, FRAMEWORK, OUT } from './pw.mjs';

const tag = `${FRAMEWORK}-${BROWSER}`;
const until = async (read, ok, timeout = 2500) => {
  const start = Date.now();
  let value = await read();
  while (!ok(value) && Date.now() - start < timeout) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    value = await read();
  }
  return value;
};
const clickAt = async (page, selector) => {
  const point = await page.evaluate((s) => {
    const element = document.querySelector(s);
    if (!element) return null;
    const r = element.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, selector);
  if (point) await page.mouse.click(point.x, point.y);
  await waitIdle(page, 200);
  return point !== null;
};
const panel = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('.ssg-filter-popover');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const active = document.activeElement;
    return {
      name: el.getAttribute('aria-label'),
      custom: el.className.includes('--custom'),
      rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width },
      inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5,
      scrolls: el.scrollHeight > el.clientHeight + 1,
      sideways: el.scrollWidth > el.clientWidth + 1,
      content: el.querySelector('.hf')?.getBoundingClientRect().width ?? null,
      focusInside: el.contains(active),
      focus: active?.className ?? '',
      focusValue: active?.dataset?.value ?? null,
      pressed: [...el.querySelectorAll('.hf-chip[aria-pressed="true"]')].map((b) => b.dataset.value),
      draft: el.querySelector('.hf-draft')?.textContent ?? null,
    };
  });
const openFilter = async (page, key) => {
  await clickAt(page, `[data-ssg-header-filter-key="${key}"] button`);
  return until(() => panel(page), (p) => p !== null && p.focusInside);
};
const shown = (page) => page.evaluate(() => window.__grid.getRowCounts().shown);
const total = (page) => page.evaluate(() => window.__rows().length);
const filters = (page) => page.evaluate(() => window.__grid.getState().filters.columnFilters);
const fieldText = (page, key) => page.evaluate((k) => document.querySelector(`[data-ssg-header-filter-key="${k}"]`)?.textContent?.trim() ?? null, key);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const start = async (query = '', props = {}, viewport) => {
  const opened = await open('basic', { query: `&ps=3${query}`, ...(viewport ? { viewport } : {}) });
  await opened.page.evaluate((p) => window.__setProps({ headerFilters: true, showFilterChipBar: true, ...p }), props);
  await waitIdle(opened.page, 250);
  return opened;
};
const done = async (name, opened) => {
  const errors = unexpectedPageErrors(opened.pageErrors);
  check(`${name}: ページのエラーなし`, errors.length === 0, errors.slice(0, 3));
  await opened.close();
};

// 1. すぐ効くチップ
{
  const opened = await start();
  const { page } = opened;
  const all = await total(page);
  let p = await openFilter(page, 'category');
  check('チップ: 描いた画面が開き、枠の印と読み上げの名前が付く', p?.custom === true && /カテゴリ/.test(p.name ?? ''), p);
  check('チップ: 枠は中身の幅で画面に収まる', p && p.content === 300 && p.rect.width >= 300 && p.rect.width < 330 && p.inside && !p.sideways, p);
  check('チップ: 開くと最初のボタンへフォーカス', p?.focusValue === 'A', p);
  const chips = await page.evaluate(() => [...document.querySelectorAll('.hf-chip')].map((b) => b.textContent.trim()));
  check('チップ: 候補は列の値から集まる', chips.length === 4, chips);
  await page.screenshot({ path: `${OUT}popup-slots-3-${tag}-chips.png` });
  await clearEvents(page);
  await clickAt(page, '.hf-chip[data-value="B"]');
  p = await panel(page);
  const afterB = await shown(page);
  check('チップ: 押すとすぐ効いて、画面は開いたまま', p && same(p.pressed, ['B']) && afterB > 0 && afterB < all, { p, afterB, all });
  check('チップ: 条件は { kind: custom, value } のまま状態に入る', same((await filters(page)).category, { kind: 'custom', value: ['B'] }), await filters(page));
  const notified = (await events(page, 'onFiltersChange')).length;
  await clickAt(page, '.hf-chip[data-value="A"]');
  // 行数は描き直しの後に変わる。混んだ機械では上の 200ms の後になるので、変わるまで待つ。
  check('チップ: 2 つ目も足せる', (await until(() => shown(page), (count) => count > afterB)) > afterB && same((await panel(page)).pressed, ['A', 'B']), await panel(page));
  check('チップ: 見出しの欄に条件の文字', (await fieldText(page, 'category'))?.includes('B・A'), await fieldText(page, 'category'));
  const barText = await page.evaluate(() => document.querySelector('.ssg-root').textContent.includes('B・A'));
  check('チップ: 件数バーにも条件の文字', barText);
  check('チップ: 通知は押した回数と同じ', notified <= 1 && (await events(page, 'onFiltersChange')).length <= 2, notified);
  await page.evaluate(() => document.querySelector('.hf-chip[data-value="A"]').focus());
  await page.keyboard.press('Space');
  await waitIdle(page, 200);
  p = await panel(page);
  check('チップ: Space で押せて、フォーカスが同じボタンに残る', p && same(p.pressed, ['B']) && p.focusValue === 'A', p);
  await clickAt(page, '.hf-chip[data-value="B"]');
  check('チップ: 全部外すと条件なし', (await shown(page)) === all && same(await filters(page), {}), await filters(page));
  await page.evaluate(() => document.querySelector('.hf-close').focus());
  await page.keyboard.press('Tab');
  await waitIdle(page, 80);
  check('チップ: 最後のボタンの Tab で最初へ回る', (await panel(page))?.focusValue === 'A', await panel(page));
  await page.keyboard.press('Shift+Tab');
  await waitIdle(page, 80);
  check('チップ: 最初のボタンの Shift+Tab で最後へ回る', (await panel(page))?.focus === 'hf-close', await panel(page));
  await clickAt(page, '.hf-close');
  const focused = await until(() => page.evaluate(() => document.activeElement?.closest('.ssg-root') !== null && document.activeElement !== document.body), Boolean);
  check('チップ: ctx.close で閉じ、フォーカスがグリッドへ戻る', (await panel(page)) === null && focused, focused);
  await done('チップ', opened);
}

// 2. 打ちかけ + 「適用」
{
  const opened = await start();
  const { page } = opened;
  const all = await total(page);
  let p = await openFilter(page, 'price');
  check('打ちかけ: 最初の入力欄へフォーカス', p?.focus === 'hf-min' && p.draft === '0-9999', p);
  check('打ちかけ: 「適用」の行も置けて、横にはみ出さない', p && !p.sideways && p.inside, p);
  await page.screenshot({ path: `${OUT}popup-slots-3-${tag}-range.png` });
  await page.keyboard.press('Control+a');
  await page.keyboard.type('500');
  await waitIdle(page, 200);
  p = await panel(page);
  check('打ちかけ: 打つ間はフォーカスが残り、表は変わらない', p?.draft === '500-9999' && p.focus === 'hf-min' && (await shown(page)) === all, { p, shown: await shown(page) });
  await page.keyboard.press('Enter');
  await waitIdle(page, 250);
  const over500 = await shown(page);
  check('打ちかけ: Enter で効いて、画面は開いたまま', (await panel(page)) !== null && over500 > 0 && over500 < all, over500);
  check('打ちかけ: 条件の文字は filterValueFormatter', (await fieldText(page, 'price'))?.includes('500〜9999'), await fieldText(page, 'price'));
  await page.keyboard.press('Control+a');
  await page.keyboard.type('900');
  await page.keyboard.press('Escape');
  await waitIdle(page, 250);
  check('打ちかけ: Escape は打ちかけを捨てて閉じる', (await panel(page)) === null && (await shown(page)) === over500, await shown(page));
  p = await openFilter(page, 'price');
  check('打ちかけ: 開き直すと効いている値から', p?.draft === '500-9999', p);
  await page.keyboard.press('Control+a');
  await page.keyboard.type('900');
  await page.mouse.click(700, 500);
  await waitIdle(page, 250);
  check('打ちかけ: 外側を押すと捨てて閉じる', (await panel(page)) === null && (await shown(page)) === over500, await shown(page));
  await openFilter(page, 'price');
  await page.keyboard.press('Control+a');
  await page.keyboard.type('900');
  const footer = (label) =>
    page.evaluate((text) => {
      const button = [...document.querySelectorAll('.ssg-filter-popover button')].find((b) => b.textContent.trim() === text);
      button?.setAttribute('data-t', text);
      return button !== undefined;
    }, label);
  await footer('適用');
  await clickAt(page, '[data-t="適用"]');
  const over900 = await shown(page);
  check('打ちかけ: 「適用」で効いて閉じる', (await panel(page)) === null && over900 > 0 && over900 < over500, { over500, over900 });
  await openFilter(page, 'price');
  await footer('クリア');
  await clickAt(page, '[data-t="クリア"]');
  check('打ちかけ: 「クリア」で外れて閉じる', (await panel(page)) === null && (await shown(page)) === all, await shown(page));

  // 列の定義を作り直しても、打っている欄は続く。
  await openFilter(page, 'price');
  await page.keyboard.press('Control+a');
  await page.keyboard.type('12');
  await page.evaluate(() => window.__setColumns(window.__columns().map((column) => ({ ...column }))));
  await waitIdle(page, 200);
  await page.keyboard.type('3');
  await waitIdle(page, 200);
  p = await panel(page);
  check('打ちかけ: 列の定義を作り直しても打ち続けられる', p?.draft === '123-9999' && p.focus === 'hf-min', p);

  // 閉じた後・別の列を開いた後に遅れて読む ctx(S3-1)と、消えた列への apply(R3-4)。
  await page.evaluate(() => {
    window.__late = window.__psFilterCtx;
  });
  await page.keyboard.press('Escape');
  await openFilter(page, 'category');
  const late = await page.evaluate(() => {
    try {
      const ctx = window.__late;
      const read = { key: ctx.columnKey, title: ctx.texts.title, value: ctx.value ?? null };
      ctx.close();
      ctx.apply({ min: 500, max: 9999 });
      return read;
    } catch (error) {
      return String(error);
    }
  });
  await waitIdle(page, 250);
  check('遅れた ctx: 例外にならず、開いている別の列の画面は閉じない', late.key === 'price' && (await panel(page))?.name?.includes('カテゴリ'), late);
  check('遅れた ctx: apply は元の列へ効く', same(Object.keys(await filters(page)), ['price']) && (await shown(page)) === over500, await filters(page));
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__setColumns(window.__columns().filter((column) => column.key !== 'price')));
  await waitIdle(page, 200);
  const before = await filters(page);
  await page.evaluate(() => window.__late.apply({ min: 1, max: 2 }));
  await waitIdle(page, 200);
  check('遅れた ctx: 無くなった列への apply は何もしない', same(await filters(page), before), { before, after: await filters(page) });
  await done('打ちかけ', opened);
}

// 3. <form> と body の下の部品
{
  const opened = await start();
  const { page } = opened;
  await page.evaluate(() => {
    const key = 'custom';
    window.__setColumns(window.__columns().map((column) => (column.key === key ? { ...column, pinned: 'left' } : column)));
  });
  await waitIdle(page, 250);
  let p = await openFilter(page, 'custom');
  check('form: 入力欄へフォーカス', p?.focus === 'hf-text', p);
  await clickAt(page, '.hf-pick');
  p = await panel(page);
  const picked = await page.evaluate(() => document.querySelector('.hf-text')?.value);
  check('form: body の下の部品を押しても閉じず、打ちかけに入る', p !== null && picked === '3', { p, picked });
  await page.evaluate(() => document.querySelector('.hf-pick').focus());
  await page.keyboard.press('Escape');
  await waitIdle(page, 200);
  check('form: body の下の部品の中の Escape では閉じない', (await panel(page)) !== null);
  await clearEvents(page);
  await page.evaluate(() => document.querySelector('.hf-text').focus());
  await page.keyboard.press('Enter');
  await waitIdle(page, 250);
  const submits = await events(page, 'filterSubmit');
  check('form: Enter は form の送信 1 回で効いて閉じる', submits.length === 1 && (await panel(page)) === null, submits);
  check('form: 条件が入る', same((await filters(page)).custom, { kind: 'custom', value: '3' }), await filters(page));
  check('form: 閉じると外の部品も片付く', await page.evaluate(() => document.querySelector('.hf-outside') === null));
  await done('form', opened);
}

// 4. 候補が届くまで undefined・背の高い中身・undefined の列
{
  const opened = await start();
  const { page } = opened;
  const p = await openFilter(page, 'status');
  const ready = await until(() => panel(page), (now) => now?.custom === true);
  check('候補待ち: 届くと描いた中身に替わり、フォーカスは画面の中', p !== null && ready?.custom === true && ready.focusInside, { p, ready });
  await clickAt(page, '.hf-one');
  check('候補待ち: 押すと効く', (await shown(page)) < (await total(page)) && same(Object.keys(await filters(page)), ['status']), await filters(page));
  await page.keyboard.press('Escape');
  await waitIdle(page, 200);

  const name = await openFilter(page, 'name');
  const width = await page.evaluate(() => document.querySelector('.ssg-filter-popover')?.style.width);
  check('undefined の列: 今の文字の入力欄のまま(枠の印なし・240px)', name && !name.custom && width === '240px', { name, width });
  await page.keyboard.type('item-00000');
  await page.keyboard.press('Enter');
  await waitIdle(page, 250);
  check('undefined の列: 打って Enter で効く', (await filters(page)).name?.value === 'item-00000', await filters(page));
  await page.keyboard.press('Escape');
  await done('候補待ち', opened);
}
{
  const opened = await start('', {}, { width: 500, height: 500 });
  const { page } = opened;
  await page.evaluate(() => {
    window.__setColumns(window.__columns().filter((column) => ['note', 'price'].includes(column.key)).map((column) => ({ ...column, width: 150, flex: undefined })));
  });
  await waitIdle(page, 300);
  let p = await openFilter(page, 'note');
  check('背の高い中身: 画面の中に収まり、縦にスクロールできる', p?.custom && p.inside && p.scrolls, p);
  await page.keyboard.press('Escape');
  await waitIdle(page, 200);
  p = await openFilter(page, 'price');
  check('狭い画面: 420px の中身も画面の中に収まる', p?.custom && p.inside, p);
  await page.screenshot({ path: `${OUT}popup-slots-3-${tag}-narrow.png` });
  await done('狭い画面', opened);
}

// 5. 口を使わない表
{
  const opened = await open('basic', {});
  const { page } = opened;
  await page.evaluate(() => window.__setProps({ headerFilters: true }));
  await waitIdle(page, 250);
  const p = await openFilter(page, 'category');
  check('口を使わない表: 枠の印(--custom)なし', p !== null && !p.custom, p);
  await done('口を使わない表', opened);
}

summary();