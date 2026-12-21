// 追加(2.3.0 / ポップアップの差し替え口の 1 回目): renderCalendar・renderCalendarDay・renderOption・optionHeight の実ブラウザでの確かめ
//   (`?s=basic&ed=1&ps=1`。列の定義は shared.ts の withEditorColumns、描く中身は main.tsx / solid/main.tsx の HarnessCalendar /
//   HarnessOption。`?ps=day` は renderCalendarDay だけ)。
//   - セルのエディタのカレンダー(date の picker: 'calendar'): 描いたカレンダーが枠の中に収まる・フォーカスは入力欄のまま・↑ で印が動く・
//     次の月・日を押して確定・元に戻す・月の段・Escape・今日・クリア。
//   - 日時(datetime): 描いたカレンダーとグリッドの時刻の入力欄が並ぶ・日を押すと日付だけ変えて続ける・Enter で確定。
//   - 時刻の一覧・select・複数選択・検索つきの複数選択の候補の行: 行の高さ 40px・ハイライトと選択の印・↓・押して確定・当たった所・補足・
//     長い一覧は見えている行だけ。
//   - 列フィルターの日付の欄: where が filter・ボタンに Tab で届く・日を押すと入れて閉じフォーカスは欄の入力欄・キーボードで日を選んだ後と
//     月を送った後も入力欄へ戻る(別視点の見直し R-中1)・Escape はカレンダーだけ閉じる。
//   - renderCalendarDay: 内製のカレンダーの日のボタンの中だけ・押すと確定。
//   - 口を使わない表: 内製のカレンダー・行にインラインの高さを書かない(既定の 28px)。
//   Solid 版は SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/。スクリーンショットは .out/popup-slots-<版>-<ブラウザ>-*.png。
import { open, check, summary, waitIdle, unexpectedPageErrors, cell, events, clearEvents, BROWSER, FRAMEWORK, OUT } from './pw.mjs';

const N = 120;
const rowAt = (page, index) => page.evaluate((i) => window.__rows()[i], index);
const rowsChanges = async (page) => (await events(page, 'onRowsChange')).length;
const until = async (read, ok, timeout = 2500) => {
  const start = Date.now();
  let value = await read();
  while (!ok(value) && Date.now() - start < timeout) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    value = await read();
  }
  return value;
};
const addDays = (key, n) => {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d + n);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const todayKey = (page) =>
  page.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
