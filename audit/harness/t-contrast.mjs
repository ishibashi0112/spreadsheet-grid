// 追加(2026-12-31 / アクセシビリティ): 既定の色のまま、画面に出る文字と印が WCAG 2.2 の AA の濃さに届いているかを実測する。
//   文字 4.5:1(1.4.3)、印・チェックボックス・入力欄の枠 3:1(1.4.11)。測り方は contrast.mjs(画面の画像から下の色を読むので、
//   選択範囲・行ホバー・重なった面の上の文字も分かる)。画面を 1 つずつ出し、ライトとダークの両方で測る。
//   押せない部品(disabled / aria-disabled)は基準の対象外。装飾だけの印は DECORATIVE に理由を書いて外す。
//   Chromium だけ(画像を読むため)。CSS は React 版と Solid 版で同じなので、DOM の形が違う所だけ Solid 版でも回す。
//   SSG_CONTRAST_THEME=mantine|heroui|shadcn|astryx でデザインシステムのテーマ(themes/<名前>.css)を当てて測る(website の依存の
//   CSS を読む)。ONLY=<部の名前の一部>、VERBOSE=1 で届かないものを全部、COVERAGE=1 で一度も測れなかったクラスを出す。
import { readFileSync } from 'node:fs';
import { open, check, skip, summary, waitIdle, unexpectedPageErrors, cell, focusGrid, scrollTo, BROWSER, OUT, FRAMEWORK } from './pw.mjs';
import { failuresOf, measureContrast } from './contrast.mjs';
import { measureFocus, measureNames, measureReflow, measureSpacing, measureTargets } from './a11y-layout.mjs';
import { createHand } from './finger.mjs';

const THEME = process.env.SSG_CONTRAST_THEME ?? '';
const only = process.env.ONLY;
// LAYOUT=size(押せる所の大きさ)/ spacing(文字の間隔)/ focus(フォーカスの見え方)/ reflow(幅 320px)/ names(名前と見えている文字)で、色の代わりに同じ画面で測る
//   (a11y-layout.mjs)。
const LAYOUT = process.env.LAYOUT ?? '';
const LAYOUTS = {
  size: { title: '押せる所の大きさ', measure: measureTargets },
  spacing: { title: '文字の間隔を広げても切れない', measure: measureSpacing },
  focus: { title: 'フォーカスが見える', measure: measureFocus },
  reflow: { title: '幅 320px に収まる', measure: measureReflow },
  names: { title: '名前に見えている文字が入っている・選んだ状態が色だけでない', measure: measureNames },
};
const seen = new Set();

// 装飾だけの印・同じことを別の濃い文字や形で伝えているもの(1.4.11 の対象外)。
const DECORATIVE = [
  // カードの編集画面の欄どうしの区切りの線(スマホの設定の画面と同じ形)。欄は見出しの文字と値で分かり、行のどこを押しても入力できる。
  { kind: 'edge', where: '.ssg-card-field' },
];
const isDecorative = (item) => !item.where.startsWith('.ssg-') || DECORATIVE.some((rule) => item.kind === rule.kind && item.where.includes(rule.where));

// ---------- テーマの切り替え ----------
const repo = new URL('../../', import.meta.url);
const css = (path) => readFileSync(new URL(path, repo), 'utf8');
const THEMES = {
  mantine: {
    sheets: () => [css('website/node_modules/@mantine/core/styles.css'), css('packages/react/src/themes/mantine.css')],
    apply: (mode) => document.documentElement.setAttribute('data-mantine-color-scheme', mode),
  },
  heroui: {
    sheets: () => [css('website/node_modules/@heroui/styles/dist/themes/default/variables.css'), css('packages/react/src/themes/heroui.css')],
    apply: (mode) => { document.documentElement.className = mode; document.documentElement.setAttribute('data-theme', mode); },
  },
  shadcn: {
    sheets: () => [css('website/components/demo/design-systems/shadcn-frame.css').replace("@import 'tailwindcss';", ''), css('packages/react/src/themes/shadcn.css')],
    apply: (mode) => { document.documentElement.className = mode; },
  },
  astryx: {
    sheets: () => [css('website/node_modules/@astryxdesign/core/dist/astryx.css'), css('website/node_modules/@astryxdesign/theme-neutral/dist/theme.css'), css('packages/react/src/themes/astryx.css')],
    apply: (mode) => { document.documentElement.setAttribute('data-astryx-theme', 'neutral'); document.documentElement.setAttribute('data-theme', mode); document.documentElement.style.colorScheme = mode; },
  },
};
const setMode = async (page, mode) => {
  if (THEME === '') {
    await page.evaluate((theme) => window.__setProps({ theme }), mode);
  } else {
    await page.evaluate(THEMES[THEME].apply, mode);
    await page.evaluate((theme) => document.documentElement.classList.toggle('dark', theme === 'dark'), mode);
  }
  await waitIdle(page, 60);
};
const prepare = async (page) => {
  if (THEME === '') return;
  for (const content of THEMES[THEME].sheets()) await page.addStyleTag({ content });
  await page.evaluate(() => window.__setProps({ theme: 'class' }));
};

