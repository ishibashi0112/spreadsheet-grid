// 追加(2.8.0): 性能の改善(docs/audits/2026-12-23-sweep/ の PF-01 / PF-02)と R2-02 の、実ブラウザでの確かめ。
//   - R2-02 描く口(renderCalendar / renderCalendarDay / renderOption)が undefined を返すと、口を書かない表と同じ中身・同じ大きさで出る。
//   - PF-02 行グループの表で行の値だけが変わったとき、変わったグループだけを数え直した表示が、最初から数え直した表示と同じ。
//   - PF-01 編集・元に戻す・やり直すを続けても、値が 1 つずつ戻る(履歴を手の空いたときに小さくした後も)。
//   Solid 版は SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/。
import { open, check, summary, waitIdle, unexpectedPageErrors, cell } from './pw.mjs';

const until = async (read, ok, timeout = 2500) => {
  const start = Date.now();
  let value = await read();
  while (!ok(value) && Date.now() - start < timeout) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    value = await read();
  }
  return value;
};

// ───────────────────────── R2-02 描く口の undefined ─────────────────────────
{
  const { page, pageErrors, close } = await open('basic', { query: 'ed=1&n=40', viewport: { width: 1700, height: 900 } });
  await waitIdle(page, 300);
  const popup = () =>
    page.evaluate(() => {
      const root = document.querySelector('.ssg-date-editor-popover, .ssg-select-editor-popover, .ssg-dp-panel') ?? document.querySelector('[role="listbox"]');
      if (!root) return null;
      const size = (element) => {
        const r = element.getBoundingClientRect();
        return `${Math.round(r.width * 10) / 10}x${Math.round(r.height * 10) / 10}`;
      };
      return {
        size: size(root),
        text: root.textContent,
        days: [...root.querySelectorAll('.ssg-dp-day')].map(size).join(' '),
        options: [...root.querySelectorAll('[role="option"]')].map(size).join(' '),
      };
    });
  const closePopup = async () => {
    await page.keyboard.press('Escape');
    await waitIdle(page, 120);
    await page.keyboard.press('Escape');
    await waitIdle(page, 120);
  };
  const openEditor = (key, row) => async () => {
    await cell(page, row, key).click();
    await page.keyboard.press('F2');
  };
  const places = [
    ['日付のエディタ', openEditor('date', 1)],
    ['日時のエディタ', openEditor('at', 1)],
    ['時刻の一覧', openEditor('slot', 1)],
    ['選択の一覧', openEditor('category', 1)],
    ['複数選択の一覧', openEditor('tags', 2)],
    ['検索つきの一覧', openEditor('members', 1)],
    [
      '列フィルターの日付の欄',
      async () => {
        await page.evaluate(() => {
          window.__grid.setActiveCell({ row: 0, col: window.__grid.getColIndex('date') }, { scrollIntoView: true });
          window.__grid.focus();
        });
        await waitIdle(page, 100);
        await page.keyboard.press('Alt+ArrowDown');
        await page.locator('.ssg-menu-panel .ssg-menu-item', { hasText: 'フィルター…' }).first().click();
        await waitIdle(page, 300);
        await page.locator('.ssg-filter-popover .ssg-dp-cal-btn').first().click();
      },
    ],
  ];
  const read = async () => {
    const seen = [];
    for (const [, openPlace] of places) {
      await openPlace();
      await until(popup, (value) => value !== null && (value.days !== '' || value.options !== ''));
      await waitIdle(page, 250);
      seen.push(await popup());
      await closePopup();
    }
    return seen;
  };
  const standard = await read();
  await page.evaluate(() => {
    const none = () => undefined;
    window.__setProps({ renderCalendar: none, renderCalendarDay: none, renderOption: none });
  });
  await waitIdle(page, 200);
  const undefinedSlots = await read();
  places.forEach(([name], i) => {
    const [a, b] = [standard[i], undefinedSlots[i]];
    check(`undefined を返す口: ${name}が標準と同じ中身・大きさ`, a !== null && JSON.stringify(a) === JSON.stringify(b), { standard: a, undefinedSlots: b });
  });
  const unexpected = unexpectedPageErrors(pageErrors);
  check('undefined を返す口: ページのエラーが無い', unexpected.length === 0, unexpected);
  await close();
}

// ───────────────────────── PF-02 グループの差分の数え直し ─────────────────────────
{
  const { page, pageErrors, close } = await open('grouping', { query: 'n=3000' });
  await waitIdle(page, 300);
  const groups = () =>
    page.evaluate(() => [...document.querySelectorAll('[data-ssg-group-row]')].map((row) => row.textContent));
  const before = await groups();
  const changed = await page.evaluate(() => {
    const first = window.__rows()[0];
    const next = window.__rows().map((row, i) => (i % 97 === 0 && row.category === first.category ? { ...row, qty: row.qty + 1000, price: 7 } : row));
    window.__setRows(next);
    return first.category;
  });
  await waitIdle(page, 300);
  const patched = await groups();
  check('差分: 値を変えたグループの集計が変わる', before.length > 1 && before.length === patched.length && before.some((text, i) => text !== patched[i]), { changed, before: before.slice(0, 4), patched: patched.slice(0, 4) });
  // 行を 1 つ足して外すと、木は最初から作り直される。
  await page.evaluate(() => window.__setRows([...window.__rows(), { ...window.__rows()[0], id: 999999 }]));
  await waitIdle(page, 200);
  await page.evaluate(() => window.__setRows(window.__rows().slice(0, -1)));
  await waitIdle(page, 300);
  const rebuilt = await groups();
  check('差分: 最初から数え直した表示と同じ', JSON.stringify(rebuilt) === JSON.stringify(patched), { patched: patched.slice(0, 4), rebuilt: rebuilt.slice(0, 4) });
  const unexpected = unexpectedPageErrors(pageErrors);
  check('差分: ページのエラーが無い', unexpected.length === 0, unexpected);
  await close();
}

// ───────────────────────── PF-01 履歴 ─────────────────────────
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=20000' });
  await waitIdle(page, 300);
  const qty = () => page.evaluate(() => window.__rows()[2].qty);
  const original = await qty();
  const values = [original];
  for (let i = 0; i < 6; i += 1) {
    await cell(page, 2, 'qty').click();
    await page.keyboard.type(String(100 + i));
    await page.keyboard.press('Enter');
    // 半分は続けて(暇を挟まず)、半分は暇を挟んで。
    await waitIdle(page, i % 2 === 0 ? 0 : 1200);
    values.push(100 + i);
  }
  const undone = [];
  for (let i = 0; i < 6; i += 1) {
    await page.keyboard.press('Control+z');
    await waitIdle(page, i === 2 ? 1200 : 60);
    undone.push(await qty());
  }
  check('履歴: 元に戻すと 1 つずつ前の値になる', JSON.stringify(undone) === JSON.stringify(values.slice(0, -1).reverse()), { undone, values });
  const redone = [];
  for (let i = 0; i < 6; i += 1) {
    await page.keyboard.press('Control+y');
    await waitIdle(page, i === 2 ? 1200 : 60);
    redone.push(await qty());
  }
  check('履歴: やり直すと 1 つずつ後の値になる', JSON.stringify(redone) === JSON.stringify(values.slice(1)), { redone, values });
  const unexpected = unexpectedPageErrors(pageErrors);
  check('履歴: ページのエラーが無い', unexpected.length === 0, unexpected);
  await close();
}

summary();