// ポップアップの中の要素を本物のマウスで押す(t-editors と同じ)。
const clickAt = async (page, selector) => {
  const point = await page.evaluate((s) => {
    const element = document.querySelector(s);
    if (!element) return null;
    element.scrollIntoView({ block: 'nearest' });
    const r = element.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, selector);
  if (point) await page.mouse.click(point.x, point.y);
  return point !== null;
};
const openEditor = async (page, row, key) => {
  await cell(page, row, key).click();
  await page.keyboard.press('F2');
  await waitIdle(page, 200);
};

// セルのエディタのカレンダーの様子。
const editorCal = (page) =>
  page.evaluate(() => {
    const rect = (element) => {
      if (!element) return null;
      const r = element.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
    };
    const input = document.querySelector('input.ssg-cell-editor-input--date-time');
    const popover = document.querySelector('.ssg-date-editor-popover');
    const cal = popover?.querySelector('.hc-cal') ?? null;
    const days = [...(cal?.querySelectorAll('.hc-day') ?? [])];
    return {
      open: input !== null,
      value: input?.value ?? null,
      focused: input !== null && document.activeElement === input,
      popoverCustom: popover?.classList.contains('ssg-date-editor-popover--custom') ?? false,
      popoverVisible: popover ? getComputedStyle(popover).visibility !== 'hidden' : false,
      builtInDays: popover?.querySelectorAll('.ssg-dp-day').length ?? 0,
      builtInNums: [...(popover?.querySelectorAll('.ssg-dp-day .hc-daynum') ?? [])].map((e) => e.getAttribute('data-where')),
      builtInLabel: popover?.querySelector('.ssg-dp-day')?.getAttribute('aria-label') ?? null,
      custom: cal
        ? {
            where: cal.getAttribute('data-where'),
            view: cal.getAttribute('data-view'),
            column: cal.getAttribute('data-column'),
            title: cal.querySelector('.hc-title')?.textContent ?? null,
            days: days.length,
            pressed: days.filter((d) => d.getAttribute('aria-pressed') === 'true').map((d) => d.getAttribute('data-key')),
            tabindex: days[0]?.getAttribute('tabindex') ?? null,
            cells: cal.querySelectorAll('.hc-cell').length,
          }
        : null,
      timeInput: popover?.querySelector('.ssg-date-editor-time-input')?.value ?? null,
      popoverRect: rect(popover),
      calRect: rect(cal),
      calls: window.__psCalls?.calendar ?? 0,
    };
  });
// 候補の一覧の様子(エディタのポップアップの [role="option"])。
const optionList = (page) =>
  page.evaluate(() => {
    const options = [...document.querySelectorAll('[role="listbox"] [role="option"]')];
    const box = (element) => {
      const r = element.getBoundingClientRect();
      return r.height;
    };
    const custom = options.map((option) => option.querySelector('.hc-opt'));
    const highlighted = options.find((option) => option.getAttribute('aria-selected') === 'true' || option.classList.contains('ssg-select-editor-option--active')) ?? null;
    return {
      count: options.length,
      setsize: options[0]?.getAttribute('aria-setsize') ?? null,
      heights: [...new Set(options.slice(0, 5).map(box).map((h) => Math.round(h)))],
      inlineHeight: options[0]?.style.height ?? null,
      lists: [...new Set(custom.map((c) => c?.getAttribute('data-list') ?? null))],
      active: custom.filter((c) => c?.getAttribute('data-active') === 'true').map((c) => c.querySelector('.hc-opt-label')?.textContent ?? null),
      selected: custom.filter((c) => c?.getAttribute('data-selected') === 'true').map((c) => c.querySelector('.hc-opt-label')?.textContent ?? null),
      labels: custom.map((c) => c?.querySelector('.hc-opt-label')?.textContent ?? null),
      matches: custom.map((c) => c?.querySelector('.hc-match')?.textContent ?? null),
      subs: custom.map((c) => c?.querySelector('.hc-opt-sub')?.textContent ?? null),
      highlightedText: highlighted?.textContent ?? null,
      optionClipped: options.slice(0, 5).some((option) => {
        const inner = option.querySelector('.hc-opt');
        if (!inner) return false;
        const a = option.getBoundingClientRect();
        const b = inner.getBoundingClientRect();
        return b.bottom > a.bottom + 0.5 || b.top < a.top - 0.5;
      }),
      calls: window.__psCalls?.option ?? 0,
    };
  });
// 列フィルターの日付の欄の様子。
const filterField = (page) =>
  page.evaluate(() => {
    const popover = document.querySelector('.ssg-filter-popover');
    const panel = document.querySelector('.ssg-dp-panel');
    const cal = panel?.querySelector('.hc-cal') ?? null;
    const active = document.activeElement;
    return {
      popover: popover !== null,
      panel: panel !== null,
      panelCustom: panel?.classList.contains('ssg-dp-panel--custom') ?? false,
      custom: cal ? { where: cal.getAttribute('data-where'), title: cal.querySelector('.hc-title')?.textContent ?? null, tabindex: cal.querySelector('.hc-day')?.getAttribute('tabindex') ?? null } : null,
      builtInNums: [...(panel?.querySelectorAll('.ssg-dp-day .hc-daynum') ?? [])].map((e) => e.getAttribute('data-where')),
      inputs: [...(popover?.querySelectorAll('.ssg-dp-input') ?? [])].map((input) => input.value),
      focus: active?.classList.contains('ssg-dp-input') ? 'input' : active?.closest('.hc-cal') ? 'calendar' : active === document.body ? 'body' : active?.className ?? null,
    };
  });
const openDateFilter = async (page) => {
  await page.evaluate(() => {
    window.__grid.setActiveCell({ row: 0, col: window.__grid.getColIndex('date') }, { scrollIntoView: true });
    window.__grid.focus();
  });
  await waitIdle(page, 100);
  await page.keyboard.press('Alt+ArrowDown');
  await page.waitForSelector('.ssg-menu-panel');
  await waitIdle(page, 150);
  await page.locator('.ssg-menu-panel .ssg-menu-item', { hasText: 'フィルター…' }).first().click();
  await waitIdle(page, 300);
  await page.locator('.ssg-filter-popover .ssg-dp-cal-btn').first().click();
  await waitIdle(page, 200);
};

const { page, close, pageErrors } = await open('basic', { query: `ed=1&n=${N}&ps=1`, viewport: { width: 1700, height: 900 } });
await waitIdle(page, 400);

// ── セルのエディタのカレンダー(date の picker: 'calendar') ──
{
  await clearEvents(page);
  const original = (await rowAt(page, 1)).date;
  await openEditor(page, 1, 'date');
  const cal = await until(() => editorCal(page), (v) => v.custom !== null && v.popoverVisible);
  await waitIdle(page, 300);
  const placed = await editorCal(page);
  check(
    'エディタ: 描いたカレンダー(where editor・列 date・42 日・今の日の印)を出し、内製の日のボタンは無く、フォーカスは入力欄・ボタンは tabindex -1',
    cal.custom?.where === 'editor' && cal.custom.column === 'date' && cal.custom.days === 42 && cal.custom.pressed.join() === original && cal.builtInDays === 0 && cal.focused && cal.custom.tabindex === '-1',
    { custom: cal.custom, builtInDays: cal.builtInDays, focused: cal.focused, original },
  );
  check(
    'エディタ: ポップアップの枠が描いたカレンダーに合う(はみ出さない)',
    placed.popoverCustom && placed.calRect && placed.popoverRect && placed.calRect.left >= placed.popoverRect.left - 0.5 && placed.calRect.right <= placed.popoverRect.right + 0.5 && placed.calRect.bottom <= placed.popoverRect.bottom + 0.5,
    { popover: placed.popoverRect, cal: placed.calRect, custom: placed.popoverCustom },
  );
  await page.screenshot({ path: `${OUT}popup-slots-${FRAMEWORK}-${BROWSER}-calendar.png` });
  await page.keyboard.press('ArrowUp');
  await waitIdle(page, 120);
  const moved = await editorCal(page);
  check('エディタ: ↑ で翌日(入力欄と描いたカレンダーの印が一緒に動く)', moved.value === addDays(original, 1) && moved.custom?.pressed.join() === addDays(original, 1), { value: moved.value, pressed: moved.custom?.pressed });
  const titleBefore = moved.custom?.title;
  await clickAt(page, '.hc-cal .hc-next');
  await waitIdle(page, 150);
  const next = await editorCal(page);
  check('エディタ: 描いた「次へ」で次の月(エディタは開いたまま・フォーカスは入力欄)', next.open && next.focused && next.custom?.title !== titleBefore && next.custom?.days === 42, { title: next.custom?.title, before: titleBefore, focused: next.focused });
  const target = await page.evaluate(() => document.querySelectorAll('.hc-cal .hc-day:not(.hc-day--out)')[13]?.getAttribute('data-key') ?? null);
  await clickAt(page, `.hc-cal .hc-day[data-key="${target}"]`);
  await waitIdle(page, 200);
  check('エディタ: 描いた日を押すと確定して閉じる(onRowsChange 1 回)', !(await editorCal(page)).open && (await rowAt(page, 1)).date === target && (await rowsChanges(page)) === 1, { date: (await rowAt(page, 1)).date, target });
  await page.keyboard.press('Control+z');
  await waitIdle(page, 200);
  check('エディタ: 元に戻すで前の日付', (await rowAt(page, 1)).date === original, (await rowAt(page, 1)).date);

  await clearEvents(page);
  const row3 = (await rowAt(page, 3)).date;
  await openEditor(page, 3, 'date');
  await until(() => editorCal(page), (v) => v.custom !== null);
  await clickAt(page, '.hc-cal .hc-title');
  await waitIdle(page, 150);
  const months = await editorCal(page);
  await clickAt(page, '.hc-cal .hc-cell[data-value="3"]');
  await waitIdle(page, 150);
  const march = await editorCal(page);
  check('エディタ: 見出しで月の段(12 マス)、月を押すと日の段の 3 月', months.custom?.view === 'months' && months.custom.cells === 12 && march.custom?.view === 'days' && /3/.test(march.custom.title ?? ''), { months: months.custom, march: march.custom });
  await page.keyboard.press('Escape');
  await waitIdle(page, 150);
  check('エディタ: Escape で閉じて書かない', !(await editorCal(page)).open && (await rowAt(page, 3)).date === row3 && (await rowsChanges(page)) === 0, (await rowAt(page, 3)).date);

  await openEditor(page, 4, 'date');
  await until(() => editorCal(page), (v) => v.custom !== null);
  await clickAt(page, '.hc-cal .hc-today');
  await waitIdle(page, 200);
  const today = await todayKey(page);
  check('エディタ: 描いた「今日」で今日を書く', (await rowAt(page, 4)).date === today, { date: (await rowAt(page, 4)).date, today });
  await openEditor(page, 5, 'date');
  await until(() => editorCal(page), (v) => v.custom !== null);
  await clickAt(page, '.hc-cal .hc-clear');
  await waitIdle(page, 200);
  const cleared = (await rowAt(page, 5)).date;
  check('エディタ: 描いた「クリア」で空にする', cleared === null || cleared === '', cleared);
}

// ── 日時(datetime の timeInput) ──
{
  const original = (await rowAt(page, 1)).at;
  await openEditor(page, 1, 'at');
  const dt = await until(() => editorCal(page), (v) => v.custom !== null);
  check('日時: 描いたカレンダーとグリッドの時刻の入力欄が並ぶ(今の日の印)', dt.custom?.pressed.join() === original.slice(0, 10) && dt.timeInput === original.slice(11, 16), { custom: dt.custom, timeInput: dt.timeInput, original });
  const day = addDays(original.slice(0, 10), 2);
  await clickAt(page, `.hc-cal .hc-day[data-key="${day}"]`);
  await waitIdle(page, 150);
  const chosen = await editorCal(page);
  check('日時: 日を押すと日付だけ変えてエディタは開いたまま', chosen.open && chosen.value === `${day} ${original.slice(11, 16)}` && chosen.custom?.pressed.join() === day, { value: chosen.value, pressed: chosen.custom?.pressed });
  await page.keyboard.press('Enter');
  await waitIdle(page, 200);
  check('日時: Enter で確定', (await rowAt(page, 1)).at === `${day}T${original.slice(11, 16)}`, (await rowAt(page, 1)).at);
}

// ── 候補の行(時刻の一覧・select・複数選択・検索つきの複数選択) ──
{
  const slot = (await rowAt(page, 1)).slot;
  await openEditor(page, 1, 'slot');
  const times = await until(() => optionList(page), (v) => v.count > 0);
  check(
    '時刻の一覧: 描いた行(list time)・高さ 40px・中身が切れない・今の時刻がハイライトと選択',
    times.lists.join() === 'time' && times.heights.join() === '40' && !times.optionClipped && times.active.join() === slot && times.selected.join() === slot && times.setsize === '48',
    { lists: times.lists, heights: times.heights, active: times.active, selected: times.selected, setsize: times.setsize, slot, clipped: times.optionClipped },
  );
  await page.screenshot({ path: `${OUT}popup-slots-${FRAMEWORK}-${BROWSER}-options.png` });
  await page.keyboard.press('ArrowDown');
  await waitIdle(page, 100);
  const down = await optionList(page);
  const expected = (() => {
    const [h, m] = slot.split(':').map(Number);
    const total = h * 60 + m + 30;
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  })();
  check('時刻の一覧: ↓ でハイライト(ctx.active)が次の時刻へ', down.active.join() === expected, { active: down.active, expected });
  await page.keyboard.press('Enter');
  await waitIdle(page, 200);
  check('時刻の一覧: Enter でハイライトの時刻を書く', (await rowAt(page, 1)).slot === expected, (await rowAt(page, 1)).slot);

  await openEditor(page, 1, 'category');
  const select = await until(() => optionList(page), (v) => v.count > 0);
  check(
    'select: 描いた行(list select)4 つ・高さ 40px・今の値が選択',
    select.lists.join() === 'select' && select.count === 4 && select.heights.join() === '40' && select.selected.join() === 'カテゴリ B',
    { lists: select.lists, count: select.count, heights: select.heights, selected: select.selected },
  );
  await clickAt(page, '[role="listbox"] [role="option"]:nth-child(4)');
  await waitIdle(page, 200);
  check('select: 描いた行を押すと確定して閉じる', (await rowAt(page, 1)).category === 'D' && (await optionList(page)).count === 0, (await rowAt(page, 1)).category);
  await page.keyboard.press('Control+z');
  await waitIdle(page, 200);

  const tags = (await rowAt(page, 2)).tags;
  await openEditor(page, 2, 'tags');
  const multi = await until(() => optionList(page), (v) => v.count > 0);
  const activeBefore = multi.active[0] ?? null;
  const wasSelected = multi.selected.includes(activeBefore);
  await page.keyboard.press('Space');
  await waitIdle(page, 100);
  const toggled = await optionList(page);
  check(
    '複数選択: 描いた行(list multiSelect)6 つ、Space でハイライトの行の選択の印が切り替わる',
    multi.lists.join() === 'multiSelect' && multi.count === 6 && activeBefore !== null && toggled.selected.includes(activeBefore) === !wasSelected,
    { lists: multi.lists, count: multi.count, activeBefore, before: multi.selected, after: toggled.selected },
  );
  await page.keyboard.press('Escape');
  await waitIdle(page, 200);
  check('複数選択: Escape で書かない', JSON.stringify((await rowAt(page, 2)).tags) === JSON.stringify(tags), (await rowAt(page, 2)).tags);

  await openEditor(page, 1, 'members');
  const all = await until(() => optionList(page), (v) => v.count > 0);
  check('検索つき: 40 人のうち見えている行だけ描く(仮想化)', all.count > 0 && all.count < 40 && all.lists.join() === 'multiSelect', { count: all.count, lists: all.lists });
  await page.keyboard.type('佐藤');
  const sato = await until(() => optionList(page), (v) => v.count === 5);
  check(
    '検索つき: 「佐藤」で 5 人、当たった所(ctx.match)と補足(description)を描く',
    sato.count === 5 && sato.matches.every((m) => m === '佐藤') && sato.subs[0] === 'M-001',
    { count: sato.count, matches: sato.matches, subs: sato.subs },
  );
  const callsBefore = sato.calls;
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await waitIdle(page, 120);
  const arrowed = await optionList(page);
  check('検索つき: ↓ でハイライトが動く', arrowed.active.length === 1 && arrowed.active[0] !== sato.active[0], { before: sato.active, after: arrowed.active });
  if (FRAMEWORK === 'solid') {
    check('検索つき(Solid 版): ↓ で renderOption を呼び直さない(行の中身を作り直さない)', arrowed.calls === callsBefore, { before: callsBefore, after: arrowed.calls });
  }
  await page.keyboard.press('Escape');
  await waitIdle(page, 150);
  await page.keyboard.press('Escape');
  await waitIdle(page, 150);
}

// ── 列フィルターの日付の欄 ──
{
  await openDateFilter(page);
  const opened = await until(() => filterField(page), (v) => v.custom !== null);
  check(
    'フィルター: 描いたカレンダー(where filter)を出し、ボタンは Tab で届く(tabindex 0)',
    opened.popover && opened.panelCustom && opened.custom?.where === 'filter' && opened.custom.tabindex === '0',
    opened,
  );
  const day = await page.evaluate(() => document.querySelectorAll('.ssg-dp-panel .hc-cal .hc-day:not(.hc-day--out)')[9]?.getAttribute('data-key') ?? null);
  await clickAt(page, `.ssg-dp-panel .hc-day[data-key="${day}"]`);
  await waitIdle(page, 200);
  const picked = await filterField(page);
  check(
    'フィルター: 日を押すと欄に入れてカレンダーを閉じ、フォーカスは欄の入力欄(フィルターの画面は開いたまま)',
    picked.popover && !picked.panel && picked.inputs.some((value) => value.replaceAll('/', '-').includes(day ?? '?')) && picked.focus === 'input',
    { picked, day },
  );

  await page.locator('.ssg-filter-popover .ssg-dp-cal-btn').first().click();
  await until(() => filterField(page), (v) => v.custom !== null);
  const keyboardDay = await page.evaluate(() => {
    const button = document.querySelectorAll('.ssg-dp-panel .hc-cal .hc-day:not(.hc-day--out)')[4];
    button?.focus();
    return button?.getAttribute('data-key') ?? null;
  });
  await page.keyboard.press('Enter');
  await waitIdle(page, 200);
  const byKey = await filterField(page);
  check('フィルター: キーボードで日を選ぶと閉じてフォーカスは入力欄(R-中1)', !byKey.panel && byKey.focus === 'input' && byKey.inputs.some((value) => value.replaceAll('/', '-').includes(keyboardDay ?? '?')), { byKey, keyboardDay });

  await page.locator('.ssg-filter-popover .ssg-dp-cal-btn').first().click();
  const reopened = await until(() => filterField(page), (v) => v.custom !== null);
  await page.evaluate(() => {
    document.querySelectorAll('.ssg-dp-panel .hc-cal .hc-day:not(.hc-day--out)')[2]?.focus();
    document.querySelector('.ssg-dp-panel .hc-cal .hc-next')?.click();
  });
  await waitIdle(page, 200);
  const navigated = await filterField(page);
  check(
    'フィルター: 日のボタンにフォーカスがあるまま月を送っても、フォーカスは欄の入力欄へ戻る(R-中1)・カレンダーは開いたまま',
    navigated.panel && navigated.custom?.title !== reopened.custom?.title && (navigated.focus === 'input' || navigated.focus === 'calendar'),
    { navigated, before: reopened.custom?.title },
  );
  await page.evaluate(() => document.querySelector('.ssg-filter-popover .ssg-dp-input')?.focus());
  await page.keyboard.press('Escape');
  await waitIdle(page, 200);
  const escaped = await filterField(page);
  check('フィルター: Escape はカレンダーだけ閉じる(フィルターの画面は開いたまま)', !escaped.panel && escaped.popover, escaped);
  await page.keyboard.press('Escape');
  await waitIdle(page, 200);
}

check('ページの例外・開発時の警告なし(?ps=1)', unexpectedPageErrors(pageErrors).length === 0, unexpectedPageErrors(pageErrors));
await close();

// ── renderCalendarDay だけ(?ps=day) ──
{
  const { page, close, pageErrors } = await open('basic', { query: `ed=1&n=40&ps=day`, viewport: { width: 1700, height: 900 } });
  await waitIdle(page, 300);
  await clearEvents(page);
  await openEditor(page, 1, 'date');
  const cal = await until(() => editorCal(page), (v) => v.builtInDays > 0);
  check(
    'renderCalendarDay: 内製のカレンダーの 42 の日のボタンの中に描いた中身(where editor)、読み上げの名前は内製のまま',
    cal.builtInDays === 42 && cal.builtInNums.length === 42 && cal.builtInNums.every((w) => w === 'editor') && cal.custom === null && /\d/.test(cal.builtInLabel ?? ''),
    { builtInDays: cal.builtInDays, nums: cal.builtInNums.length, label: cal.builtInLabel },
  );
  const target = await page.evaluate(() => document.querySelectorAll('.ssg-date-editor-popover .ssg-dp-day:not(.ssg-dp-day--out)')[10]?.getAttribute('data-key') ?? document.querySelectorAll('.ssg-date-editor-popover .ssg-dp-day')[15]?.getAttribute('data-key') ?? null);
  const clicked = await clickAt(page, `.ssg-date-editor-popover .ssg-dp-day[data-key="${target}"]`);
  await waitIdle(page, 200);
  const date = (await rowAt(page, 1)).date;
  check('renderCalendarDay: 日のボタンを押すと確定する', clicked && !(await editorCal(page)).open && (await rowsChanges(page)) === 1 && (target === null || date === target), { clicked, date, target });
  await openDateFilter(page);
  const field = await until(() => filterField(page), (v) => v.builtInNums.length > 0);
  check('renderCalendarDay: 列フィルターの日付の欄でも描く(where filter)', field.builtInNums.length === 42 && field.builtInNums.every((w) => w === 'filter'), { nums: field.builtInNums.length });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  check('ページの例外・開発時の警告なし(?ps=day)', unexpectedPageErrors(pageErrors).length === 0, unexpectedPageErrors(pageErrors));
  await close();
}

// ── 口を使わない表(今までどおり) ──
{
  const { page, close, pageErrors } = await open('basic', { query: `ed=1&n=40`, viewport: { width: 1700, height: 900 } });
  await waitIdle(page, 300);
  await openEditor(page, 1, 'date');
  const cal = await until(() => editorCal(page), (v) => v.builtInDays > 0);
  check('口なし: 内製のカレンダー(描いた中身なし・枠の印なし)', cal.builtInDays === 42 && cal.custom === null && !cal.popoverCustom, { builtInDays: cal.builtInDays, custom: cal.popoverCustom });
  await page.keyboard.press('Escape');
  await waitIdle(page, 150);
  await openEditor(page, 1, 'slot');
  const times = await until(() => optionList(page), (v) => v.count > 0);
  check('口なし: 時刻の一覧の行にインラインの高さを書かず、既定の 28px', times.inlineHeight === '' && times.heights.join() === '28' && times.lists.join() === '', { inline: times.inlineHeight, heights: times.heights, lists: times.lists });
  await page.keyboard.press('Escape');
  await waitIdle(page, 150);
  await openEditor(page, 1, 'category');
  const select = await until(() => optionList(page), (v) => v.count > 0);
  check('口なし: select の行にインラインの高さを書かず、既定の 28px', select.inlineHeight === '' && select.heights.join() === '28', { inline: select.inlineHeight, heights: select.heights });
  await page.keyboard.press('Escape');
  check('ページの例外・開発時の警告なし(口なし)', unexpectedPageErrors(pageErrors).length === 0, unexpectedPageErrors(pageErrors));
  await close();
}

summary();