// デザインシステムの「主の色の塗り + その上の文字」(主ボタン・選んだ日・件数の丸)は、デザインシステムが決めた組み合わせをそのまま使う
//   (Mantine の青は 3.6:1、HeroUI の青は 3.6:1)。グリッドが決めた色ではないので、テーマを測るときは数えない(文書に書く)。
//   主の色そのものの枠と印(フォーカスの枠・✓)も同じ(Mantine のダークの青は見出しの地の上で 2.8:1)。
const brandPair = (page) =>
  page.evaluate(() => {
    const root = document.querySelector('.ssg-root');
    const probe = root.appendChild(document.createElement('i'));
    const context = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
    const read = (value) => {
      probe.style.color = value;
      context.fillStyle = getComputedStyle(probe).color;
      context.fillRect(0, 0, 1, 1);
      return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const pair = { fg: read('var(--ssg-ds-accent-contrast)'), bg: read('var(--ssg-ds-accent)') };
    probe.remove();
    return pair;
  });
const near = (hex, rgb) => rgb.every((value, i) => Math.abs(value - parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)) <= 6);

// AXE_PATH=<axe-core の axe.min.js> のときは、濃さの代わりに同じ画面を axe の全部の規則(濃さを除く)で調べる。
const AXE_PATH = process.env.AXE_PATH ?? '';
const axeSnap = async (page, name, root) => {
  if (!(await page.evaluate(() => 'axe' in window))) await page.addScriptTag({ content: readFileSync(AXE_PATH, 'utf8') });
  const violations = await page.evaluate(async (selector) => {
    const found = await window.axe.run(selector ? { include: [selector] } : { include: ['.ssg-root', '.ssg-popover', '.ssg-menu-panel', '.ssg-filter-popover', '.ssg-select-editor-popover', '.ssg-touch-panel', '.ssg-card-form', '.ssg-tooltip'].filter((s) => document.querySelector(s)).map((s) => [s]) }, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } }, resultTypes: ['violations'] });
    return found.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, target: v.nodes[0].target.join(' '), html: v.nodes[0].html.slice(0, 160), summary: v.nodes[0].failureSummary?.split('\n').slice(1, 3).join(' ').trim() }));
  }, root);
  for (const v of violations) failed.push({ name, mode: 'axe', kind: v.id, ratio: v.impact, fg: String(v.nodes), bg: '', where: v.target, text: `${v.summary} ${v.html}` });
  check(`${name}: axe`, violations.length === 0, violations.map((v) => `${v.id}(${v.impact})x${v.nodes}`));
};

// 1 つの画面をライトとダークで測る。
const failed = [];
const layoutSnap = async (page, name) => {
  const { count, bad } = await LAYOUTS[LAYOUT].measure(page);
  for (const item of bad) failed.push({ name, mode: LAYOUT, kind: '', ratio: item.size, fg: '', bg: item.clash, where: item.where, text: item.label });
  check(`${name}: ${LAYOUTS[LAYOUT].title}(${count} か所)`, bad.length === 0, [...new Set(bad.map((b) => `${b.where} ${b.size} ← ${b.clash}`))].slice(0, 8));
};
const snap = async (page, name, { modes = ['light', 'dark'], root } = {}) => {
  if (LAYOUT !== '') return layoutSnap(page, name);
  if (AXE_PATH) return axeSnap(page, name, root);
  for (const mode of modes) {
    await setMode(page, mode);
    const items = (await measureContrast(page, { root })).filter((item) => !isDecorative(item));
    if (process.env.COVERAGE) for (const item of items) item.where.split('.').forEach((c) => seen.add(c));
    const pair = THEME === '' ? null : await brandPair(page);
    const bad = failuresOf(items).filter((item) => pair === null || !((near(item.fg, pair.fg) && near(item.bg, pair.bg)) || (item.kind !== 'text' && near(item.fg, pair.bg))));
    for (const item of bad) failed.push({ name, mode, ...item });
    check(`${name}(${mode === 'light' ? 'ライト' : 'ダーク'}): 文字と印の濃さ(${items.length} か所)`, items.length > 0 && bad.length === 0, bad.map((b) => `${b.where} 「${b.text}」 ${b.fg} / ${b.bg} = ${b.ratio}`).slice(0, 6));
    if (process.env.SHOTS) await page.screenshot({ path: `${OUT}contrast-${FRAMEWORK}${THEME ? `-${THEME}` : ''}-${name.replace(/[^\p{L}\p{N}]+/gu, '_')}-${mode}.png` });
  }
  await setMode(page, 'light');
};

