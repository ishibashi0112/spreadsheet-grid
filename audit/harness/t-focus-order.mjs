// 追加(2.12.0 / アクセシビリティ): フォーカスの順番と閉じ込め(WCAG 2.4.3 / 2.1.2)の実ブラウザでの確かめ。
//   - 表の前 → 表の部品 → 表の後ろへ Tab で出られる(止まりの数も控える)・Shift+Tab で同じ道を戻れる
//   - 止まる順番が見た目の並び(上から下・左から右)と同じ
//   - 開いた画面(列メニュー・列フィルター・ツールパネル・右クリックのメニュー・メモ・検索バー)は Escape で閉じ、フォーカスは開いた所へ戻る
//   使い方: node audit/harness/t-focus-order.mjs(ONLY=page / popups / hidden)
import { open, check, summary, waitIdle, unexpectedPageErrors, header } from './pw.mjs';

const only = process.env.ONLY;
const VERBOSE = process.env.VERBOSE === '1';

const where = (page) =>
  page.evaluate(() => {
    let el = document.activeElement;
    if (el === null || el === document.body) {
      return { name: 'body', x: 0, y: 0, part: 'body' };
    }
    const r = el.getBoundingClientRect();
    const cls = [...el.classList].filter((c) => c.startsWith('ssg-')).slice(0, 2).join('.');
    const parts = ['.ssg-shell', '.ssg-bar', '.ssg-find-bar', '.ssg-toolpanel', '.ssg-menu-panel', '.ssg-popover', '.ssg-filter-popover', '.ssg-root'];
    return {
      name: el.id !== '' && !el.id.startsWith('ssg') && !/^[:«_]/.test(el.id) ? `#${el.id}` : `${el.tagName.toLowerCase()}.${cls}「${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 18)}」`,
      x: Math.round(r.x), y: Math.round(r.y), h: Math.round(r.height), w: Math.round(r.width),
      part: parts.find((p) => el.closest(p)) ?? 'other',
      visible: r.width > 0 && r.height > 0,
    };
  });

/** key を押し続けて until へ着くまでの道筋(max 回で打ち切り = 閉じ込め)。 */
const walk = async (page, key, until, max = 60) => {
  const trail = [];
  for (let i = 0; i < max; i += 1) {
    await page.keyboard.press(key);
    await page.waitForTimeout(25);
    const at = await where(page);
    trail.push(at);
    if (at.name === until) {
      return { trail, reached: true };
    }
  }
  return { trail, reached: false };
};
/** 見た目の並び(上から下・同じ高さなら左から右)から外れる所。同じ高さ = 縦に半分より多く重なる。 */
const outOfOrder = (trail) => {
  const bad = [];
  for (let i = 1; i < trail.length; i += 1) {
    const a = trail[i - 1];
    const b = trail[i];
    const overlap = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    const sameRow = overlap > Math.min(a.h, b.h) / 2;
    if (sameRow ? b.x < a.x : b.y + b.h <= a.y) {
      bad.push(`${a.name}(${a.x},${a.y}) → ${b.name}(${b.x},${b.y})`);
    }
  }
  return bad;
};

const PAGES = [
  ['basic', {}, ''],
  ['basic', { totalRow: true, pagination: { pageSize: 20 }, find: true }, 'n=60', '合計行・ページ送り'],
  ['basic', { headerFilters: true, showFilterChipBar: true }, 'n=60', '見出しのフィルター欄'],
  ['basic', { enableRowSelection: true, newRow: true }, 'n=5', '行の選択・入力行'],
  ['basic', { readOnly: true }, 'n=30', '読み取り専用'],
  ['basic', { loading: true }, 'n=30', '読み込み中'],
  ['detail', {}, ''],
  ['groups', {}, ''],
  ['grouping', {}, ''],
  ['tree', {}, ''],
  ['label', {}, ''],
  ['rowdrag', {}, 'n=30'],
  ['ssrm', {}, ''],
];

const addBefore = (page) =>
  page.evaluate(() => {
    const before = document.createElement('button');
    before.id = 'before-grid';
    before.textContent = 'before';
    document.body.prepend(before);
    before.focus();
  });

