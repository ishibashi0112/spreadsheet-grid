// 実アプリでの確かめ(2.3.0 のポップアップの差し替え口の 1 回目): 3 本のアプリを Chromium で開き、描いたカレンダーと
//   候補の行が、ライト / ダークで見た目と動き(開く・押して確定・キー・Escape・列フィルターの日付の欄)を保つかを見る。
//   使い方: node check.cjs S1=http://localhost:5301 S2=http://localhost:5302 S3=http://localhost:5303
const { chromium } = require('playwright');
const OUT = process.env.SHOTS ?? '/tmp/df-slots/shots';
let fails = 0;
const ok = (name, cond, extra) => {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra === undefined ? '' : ' — ' + (typeof extra === 'string' ? extra : JSON.stringify(extra))}`);
  if (!cond) fails += 1;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, pred, timeout = 3000) {
  const start = Date.now();
  let value = await fn();
  while (!pred(value) && Date.now() - start < timeout) {
    await sleep(60);
    value = await fn();
  }
  return value;
}

// アプリごとの違い(列のキー・描いたものの目印・候補の行の高さ・文言)
const APPS = {
  S1: {
    date: 'date', datetime: 'start', time: 'slot', select: 'room', selectValueLabel: '松', optionHeight: 36,
    calendar: 'custom', filterDate: 'date', texts: { today: '今日', title: /^\d{4}年 ?\d{1,2}月$/ },
  },
  S2: {
    date: 'due', time: 'callAt', select: 'tags', multi: true, search: 'company', optionHeight: 40,
    calendar: 'day', filterDate: 'due', texts: null,
  },
  S3: {
    date: 'shipped', datetime: 'eta', select: 'carrier', selectValueLabel: 'Harbor Line', optionHeight: 28,
    calendar: 'custom', filterDate: 'shipped', english: true, texts: { today: 'Today', title: /^[A-Z][a-z]+ \d{4}$/ },
  },
};

const cellSel = (row, key) => `.ssg-body-row[data-row-index="${row}"] .ssg-body-cell[data-ssg-col-key="${key}"]`;

async function run(browser, label, url) {
  const app = APPS[label];
  for (const dark of [false, true]) {
    const tag = `${label}-${dark ? 'dark' : 'light'}`;
    const p = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    const logs = [];
    p.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text().slice(0, 240)}`);
    });
    p.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
    await p.goto(url + (dark ? '?dark=1' : ''));
    await p.waitForSelector('.ssg-body-cell');
    await sleep(500);
    await p.screenshot({ path: `${OUT}/${tag}-0.png` });
    const cell = (row, key) => p.locator(cellSel(row, key)).first();
    const text = (row, key) => cell(row, key).innerText();
    const openEditor = async (row, key) => {
      await cell(row, key).click();
      await p.keyboard.press('F2');
      await sleep(250);
    };

    // ── セルのエディタのカレンダー ──
    const daySel = app.calendar === 'custom' ? '[data-app-calendar="editor"] [data-app-day]' : '.ssg-date-editor-popover .ssg-dp-day';
    await openEditor(2, app.date);
    const cal = await until(
      () =>
        p.evaluate((sel) => {
          const popover = document.querySelector('.ssg-date-editor-popover');
          const drawn = popover?.querySelector('[data-app-calendar]') ?? null;
          const r = (e) => (e ? e.getBoundingClientRect().toJSON() : null);
          const input = document.querySelector('input.ssg-cell-editor-input--date-time');
          return {
            days: document.querySelectorAll(sel).length,
            where: drawn?.getAttribute('data-app-calendar') ?? null,
            dayNums: [...(popover?.querySelectorAll('.ssg-dp-day [data-app-day]') ?? [])].map((e) => e.getAttribute('data-app-where')),
            busy: popover?.querySelectorAll('.app-busy').length ?? 0,
            tabindex: drawn?.querySelector('[data-app-day]')?.getAttribute('tabindex') ?? null,
            title: drawn?.querySelector('[data-app-title]')?.textContent ?? null,
            weekdays: [...(drawn?.querySelectorAll('[data-app-weekday]') ?? [])].map((e) => e.textContent),
            today: drawn?.querySelector('[data-app-today]')?.textContent ?? null,
            focused: input !== null && document.activeElement === input,
            visible: popover ? getComputedStyle(popover).visibility !== 'hidden' : false,
            popover: r(popover),
            drawn: r(drawn),
          };
        }, daySel),
      (v) => v.days >= 42 && v.visible,
    );
    if (app.calendar === 'custom') {
      ok(`${tag}: エディタで描いたカレンダー(where editor・42 日・ボタンは tabindex -1)、フォーカスは入力欄`, cal.days === 42 && cal.where === 'editor' && cal.tabindex === '-1' && cal.focused, cal);
      ok(
        `${tag}: カレンダーの枠が描いた中身に合う`,
        cal.drawn && cal.popover && cal.drawn.left >= cal.popover.left - 0.5 && cal.drawn.right <= cal.popover.right + 0.5 && cal.drawn.bottom <= cal.popover.bottom + 0.5 && cal.popover.width - cal.drawn.width < 40,
        { popover: cal.popover, drawn: cal.drawn },
      );
      ok(`${tag}: 見出しと「今日」の文言が文言の表のとおり`, app.texts.title.test(cal.title ?? '') && cal.today === app.texts.today, { title: cal.title, today: cal.today });
      if (app.english) ok(`${tag}: 曜日が英語(localeTextEn)`, cal.weekdays.join() === 'Su,Mo,Tu,We,Th,Fr,Sa', cal.weekdays);
    } else {
      ok(`${tag}: renderCalendarDay で日のマスの中身だけ描く(42 日・where editor)、フォーカスは入力欄`, cal.dayNums.length === 42 && cal.dayNums.every((w) => w === 'editor') && cal.focused, { n: cal.dayNums.length, focused: cal.focused });
      ok(`${tag}: 締め切りの多い日の点が出る`, cal.busy > 0, cal.busy);
    }
    await p.screenshot({ path: `${OUT}/${tag}-1-calendar.png` });
    // ↑ で翌日へ(入力欄と印が一緒に動く)
    const pressedKey = () =>
      p.evaluate((custom) => {
        if (custom) return [...document.querySelectorAll('[data-app-calendar="editor"] [data-app-day][aria-pressed="true"]')].map((e) => e.getAttribute('data-app-day')).join();
        return [...document.querySelectorAll('.ssg-date-editor-popover .ssg-dp-day--selected [data-app-day], .ssg-date-editor-popover .ssg-dp-day[aria-pressed="true"] [data-app-day], .ssg-date-editor-popover .ssg-dp-day[aria-selected="true"] [data-app-day]')].map((e) => e.getAttribute('data-app-day')).join();
      }, app.calendar === 'custom');
    const before = await p.evaluate(() => document.querySelector('input.ssg-cell-editor-input--date-time')?.value ?? null);
    await p.keyboard.press('ArrowUp');
    await sleep(150);
    const after = await p.evaluate(() => document.querySelector('input.ssg-cell-editor-input--date-time')?.value ?? null);
    const pressedAfter = await pressedKey();
    ok(`${tag}: ↑ で入力欄の日付が進み、カレンダーの印も同じ日`, before !== after && pressedAfter !== '' && (after ?? '').replaceAll('/', '-').includes(pressedAfter), { before, after, pressedAfter });
    // 日を押して確定
    const target = await p.evaluate((sel) => {
      const days = [...document.querySelectorAll(sel)].filter((e) => !(e.classList.contains('ssg-dp-day--out') || e.className.includes('opacity-40') || e.classList.contains('is-out')));
      const e = days[10];
      return e ? e.getAttribute('data-app-day') ?? e.querySelector('[data-app-day]')?.getAttribute('data-app-day') ?? e.getAttribute('aria-label') : null;
    }, daySel);
    const clickSel = app.calendar === 'custom' ? `[data-app-calendar="editor"] [data-app-day="${target}"]` : `.ssg-date-editor-popover .ssg-dp-day:has([data-app-day="${target}"])`;
    await p.locator(clickSel).first().click();
    await sleep(250);
    const closed = await p.evaluate(() => document.querySelector('input.ssg-cell-editor-input--date-time') === null);
    ok(`${tag}: 日を押すと確定して閉じ、セルにその日`, closed && (await text(2, app.date)).replaceAll('/', '-').includes(target ?? '?'), { target, cell: await text(2, app.date) });
    // Escape で書かない
    const keep = await text(3, app.date);
    await openEditor(3, app.date);
    await until(() => p.evaluate((sel) => document.querySelectorAll(sel).length, daySel), (n) => n >= 42);
    if (app.calendar === 'custom') {
      await p.locator('[data-app-calendar="editor"] [data-app-title]').click();
      await sleep(150);
      const months = await p.evaluate(() => document.querySelectorAll('[data-app-calendar="editor"] [data-app-cell]').length);
      ok(`${tag}: 見出しを押すと月の段(12 マス)・エディタは開いたまま`, months === 12 && (await p.evaluate(() => document.querySelector('input.ssg-cell-editor-input--date-time') !== null)), months);
    }
    await p.keyboard.press('Escape');
    await sleep(200);
    ok(`${tag}: Escape で閉じて書かない`, (await p.evaluate(() => document.querySelector('.ssg-date-editor-popover') === null)) && (await text(3, app.date)) === keep, await text(3, app.date));

    // ── 日時(S1 は時刻の入力欄なし、S3 は timeInput) ──
    if (app.datetime) {
      const original = await text(1, app.datetime);
      await openEditor(1, app.datetime);
      await until(() => p.evaluate(() => document.querySelectorAll('[data-app-calendar="editor"] [data-app-day]').length), (n) => n === 42);
      const day = await p.evaluate(() => [...document.querySelectorAll('[data-app-calendar="editor"] [data-app-day]')].filter((e) => !e.className.includes('opacity-40') && !e.classList.contains('is-out'))[5]?.getAttribute('data-app-day'));
      await p.locator(`[data-app-calendar="editor"] [data-app-day="${day}"]`).click();
      await sleep(200);
      const stillOpen = await p.evaluate(() => ({ open: document.querySelector('input.ssg-cell-editor-input--date-time') !== null, value: document.querySelector('input.ssg-cell-editor-input--date-time')?.value ?? null, time: document.querySelector('.ssg-date-editor-time-input')?.value ?? null }));
      ok(`${tag}: 日時は日を押しても開いたまま(日付だけ変わる)`, stillOpen.open && (stillOpen.value ?? '').replaceAll('/', '-').includes(day), { stillOpen, day, original });
      await p.screenshot({ path: `${OUT}/${tag}-2-datetime.png` });
      await p.keyboard.press('Enter');
      await sleep(250);
      ok(`${tag}: 日時は Enter で確定`, (await text(1, app.datetime)).replaceAll('/', '-').includes(day), await text(1, app.datetime));
    }

    // ── 候補の行 ──
    const options = () =>
      p.evaluate(() => {
        const list = [...document.querySelectorAll('[role="listbox"] [role="option"]')];
        return {
          count: list.length,
          heights: [...new Set(list.slice(0, 6).map((o) => Math.round(o.getBoundingClientRect().height)))],
          drawn: list.map((o) => o.querySelector('[data-app-option]')?.getAttribute('data-app-option') ?? null),
          labels: list.map((o) => o.textContent),
          hits: list.map((o) => [...o.querySelectorAll('.app-hit')].map((b) => b.textContent).join('|')),
          checks: list.map((o) => o.querySelector('.app-check')?.textContent ?? null),
          active: list.findIndex((o) => o.getAttribute('aria-selected') === 'true' || o.className.includes('--active')),
          clipped: list.slice(0, 6).some((o) => {
            const inner = o.querySelector('[data-app-option]');
            if (!inner) return false;
            const a = o.getBoundingClientRect();
            const b = inner.getBoundingClientRect();
            return b.bottom > a.bottom + 0.5 || b.top < a.top - 0.5 || b.right > a.right + 0.5;
          }),
        };
      });
    if (app.time) {
      const slot = await text(1, app.time);
      await openEditor(1, app.time);
      const times = await until(options, (v) => v.count > 0);
      ok(`${tag}: 時刻の一覧を描いた行(高さ ${app.optionHeight}px・切れない)`, times.drawn.every((d) => d === 'time') && times.heights.join() === String(app.optionHeight) && !times.clipped, { heights: times.heights, drawn: [...new Set(times.drawn)], clipped: times.clipped });
      await p.screenshot({ path: `${OUT}/${tag}-3-time.png` });
      await p.keyboard.press('ArrowDown');
      await sleep(100);
      await p.keyboard.press('Enter');
      await sleep(250);
      const next = await text(1, app.time);
      ok(`${tag}: 時刻の一覧は ↓ と Enter で次の時刻を書く`, next !== slot && /^\d{2}:\d{2}$/.test(next.trim()), { slot, next });
    }
    if (app.multi) {
      const before = await text(2, app.select);
      await openEditor(2, app.select);
      const multi = await until(options, (v) => v.count > 0);
      await p.keyboard.press('Space');
      await sleep(120);
      const toggled = await options();
      ok(`${tag}: 複数選択を描いた行(高さ ${app.optionHeight}px)、Space でハイライトの行の印が切り替わる`, multi.drawn.every((d) => d === 'tag') && multi.heights.join() === String(app.optionHeight) && multi.active >= 0 && toggled.checks[multi.active] !== multi.checks[multi.active], { active: multi.active, before: multi.checks, after: toggled.checks, heights: multi.heights });
      await p.screenshot({ path: `${OUT}/${tag}-4-multi.png` });
      await p.keyboard.press('Escape');
      await sleep(200);
      ok(`${tag}: 複数選択は Escape で書かない`, (await text(2, app.select)) === before, await text(2, app.select));
      await openEditor(2, app.select);
      await until(options, (v) => v.count > 0);
      await p.keyboard.press('Space');
      await sleep(100);
      await p.keyboard.press('Enter');
      await sleep(250);
      ok(`${tag}: 複数選択は Space と Enter で書く`, (await text(2, app.select)) !== before, { before, after: await text(2, app.select) });
    } else {
      await openEditor(1, app.select);
      const sel = await until(options, (v) => v.count > 0);
      ok(`${tag}: select を描いた行(高さ ${app.optionHeight}px・切れない)`, sel.drawn.every((d) => d !== null) && sel.heights.join() === String(app.optionHeight) && !sel.clipped, { count: sel.count, heights: sel.heights, drawn: [...new Set(sel.drawn)], clipped: sel.clipped });
      await p.screenshot({ path: `${OUT}/${tag}-4-select.png` });
      const index = sel.labels.findIndex((l) => l.includes(app.selectValueLabel));
      await p.locator('[role="listbox"] [role="option"]').nth(index).click();
      await sleep(250);
      ok(`${tag}: 描いた行を押すと確定して閉じる`, (await text(1, app.select)).includes(app.selectValueLabel) && (await options()).count === 0, await text(1, app.select));
      if (label === 'S1') {
        await openEditor(1, 'status');
        const st = await until(options, (v) => v.count > 0);
        ok(`${tag}: 2 つ目の select(状態)も描いた行・ハイライトの行だけ案内`, st.drawn.every((d) => d === 'status') && st.labels.filter((l) => l.includes('Enter')).length === 1, st.labels);
        await p.keyboard.press('Escape');
        await sleep(150);
      }
    }
    if (app.search) {
      await openEditor(1, app.search);
      await sleep(100);
      await p.keyboard.press('Control+a');
      await p.keyboard.type('ひか');
      const found = await until(options, (v) => v.count === 1 && v.hits[0] !== '', 2500);
      ok(`${tag}: 検索つき select(loadOptions)で読みから当たり、当たった所(ctx.match)を太字`, found.count === 1 && found.labels[0].includes('ひかり電機') && found.hits[0] === 'ひか' && found.drawn[0] === 'company', { count: found.count, labels: found.labels, hits: found.hits });
      await p.screenshot({ path: `${OUT}/${tag}-5-search.png` });
      await p.keyboard.press('Enter');
      await sleep(250);
      ok(`${tag}: 検索つき select は Enter で書き、セルは名前を出す`, (await text(1, app.search)).includes('ひかり電機'), await text(1, app.search));
      await openEditor(4, app.search);
      await p.keyboard.press('Control+a');
      await p.keyboard.type('名古屋');
      const byDesc = await until(options, (v) => v.count === 1 && v.hits[0] !== '', 2500);
      ok(`${tag}: 説明に当たったときは説明の当たった所を太字`, byDesc.count === 1 && byDesc.hits[0] === '名古屋' && byDesc.labels[0].includes('コバルト工業'), { labels: byDesc.labels, hits: byDesc.hits });
      await p.keyboard.press('Escape');
      await sleep(200);
    }

    // ── 列フィルターの日付の欄 ──
    await p.evaluate(() => window.scrollTo(0, 0));
    await cell(0, app.filterDate).click();
    await p.keyboard.press('Alt+ArrowDown');
    await p.waitForSelector('.ssg-menu-panel');
    await sleep(150);
    await p.locator('.ssg-menu-panel .ssg-menu-item', { hasText: app.english ? 'Filter' : 'フィルター' }).first().click();
    await p.waitForSelector('.ssg-filter-popover .ssg-dp-cal-btn', { timeout: 5000 });
    await sleep(200);
    await p.locator('.ssg-filter-popover .ssg-dp-cal-btn').first().click();
    const field = () =>
      p.evaluate(() => {
        const panel = document.querySelector('.ssg-dp-panel');
        const drawn = panel?.querySelector('[data-app-calendar]') ?? null;
        const active = document.activeElement;
        return {
          panel: panel !== null,
          popover: document.querySelector('.ssg-filter-popover') !== null,
          where: drawn?.getAttribute('data-app-calendar') ?? null,
          tabindex: drawn?.querySelector('[data-app-day]')?.getAttribute('tabindex') ?? null,
          dayNums: [...(panel?.querySelectorAll('.ssg-dp-day [data-app-day]') ?? [])].map((e) => e.getAttribute('data-app-where')),
          inputs: [...document.querySelectorAll('.ssg-filter-popover .ssg-dp-input')].map((i) => i.value),
          focus: active?.classList.contains('ssg-dp-input') ? 'input' : active?.closest('[data-app-calendar]') ? 'calendar' : active?.closest('.ssg-dp-panel') ? 'panel' : active?.tagName ?? null,
        };
      });
    const f1 = await until(field, (v) => v.panel && (v.where !== null || v.dayNums.length > 0));
    if (app.calendar === 'custom') {
      ok(`${tag}: 列フィルターの日付の欄でも描いたカレンダー(where filter・ボタンは Tab で届く)`, f1.where === 'filter' && f1.tabindex === '0', f1);
      await p.evaluate(() => document.querySelector('.ssg-filter-popover .ssg-dp-input')?.focus());
      // 入力欄 → カレンダーを開くボタン → 描いたカレンダーのボタン の順
      let tabs = 0;
      while (tabs < 4 && (await field()).focus !== 'calendar') {
        await p.keyboard.press('Tab');
        await sleep(80);
        tabs += 1;
      }
      ok(`${tag}: 欄の入力欄から Tab で描いたカレンダーのボタンへ届く`, (await field()).focus === 'calendar' && tabs <= 2, { tabs, focus: (await field()).focus });
    } else {
      ok(`${tag}: 列フィルターの日付の欄でも日のマスの中身を描く(where filter)`, f1.dayNums.length === 42 && f1.dayNums.every((w) => w === 'filter'), f1.dayNums.length);
    }
    await p.screenshot({ path: `${OUT}/${tag}-6-filter.png` });
    const fday = await p.evaluate((custom) => {
      if (custom) return [...document.querySelectorAll('.ssg-dp-panel [data-app-day]')].filter((e) => !e.className.includes('opacity-40') && !e.classList.contains('is-out'))[7]?.getAttribute('data-app-day');
      return [...document.querySelectorAll('.ssg-dp-panel .ssg-dp-day:not(.ssg-dp-day--out) [data-app-day]')][7]?.getAttribute('data-app-day');
    }, app.calendar === 'custom');
    await p.locator(app.calendar === 'custom' ? `.ssg-dp-panel [data-app-day="${fday}"]` : `.ssg-dp-panel .ssg-dp-day:has([data-app-day="${fday}"])`).first().click();
    await sleep(250);
    const f2 = await field();
    ok(`${tag}: 日を押すと欄に入れてカレンダーを閉じ、フォーカスは欄の入力欄`, !f2.panel && f2.popover && f2.inputs.some((v) => v.replaceAll('/', '-').includes(fday ?? '?')) && f2.focus === 'input', { f2, fday });
    await p.locator('.ssg-filter-popover .ssg-dp-cal-btn').first().click();
    await until(field, (v) => v.panel);
    await p.evaluate(() => document.querySelector('.ssg-filter-popover .ssg-dp-input')?.focus());
    await p.keyboard.press('Escape');
    await sleep(200);
    const f3 = await field();
    ok(`${tag}: Escape はカレンダーだけ閉じる(フィルターの画面は開いたまま)`, !f3.panel && f3.popover, f3);
    await p.keyboard.press('Escape');
    await sleep(200);
    ok(`${tag}: もう一度 Escape でフィルターの画面も閉じる`, !(await field()).popover);

    ok(`${tag}: コンソールにエラーと警告が無い`, logs.length === 0, logs.slice(0, 6));
    await p.close();
  }
}

(async () => {
  const browser = await chromium.launch();
  for (const spec of process.argv.slice(2)) {
    const [label, url] = spec.split('=');
    try {
      await run(browser, label, url);
    } catch (error) {
      ok(`${label}: 例外なく最後まで`, false, String(error).slice(0, 400));
    }
  }
  await browser.close();
  console.log(fails === 0 ? 'ALL PASS' : `${fails} FAIL`);
  process.exit(fails === 0 ? 0 : 1);
})();