// ---------- 部品 ----------
const setProps = async (page, props) => {
  await page.evaluate((patch) => window.__setProps(patch), props);
  await waitIdle(page, 200);
};
const setPropsIn = async (page, fn, arg) => {
  await page.evaluate(fn, arg);
  await waitIdle(page, 250);
};
const active = async (page, row, key) => {
  await page.evaluate(({ row, key }) => { window.__grid.setActiveCell({ row, col: window.__grid.getColIndex(key) }, { scrollIntoView: true }); window.__grid.focus(); }, { row, key });
  await waitIdle(page, 100);
};
const select = async (page, r0, c0, r1, c1) => {
  await page.evaluate(({ r0, c0, r1, c1 }) => window.__grid.selectRange({ start: { row: r0, col: window.__grid.getColIndex(c0) }, end: { row: r1, col: window.__grid.getColIndex(c1) } }), { r0, c0, r1, c1 });
  await waitIdle(page, 150);
};
const press = async (page, key, ms = 150) => {
  await page.keyboard.press(key);
  await waitIdle(page, ms);
};
const openMenu = async (page, key) => {
  await active(page, 0, key);
  await page.keyboard.press('Alt+ArrowDown');
  await page.waitForSelector('.ssg-menu-panel');
  await waitIdle(page, 150);
};
const openFilter = async (page, key) => {
  await openMenu(page, key);
  await page.locator('.ssg-menu-panel .ssg-menu-item', { hasText: 'フィルター…' }).first().click();
  await page.waitForSelector('.ssg-filter-popover');
  await waitIdle(page, 250);
};
const edit = async (page, row, key, wait = 250) => {
  await active(page, row, key);
  await page.keyboard.press('F2');
  await waitIdle(page, wait);
};
const hover = async (page, row, key) => {
  const box = await cell(page, row, key).boundingBox();
  await page.mouse.move(box.x + 8, box.y + box.height / 2);
  await waitIdle(page, 120);
};

const parts = [];
const part = (name, scenario, options, run) => parts.push({ name, scenario, options, run });
const WIDE = { width: 1600, height: 900 };