if (only === undefined || only === 'page') {
  for (const [scenario, props, query, name] of PAGES) {
    const { page, close, pageErrors } = await open(scenario, { query, viewport: { width: 1200, height: 760 } });
    const label = name ?? scenario;
    await page.evaluate((next) => {
      const extra = next.newRow === true ? { newRow: { createRow: () => ({ id: `new-${Math.random()}` }) } } : {};
      window.__setProps({ ...next, ...extra });
    }, props);
    await page.waitForTimeout(150);
    // 表の中を 1 つ押しておく(使っている途中の形。何も押していない形は「はじめて入る」で見る)
    await page.locator('.ssg-body-cell[data-ssg-col-key]').nth(2).click({ force: true, timeout: 3000 }).catch(() => {});
    if (!(await page.locator('.ssg-root').count())) {
      check(`${label}: 表がある`, false);
      await close();
      continue;
    }
    await addBefore(page);
    const forward = await walk(page, 'Tab', '#after-grid');
    const stops = forward.trail.slice(0, -1);
    check(`${label}: Tab で表の後ろまで出られる(止まり ${stops.length})`, forward.reached, forward.reached ? undefined : forward.trail.slice(-6).map((t) => t.name));
    const inRoot = stops.filter((s) => s.part !== 'other' && s.part !== 'body');
    const bad = outOfOrder(inRoot);
    check(`${label}: 止まる順番が見た目の並びと同じ`, bad.length === 0, bad);
    check(`${label}: 見えない所で止まらない`, stops.every((s) => s.visible), stops.filter((s) => !s.visible).map((s) => s.name));
    if (VERBOSE) {
      console.log(stops.map((s) => `    ${s.part} ${s.name}`).join('\n'));
    }
    const back = await walk(page, 'Shift+Tab', '#before-grid');
    check(`${label}: Shift+Tab で表の前まで戻れる(止まり ${back.trail.length - 1})`, back.reached, back.reached ? undefined : back.trail.slice(-6).map((t) => t.name));
    check(`${label}: ページのエラーなし`, unexpectedPageErrors(pageErrors).length === 0, pageErrors);
    await close();
  }
}

if (only === undefined || only === 'popups') {
  /** open → Tab を 1 周分押しても画面の中か外へ出るだけ(止まり続けない)→ Escape で閉じ、フォーカスが戻る。 */
  const popup = async (label, scenario, query, { opener, panel, openWith, props = {} }) => {
    if (process.env.POPUP !== undefined && !label.includes(process.env.POPUP)) return;
    const { page, close, pageErrors } = await open(scenario, { query, viewport: { width: 1200, height: 760 } });
    await page.evaluate((next) => window.__setProps({ find: { replace: true }, enableContextMenu: 'standard', onCellNotesChange: () => {}, ...next }), props);
    await openWith(page);
    await page.waitForSelector(panel);
    await page.waitForTimeout(150);
    const inside = await page.evaluate((p) => document.querySelector(p)?.contains(document.activeElement) ?? false, panel);
    check(`${label}: 開くとフォーカスが中へ入る`, inside, await where(page));
    const seen = [];
    for (let i = 0; i < 70; i += 1) {
      const at = await where(page);
      if (seen.includes(at.name + at.x + ',' + at.y)) break;
      seen.push(at.name + at.x + ',' + at.y);
      await page.keyboard.press('Tab');
      await page.waitForTimeout(20);
    }
    const stillOpen = (await page.locator(panel).count()) > 0;
    if (VERBOSE) console.log(`    Tab ${seen.length}: ${seen.slice(0, 14).join(' / ')}`);
    if (stillOpen) {
      await page.evaluate((p) => {
        const root = document.querySelector(p);
        if (root && !root.contains(document.activeElement)) root.querySelector('button, input, [tabindex]')?.focus();
      }, panel);
    } else {
      await openWith(page);
      await page.waitForSelector(panel);
      await page.waitForTimeout(150);
    }
    await page.keyboard.press('Escape');
    await waitIdle(page);
    await page.waitForTimeout(200);
    check(`${label}: Escape で閉じる`, (await page.locator(panel).count()) === 0);
    const after = await page.evaluate((o) => {
      const el = document.activeElement;
      return el !== null && el !== document.body && el.closest(o) !== null;
    }, opener);
    check(`${label}: 閉じるとフォーカスが開いた所へ戻る`, after, await where(page));
    check(`${label}: ページのエラーなし`, unexpectedPageErrors(pageErrors).length === 0, pageErrors);
    await close();
  };
  const cellKey = (keys) => async (page) => {
    await page.locator('.ssg-body-cell[data-ssg-col-key]').nth(3).click();
    await page.keyboard.press(keys);
  };
  await popup('列メニュー(⋮)', 'basic', '', {
    opener: '.ssg-shell', panel: '.ssg-menu-panel',
    openWith: async (page) => { await header(page, 'name').hover(); await header(page, 'name').locator('.ssg-icon-btn').click(); },
  });
  await popup('列メニュー(Alt+↓)', 'basic', '', { opener: '.ssg-shell', panel: '.ssg-menu-panel', openWith: cellKey('Alt+ArrowDown') });
  await popup('右クリックのメニュー(Shift+F10)', 'rowdrag', 'n=30', { opener: '.ssg-shell', panel: '.ssg-menu-panel', openWith: cellKey('Shift+F10') });
  await popup('検索バー(Ctrl+F)', 'basic', '', { opener: '.ssg-shell', panel: '.ssg-find-bar', openWith: cellKey('Control+f') });
  await popup('検索と置換(Ctrl+H)', 'basic', '', { opener: '.ssg-shell', panel: '.ssg-find-bar', openWith: cellKey('Control+h') });
  await popup('ツールパネル', 'basic', '', {
    opener: 'button.ssg-bar-chip', panel: '.ssg-toolpanel',
    openWith: async (page) => { await page.locator('.ssg-root button.ssg-bar-chip').first().focus(); await page.keyboard.press('Enter'); },
  });
  await popup('メモ(Shift+F2)', 'basic', '', { opener: '.ssg-shell', panel: '.ssg-note-editor', openWith: cellKey('Shift+F2'), props: { cellNotes: [] } });
  await popup('列フィルター', 'basic', '', {
    opener: '.ssg-shell', panel: '.ssg-filter-popover',
    openWith: async (page) => {
      await cellKey('Alt+ArrowDown')(page);
      await page.locator('.ssg-menu-panel [role="menuitem"]', { hasText: 'フィルター' }).first().focus();
      await page.keyboard.press('Enter');
    },
  });
}