// ---------- 本体 ----------
part('ふつうの表', 'basic', { query: 'n=60', viewport: WIDE }, async (page) => {
  await setPropsIn(page, () => {
    window.__setRows(window.__rows().map((row, i) => (i === 3 ? { ...row, name: '', qty: -5 } : row)));
    return window.__setProps({ rowSelection: 'multiple', totalRow: true, fillHandle: true, hoverHighlight: 'cross', pinnedTopRows: [{ ...window.__rows()[0], name: '固定の行' }], pinnedBottomRows: [{ ...window.__rows()[1], name: '下の固定の行' }] });
  });
  await select(page, 2, 'name', 5, 'category');
  await hover(page, 7, 'name');
  await snap(page, '本体(範囲・合計行・固定行・エラー)');
  await hover(page, 4, 'qty');
  await snap(page, '本体(範囲の上のホバー)');
  await page.evaluate(() => { window.__grid.selectRange({ start: { row: 1, col: 0 }, end: { row: 1, col: 99 } }); });
  await focusGrid(page);
  await press(page, 'Control+a');
  await snap(page, '本体(全部を選ぶ)');
});
part('読み取り専用', 'basic', { query: 'n=60', viewport: WIDE }, async (page) => {
  await setPropsIn(page, () => {
    window.__setColumns(window.__columns().map((c) => (['name', 'price', 'date', 'category'].includes(c.key) ? { ...c, editable: false } : c)));
    return window.__setProps({ dimReadOnlyCells: true, hoverHighlight: 'cross' });
  });
  await select(page, 2, 'name', 5, 'category');
  await hover(page, 7, 'name');
  await snap(page, '読み取り専用の列');
  await setProps(page, { readOnly: true });
  await hover(page, 3, 'price');
  await snap(page, '表ごと読み取り専用');
});
part('絞り込みと並べ替え', 'basic', { query: 'n=60', viewport: WIDE }, async (page) => {
  await setProps(page, { showFilterChipBar: true, headerFilters: { operators: true }, filterConditions: 2, enableAdvancedFilter: true });
  await snap(page, '見出しのフィルター欄(空)');
  await page.evaluate(() => window.__grid.applyState({ filters: { globalText: 'item', columnFilters: { status: { kind: 'select', value: 'open' }, name: { kind: 'text', value: 'item' } } }, sort: [{ columnKey: 'id', direction: 'asc' }, { columnKey: 'price', direction: 'desc' }] }));
  await waitIdle(page, 300);
  await snap(page, '見出しのフィルター欄(条件あり・チップ)');
  await page.locator('.ssg-header-filter-row [data-ssg-header-filter-key="price"] input').first().fill('>>');
  await waitIdle(page, 450);
  await snap(page, '見出しのフィルター欄(読めない式)');
  await page.evaluate(() => window.__grid.applyState({ filters: { globalText: 'zzzz', columnFilters: {} } }));
  await waitIdle(page, 300);
  await snap(page, '絞り込んで 0 件');
});
part('列のメニューとフィルター画面', 'basic', { query: 'n=60', viewport: WIDE }, async (page) => {
  await setProps(page, { filterConditions: 2 });
  await openMenu(page, 'name');
  await snap(page, '列のメニュー');
  const pin = page.locator('.ssg-menu-panel .ssg-menu-item', { hasText: '列の固定' }).first();
  if (await pin.count()) {
    await pin.hover();
    await waitIdle(page, 350);
    await snap(page, '列の固定の小メニュー');
  }
  await press(page, 'Escape');
  await press(page, 'Escape');
  for (const key of ['id', 'name', 'qty', 'category', 'date', 'note', 'score', 'status']) {
    await openFilter(page, key);
    await snap(page, `フィルター画面 ${key}`);
    if (key === 'name') {
      const add = page.locator('.ssg-filter-add-cond').first();
      if (await add.count()) {
        await add.click();
        await waitIdle(page, 200);
        await snap(page, 'フィルター画面(2 つ目の条件)');
      }
    }
    if (key === 'category') {
      await page.locator('.ssg-filter-popover input:not([type=checkbox])').first().fill('zzz').catch(() => {});
      await waitIdle(page, 250);
      await snap(page, 'フィルター画面(候補が無い)');
    }
    if (key === 'date') {
      await page.locator('.ssg-filter-popover .ssg-dp-cal-btn').first().click();
      await waitIdle(page, 250);
      await snap(page, 'フィルター画面のカレンダー');
      await page.locator('.ssg-dp-nav-title').click();
      await waitIdle(page, 150);
      await snap(page, 'フィルター画面のカレンダー(月)');
      await page.locator('.ssg-dp-nav-title').click();
      await waitIdle(page, 150);
      await snap(page, 'フィルター画面のカレンダー(年)');
      await press(page, 'Escape');
    }
    if (key === 'qty') {
      await page.locator('.ssg-filter-popover input:not([type=checkbox])').first().fill('abc').catch(() => {});
      // 赤い枠と理由は打ち終わってから出るので、出るのを待つ(出る前と後の 2 枚を比べて、枠の色を下の色と読まないように)。
      await page.locator('.ssg-filter-popover input[aria-invalid="true"]').waitFor({ timeout: 3000 }).catch(() => {});
      await waitIdle(page, 250);
      await snap(page, 'フィルター画面(読めない数)');
    }
    await press(page, 'Escape');
    await press(page, 'Escape');
  }
});
part('候補を取る画面', 'basic', { query: 'n=60', viewport: WIDE }, async (page) => {
  await setPropsIn(page, () => window.__setProps({ getFilterOptions: () => new Promise(() => {}) }));
  await openFilter(page, 'category');
  await snap(page, 'フィルター画面(候補を取得中)');
  await press(page, 'Escape');
  await setPropsIn(page, () => window.__setProps({ getFilterOptions: () => Promise.reject(new Error('失敗')) }));
  await openFilter(page, 'category');
  await waitIdle(page, 300);
  await snap(page, 'フィルター画面(候補の取得に失敗)');
});
part('ツールパネル', 'basic', { query: 'n=60', viewport: WIDE }, async (page) => {
  await setProps(page, { enableAdvancedFilter: true });
  await page.evaluate(() => window.__grid.applyState({ filters: { globalText: 'item', columnFilters: { status: { kind: 'select', value: 'open' }, secret: { kind: 'text', value: 's' } } }, sort: [{ columnKey: 'id', direction: 'asc' }] }));
  await page.evaluate(() => window.__grid.openFilterManager());
  await page.waitForSelector('.ssg-toolpanel-seg button');
  const tabs = page.locator('.ssg-toolpanel-seg button');
  for (let i = 0; i < (await tabs.count()); i += 1) {
    await tabs.nth(i).click();
    await waitIdle(page, 300);
    await snap(page, `ツールパネルのタブ ${i + 1}`);
  }
  await page.locator('.ssg-toolpanel-seg button').first().click();
  const search = page.locator('.ssg-chooser-search-input').first();
  if (await search.count()) {
    await search.fill('zzz');
    await waitIdle(page, 200);
    await snap(page, 'ツールパネル(列が見つからない)');
  }
  await page.evaluate(() => window.__grid.applyState({ filters: { globalText: '', columnFilters: {} }, sort: [] }));
  for (let i = 0; i < (await tabs.count()); i += 1) {
    await tabs.nth(i).click();
    await waitIdle(page, 250);
    await snap(page, `ツールパネルのタブ ${i + 1}(条件なし)`);
  }
});
part('詳細フィルター', 'basic', { query: 'n=60', viewport: WIDE }, async (page) => {
  await setProps(page, { enableAdvancedFilter: true, showFilterChipBar: true });
  await page.evaluate(() => window.__grid.openAdvancedFilter());
  await page.waitForSelector('.ssg-advanced-filter');
  await waitIdle(page, 250);
  await snap(page, '詳細フィルター(空)');
  const add = page.locator('.ssg-advanced-filter .ssg-advanced-filter-add-button');
  await add.first().click();
  await waitIdle(page, 150);
  await add.last().click();
  await waitIdle(page, 150);
  await snap(page, '詳細フィルター(組み立て中)');
  await page.evaluate(() => window.__grid.applyState({ filters: { globalText: '', columnFilters: {}, advancedFilter: { join: 'and', items: [{ columnKey: 'name', filter: { kind: 'text', value: 'item' } }] } } }));
  await waitIdle(page, 300);
  await snap(page, '詳細フィルター(適用)');
});
part('右クリックのメニュー', 'basic', { query: 'n=60&tc=1', viewport: WIDE }, async (page) => {
  await setPropsIn(page, () => window.__setProps({ enableContextMenu: 'standard', getContextMenuItems: undefined, cellNotes: [{ rowKey: 2, columnKey: 'name', text: 'メモです' }], onCellNotesChange: () => {} }));
  await cell(page, 2, 'name').click({ button: 'right' });
  await page.waitForSelector('.ssg-menu-panel');
  await waitIdle(page, 200);
  await page.locator('.ssg-menu-panel [role="menuitem"]').nth(2).hover();
  await waitIdle(page, 100);
  await snap(page, '右クリックの標準のメニュー');
  await press(page, 'Escape');
  await setProps(page, { readOnly: true });
  await cell(page, 2, 'name').click({ button: 'right' });
  await waitIdle(page, 250);
  await snap(page, '右クリックの標準のメニュー(読み取り専用)');
});
part('右クリックの自分の項目', 'basic', { query: 'n=60', viewport: WIDE }, async (page) => {
  await cell(page, 2, 'name').click({ button: 'right' });
  await page.waitForSelector('.ssg-menu-panel');
  await waitIdle(page, 200);
  await snap(page, '右クリックの自分の項目');
});
part('メモと吹き出し', 'basic', { query: 'n=60', viewport: WIDE }, async (page) => {
  await setPropsIn(page, () => window.__setProps({ cellNotes: [{ rowKey: 1, columnKey: 'name', text: 'メモです' }, { rowKey: 2, columnKey: 'name', text: 'メモです' }], onCellNotesChange: () => {} }));
  await hover(page, 1, 'name');
  await waitIdle(page, 700);
  await snap(page, 'メモの吹き出し');
  await active(page, 1, 'name');
  await press(page, 'Shift+F2', 400);
  await snap(page, 'メモの画面');
  await press(page, 'Escape');
  await active(page, 4, 'name');
  await press(page, 'Shift+F2', 400);
  await snap(page, 'メモの画面(新しく書く)');
});
part('検索と置換', 'basic', { query: 'n=60', viewport: WIDE }, async (page) => {
  await setProps(page, { find: { replace: true } });
  await page.evaluate(() => window.__grid.openFind('item'));
  await page.waitForSelector('.ssg-find-bar');
  await waitIdle(page, 300);
  await snap(page, '検索バー');
  await page.evaluate(() => window.__grid.openFind({ query: '00', replace: true }));
  await waitIdle(page, 300);
  await snap(page, '置換の段');
  const buttons = page.locator('.ssg-find-bar-text-btn');
  if (await buttons.count()) {
    await buttons.last().click();
    await waitIdle(page, 400);
    await snap(page, '置換した後の知らせ');
  }
  await page.evaluate(() => window.__grid.openFind({ query: 'zzzz' }));
  await waitIdle(page, 300);
  await snap(page, '検索して 0 件');
});
part('編集', 'basic', { query: 'n=60&ed=1', viewport: { width: 1800, height: 900 } }, async (page) => {
  await edit(page, 2, 'name');
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Delete');
  await page.keyboard.press('Enter');
  await waitIdle(page, 300);
  await snap(page, '編集して検査に通らない');
  for (const [row, key] of [[1, 'category'], [3, 'date'], [2, 'start'], [4, 'slot'], [3, 'at'], [5, 'at2'], [3, 'tags'], [4, 'members'], [0, 'val'], [1, 'val']]) {
    await press(page, 'Escape');
    await press(page, 'Escape');
    await edit(page, row, key, 400);
    await snap(page, `編集 ${key}(${row + 1} 行目)`);
  }
  await press(page, 'Escape');
  await press(page, 'Escape');
  await edit(page, 2, 'start');
  await page.keyboard.press('Control+a');
  await page.keyboard.type('あいう');
  await press(page, 'Enter', 300);
  await snap(page, '編集 読めない時刻');
  await press(page, 'Escape');
  await press(page, 'Escape');
  await edit(page, 4, 'members', 300);
  await page.keyboard.type('zzz');
  await waitIdle(page, 300);
  await snap(page, '編集 複数選択で候補が無い');
});
part('検索できる選択', 'basic', { query: 'n=60&ss=1', viewport: { width: 1800, height: 900 } }, async (page) => {
  await edit(page, 2, 'custom', 400);
  await page.keyboard.type('ステンレス');
  await waitIdle(page, 400);
  await snap(page, '検索できる選択');
  await page.keyboard.press('Control+a');
  await page.keyboard.type('zzzz');
  await waitIdle(page, 300);
  await snap(page, '検索できる選択(候補が無い)');
  await press(page, 'Escape');
  await press(page, 'Escape');
  await page.evaluate(() => { window.__selectSearch.latency = 60000; });
  await edit(page, 2, 'score', 500);
  await snap(page, '検索できる選択(取得中)');
  await press(page, 'Escape');
  await press(page, 'Escape');
  await page.evaluate(() => { window.__selectSearch.latency = 10; window.__selectSearch.failNext = 1; });
  await edit(page, 3, 'score', 700);
  await snap(page, '検索できる選択(取得に失敗)');
});
part('行の編集', 'basic', { query: 'n=60', viewport: WIDE }, async (page) => {
  await setPropsIn(page, () => window.__setProps({ editMode: 'row', validateRow: () => '名前と数量を確かめてください' }));
  await edit(page, 2, 'name');
  await snap(page, '行の編集の帯');
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Delete');
  await press(page, 'Enter', 400);
  await snap(page, '行の編集の帯(エラー)');
});
part('入力行と変更の追跡', 'basic', { query: 'n=8&nr=1&tc=rows', viewport: WIDE }, async (page) => {
  await snap(page, '入力行');
  await edit(page, 1, 'name');
  await page.keyboard.type('x');
  await press(page, 'Enter');
  await page.evaluate(() => window.__grid.focusNewRow());
  await waitIdle(page, 150);
  await page.keyboard.type('新しい行');
  await press(page, 'Tab');
  await snap(page, '入力行(書きかけ)と未保存の印');
});
part('差分の表示', 'basic', { query: 'n=12', viewport: WIDE }, async (page) => {
  await setPropsIn(page, () => {
    const baseline = window.__rows().slice();
    const rows = baseline.filter((_, i) => i !== 3).map((row, i) => (i === 1 ? { ...row, name: '変えた', price: 1 } : row));
    rows.push({ ...baseline[0], id: 900, name: '足した行' });
    window.__setRows(rows);
    return window.__setProps({ trackChanges: { baseline, showRemoved: true, showOriginal: true }, rangeDecorations: [{ id: 'a', rowKeys: [6, 7], columnKeys: ['name', 'qty'], label: '確認中' }, { id: 'b', rowKeys: [9], columnKeys: ['category'], label: '見て', color: '#fde047', fill: true, lineStyle: 'dashed' }] });
  });
  await snap(page, '差分の表示と範囲の飾り');
  await page.evaluate(() => window.__grid.goToNextChange());
  await waitIdle(page, 250);
  await select(page, 0, 'name', 6, 'price');
  await snap(page, '差分の表示(範囲を選ぶ)');
});
part('条件付き書式', 'basic', { query: 'n=30', viewport: WIDE }, async (page) => {
  await setPropsIn(page, () => {
    const tones = ['good', 'warning', 'critical', 'info', 'neutral'];
    window.__setColumns(window.__columns().map((c) => {
      if (c.key === 'qty') return { ...c, conditionalFormat: { type: 'dataBar' } };
      if (c.key === 'price') return { ...c, conditionalFormat: { type: 'colorScale' } };
      if (c.key === 'category') return { ...c, conditionalFormat: { type: 'chips', rules: [{ value: 'A', tone: 'good' }, { value: 'B', tone: 'warning' }, { value: 'C', tone: 'critical' }, { value: 'D', tone: 'info' }] } };
      if (c.key === 'status') return { ...c, conditionalFormat: { type: 'chips', rules: [{ value: 'open', tone: tones[4] }] } };
      return c;
    }));
  });
  await snap(page, '条件付き書式');
  await select(page, 1, 'qty', 5, 'category');
  await snap(page, '条件付き書式(範囲を選ぶ)');
});
part('フィルハンドル', 'basic', { query: 'n=60', viewport: WIDE }, async (page) => {
  await setProps(page, { fillHandle: true });
  await select(page, 0, 'price', 1, 'price');
  const handle = await page.locator('.ssg-fill-handle').boundingBox();
  const target = await cell(page, 4, 'price').boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 6 });
  await waitIdle(page, 120);
  await snap(page, 'フィルハンドルを引いている間');
  await page.mouse.up();
  await waitIdle(page, 250);
  await page.click('.ssg-fill-options');
  await waitIdle(page, 200);
  await snap(page, 'フィルの後のメニュー');
});
part('案内', 'basic', { query: 'n=60', viewport: WIDE }, async (page) => {
  await setProps(page, { multiRangeSelection: true });
  await page.evaluate(() => {
    const col = (key) => window.__grid.getColIndex(key);
    window.__grid.selectRanges([{ start: { row: 0, col: col('name') }, end: { row: 1, col: col('name') } }, { start: { row: 4, col: col('price') }, end: { row: 6, col: col('price') } }]);
    window.__grid.focus();
  });
  await waitIdle(page, 150);
  await press(page, 'Control+x', 200);
  await snap(page, 'セルの近くの案内');
});
part('グループ', 'grouping', { query: 'n=200', viewport: WIDE }, async (page) => {
  await setProps(page, { totalRow: true });
  await snap(page, '行のグループ');
});
part('ツリー', 'tree', { query: 'n=300&td=9', viewport: WIDE }, async (page) => {
  await page.evaluate(() => window.__grid.applyState({ filters: { globalText: '', columnFilters: { name: { kind: 'text', value: '000015' } } } }));
  await waitIdle(page, 300);
  await hover(page, 1, 'name');
  await snap(page, 'ツリー(当たらない親の行)');
  await page.evaluate(() => window.__grid.applyState({ filters: { globalText: '', columnFilters: { name: { kind: 'text', value: '0000' } } } }));
  await waitIdle(page, 300);
  await select(page, 0, 'name', 5, 'price');
  await snap(page, 'ツリー(範囲を選ぶ)');
});
part('ラベル行', 'label', { query: 'n=60', viewport: WIDE }, async (page) => {
  await snap(page, 'ラベル行');
});
part('展開行', 'detail', { query: 'n=30', viewport: WIDE }, async (page) => {
  await page.evaluate(() => window.__grid.setDetailRowOpen?.(1, true));
  await active(page, 0, 'name');
  await snap(page, '展開行');
});
part('行の移動', 'rowdrag', { query: 'n=30', viewport: WIDE }, async (page) => {
  await snap(page, '行の移動のハンドル');
  await page.evaluate(() => window.__grid.applyState({ sort: [{ columnKey: 'id', direction: 'desc' }] }));
  await waitIdle(page, 200);
  await snap(page, '行の移動のハンドル(並べ替え中)');
});
part('列のグループ', 'groups', { query: 'n=30', viewport: WIDE }, async (page) => {
  await snap(page, '列のグループ');
  const box = await page.locator('.ssg-col-group-cell').first().boundingBox();
  await page.mouse.move(box.x + 20, box.y + box.height / 2);
  await waitIdle(page, 150);
  await snap(page, '列のグループ(ホバー)');
});
part('サーバーの表', 'ssrm', { query: 'n=300', viewport: WIDE }, async (page) => {
  await waitIdle(page, 400);
  await page.evaluate(() => { window.__ssrm.updateLatency = 60000; });
  await edit(page, 1, 'name');
  await page.keyboard.type('x');
  await press(page, 'Enter', 300);
  await snap(page, 'サーバーの表(保存中)');
  await page.evaluate(() => { window.__ssrm.updateLatency = 10; window.__ssrm.updateFail = true; });
  await edit(page, 4, 'name');
  await page.keyboard.type('x');
  await press(page, 'Enter', 500);
  await snap(page, 'サーバーの表(保存に失敗)');
  await page.evaluate(() => { window.__ssrm.updateFail = false; });
  await edit(page, 6, 'name');
  await page.keyboard.type('x');
  await press(page, 'Enter', 150);
  await snap(page, 'サーバーの表(保存した)', { modes: ['light'] });
  await edit(page, 7, 'name');
  await page.keyboard.type('x');
  await setMode(page, 'dark');
  await press(page, 'Enter', 150);
  await snap(page, 'サーバーの表(保存した・ダーク)', { modes: ['dark'] });
  await page.evaluate(() => { window.__ssrm.failNext = 20; window.__grid.refreshServerSide(); });
  await waitIdle(page, 500);
  await snap(page, 'サーバーの表(取得に失敗)');
  await page.evaluate(() => { window.__ssrm.failNext = 0; window.__ssrm.latency = 60000; window.__grid.refreshServerSide(); });
  await waitIdle(page, 300);
  await snap(page, 'サーバーの表(取得中)');
});
part('空と読み込み中', 'empty', { viewport: WIDE }, async (page) => {
  await snap(page, '行が無い表');
  await setProps(page, { loading: true });
  await snap(page, '行が無い表(読み込み中)');
  await page.evaluate(() => window.__setRows(window.__makeRows(30)));
  await waitIdle(page, 200);
  await snap(page, '読み込み中(行あり)');
});
part('ページ送り', 'basic', { query: 'n=600', viewport: WIDE }, async (page) => {
  await setProps(page, { pagination: { pageSize: 20, pageSizeOptions: [20, 50] } });
  await snap(page, 'ページ送り');
  await page.evaluate(() => window.__grid.setPage(5));
  await waitIdle(page, 250);
  await snap(page, 'ページ送り(途中のページ)');
});
part('スクロールの案内', 'basic', { query: 'n=5000', viewport: WIDE }, async (page) => {
  await setPropsIn(page, () => window.__setProps({ scrollHint: { ruler: true, jumpLine: true, label: ({ row }) => row.name, detail: ({ row }) => row.category } }));
  await scrollTo(page, 60000);
  const bar = page.locator('.ssg-scroll-hint-scrollbar-thumb').first();
  if (await bar.count()) {
    const box = await bar.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + 120, { steps: 5 });
    await waitIdle(page, 200);
    await snap(page, 'スクロールの案内');
    await page.mouse.up();
  } else {
    skip('スクロールの案内', '自前のスクロールバーが無い');
  }
});
// ---------- スマホ ----------
const PHONE = { width: 390, height: 800 };
const TOUCH = { hasTouch: true, isMobile: true, deviceScaleFactor: 1 };
part('タッチ', 'basic', { query: 'n=60', viewport: PHONE, contextOptions: TOUCH }, async (page) => {
  await setPropsIn(page, () => window.__setProps({ touch: true, enableContextMenu: 'standard', getContextMenuItems: undefined, fillHandle: true }));
  await page.evaluate(() => window.__preloadPopups());
  const hand = await createHand(page);
  const box = await cell(page, 3, 'name').boundingBox();
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await hand.down(at);
  await page.waitForTimeout(700);
  await hand.up();
  await waitIdle(page, 300);
  await snap(page, '長押しのバー');
  const more = await page.locator('.ssg-touch-bar-more').boundingBox();
  if (more) {
    await hand.tap({ x: more.x + more.width / 2, y: more.y + more.height / 2 });
    await waitIdle(page, 500);
    await snap(page, '下からのシート');
  }
});
part('カード', 'basic', { query: 'n=60&tc=1', viewport: PHONE, contextOptions: TOUCH }, async (page) => {
  await setPropsIn(page, () => window.__setProps({ view: 'cards', cardView: { title: 'name', subtitle: ['note', 'qty'], value: 'price', details: ['category', 'date'], cardHeight: 100 } }));
  await page.evaluate(() => window.__preloadPopups());
  await waitIdle(page, 300);
  await snap(page, 'カードの一覧');
  await page.evaluate(() => window.__grid.openCard(2));
  await page.waitForSelector('.ssg-card-form');
  await waitIdle(page, 500);
  await snap(page, 'カードの編集画面');
  await page.locator('[data-ssg-card-field="name"]').first().fill('');
  await waitIdle(page, 200);
  await page.locator('[data-ssg-card-main]').first().click();
  await waitIdle(page, 300);
  await snap(page, 'カードの編集画面(エラー)');
  await page.locator('.ssg-card-form-header .ssg-card-form-back').first().click();
  await waitIdle(page, 300);
  await snap(page, 'カードを閉じる前の確かめ');
});
part('カード(グループ)', 'grouping', { query: 'n=60', viewport: PHONE, contextOptions: TOUCH }, async (page) => {
  await setPropsIn(page, () => window.__setProps({ view: 'cards', cardView: { title: 'name', subtitle: ['note'], value: 'price' } }));
  await page.evaluate(() => window.__preloadPopups());
  await waitIdle(page, 300);
  await snap(page, 'カードの一覧(グループ)');
});