if (!only || only === 'hidden') {
  // 検索バーに隠れたセル(WCAG 2.4.11)と、列フィルターの読めない値(3.3.1)。
  const { page, close, pageErrors } = await open('basic', { viewport: { width: 1400, height: 900 } });
  await page.evaluate(() => window.__setProps({ find: { replace: true } }));
  await waitIdle(page);
  await page.locator('.ssg-body-cell[data-ssg-col-key="name"]').nth(1).click();
  await page.keyboard.press('Control+h');
  await page.waitForSelector('.ssg-find-bar');
  await page.locator('.ssg-body-cell[data-ssg-col-key="name"]').nth(1).click();
  await page.keyboard.press('Escape');
  await waitIdle(page);
  const after = await page.evaluate(() => ({
    bar: document.querySelector('.ssg-find-bar') !== null,
    focus: document.activeElement?.closest('.ssg-root') !== null,
    active: document.querySelector('.ssg-root')?.getAttribute('data-ssg-has-active-cell') ?? document.querySelector('[data-ssg-has-active-cell]') !== null,
  }));
  check('表のセルにいるまま Escape で検索バーが閉じ、フォーカスは表に残る', !after.bar && after.focus, JSON.stringify(after));

  for (const [key, label] of [['qty', '条件の値'], ['date', '開始日']]) {
    await header(page, key).hover();
    await header(page, key).locator('[data-ssg-tooltip="列メニュー"]').first().click();
    await page.locator('.ssg-menu-panel [role="menuitem"]', { hasText: 'フィルター' }).first().click();
    const input = page.locator(`.ssg-filter-popover input[aria-label="${label}"]`).first();
    await input.fill('abc');
    if (key === 'date') {
      await page.locator('.ssg-filter-popover input[aria-label="終了日"]').first().focus();
    }
    await page.waitForTimeout(600);
    const said = await input.evaluate((el) => ({
      invalid: el.getAttribute('aria-invalid'),
      reason: document.getElementById(el.getAttribute('aria-describedby') ?? '')?.textContent ?? null,
    }));
    check(`列フィルター ${key}: 読めない値の理由が欄に結び付いている`, said.invalid === 'true' && (said.reason ?? '').includes('入力してください'), JSON.stringify(said));
    if (key === 'qty') {
      await input.press('Enter');
      await waitIdle(page);
      check('列フィルター qty: 読めない値のまま Enter で適用しても閉じない', (await page.locator('.ssg-filter-popover').count()) === 1);
    }
    await page.keyboard.press('Escape');
    await waitIdle(page);
  }
  const errors = unexpectedPageErrors(pageErrors);
  check('ページの例外なし', errors.length === 0, JSON.stringify(errors).slice(0, 200));
  await close();
}
summary();