// ---------- 回す ----------
if (BROWSER !== 'chromium') {
  skip('既定の色の濃さ', '画面の画像を読むので Chromium だけ');
} else {
  const queue = parts.filter((entry) => only === undefined || entry.name.includes(only));
  const next = async () => {
    for (let entry = queue.shift(); entry !== undefined; entry = queue.shift()) {
      const options = LAYOUT === 'reflow' ? { ...entry.options, viewport: { width: 320, height: 900 } } : entry.options;
      const { page, close, pageErrors } = await open(entry.scenario, options);
      try {
        await prepare(page);
        await entry.run(page);
        const bad = unexpectedPageErrors(pageErrors, ['mock', '失敗']);
        check(`${entry.name}: ページのエラーが無い`, bad.length === 0, bad.slice(0, 3));
      } catch (error) {
        check(`${entry.name}: 最後まで動いた`, false, String(error?.stack ?? error).slice(0, 400));
      }
      await close();
    }
  };
  await Promise.all(Array.from({ length: Number(process.env.JOBS ?? 4) }, next));
  if (process.env.VERBOSE) {
    const byPair = new Map();
    for (const item of failed) {
      const key = `${item.mode} ${item.kind} ${item.where} ${item.fg}/${item.bg}`;
      const entry = byPair.get(key) ?? { ...item, screens: new Set() };
      entry.screens.add(item.name);
      byPair.set(key, entry);
    }
    for (const item of [...byPair.values()].sort((a, b) => a.mode.localeCompare(b.mode) || a.where.localeCompare(b.where))) {
      console.log(`${item.mode}\t${item.kind}\t${item.ratio}\t${item.fg} / ${item.bg}\t${item.where}\t「${item.text}」\t${[...item.screens].slice(0, 2).join('、')}`);
    }
  }
  if (process.env.COVERAGE) {
    console.log('測れたクラス:', [...seen].filter(Boolean).sort().join(' '));
  }
}
summary();