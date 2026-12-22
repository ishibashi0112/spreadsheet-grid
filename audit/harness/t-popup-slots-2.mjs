// 追加(2.4.0 / ポップアップの差し替え口の 2 回目): renderMenu・renderMenuItem・renderNoteEditor・renderFindBar の実ブラウザでの確かめ
//   (`?s=basic&ps=2`。描く中身は main.tsx / solid/main.tsx の HarnessMenu / harnessNote / harnessFind。`?ps=item` は renderMenuItem だけ、
//   `&pstall=1` は画面より背の高いメニュー)。
//   - 右クリックのメニュー: 枠が中身の幅に合い画面に収まる・最初の項目へフォーカス・↓ ↑ Home End・押せない項目を飛ばす・Enter で動いて閉じ
//     フォーカスが戻る・Escape・外を押す・Shift+F10・標準の項目の名前・画面の右下・開いた後に大きくなったら置き直す(PR-R1)・
//     背の高いメニューは縦だけスクロール(PR-R6)。
//   - 列メニュー: Alt+↓ と ⋮・列の固定の 3 つ(menuitemradio)も ↓ で通る・押すと効く・選んでいる印・undefined を返すと内製の中身。
//   - メモの画面: Shift+F2・打つ・Ctrl+Enter・描いたボタン(保存 / 閉じる / 削除)・Escape・外を押すと保存・Tab の行き来・見るだけ。
//   - 検索バー: Ctrl+F・打つ間フォーカスが入力欄に残る・件数・Enter と描いた ↑ ↓・置換の段・すべて置換・「選んだ範囲だけ」・
//     readOnly で置換の段が消えてもフォーカスが残る・× と Escape。
//   - renderMenuItem: 内製のボタンの中だけ・undefined は内製の中身・列メニューの選んでいる印。
//   - 口を使わない表: 枠の印(--custom)なし。
//   Solid 版は SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/。スクリーンショットは .out/popup-slots-2-<版>-<ブラウザ>-*.png。
import { open, check, skip, summary, waitIdle, unexpectedPageErrors, cell, events, clearEvents, BROWSER, FRAMEWORK, OUT } from './pw.mjs';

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
    element.scrollIntoView({ block: 'nearest' });
    const r = element.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, selector);
  if (point) await page.mouse.click(point.x, point.y);
  await waitIdle(page, 200);
  return point !== null;
};
const rightClickAt = async (page, x, y) => {
  await page.mouse.click(x, y, { button: 'right' });
  await waitIdle(page, 250);
};
const rightClick = async (page, row, key) => {
  const box = await cell(page, row, key).boundingBox();
  await rightClickAt(page, box.x + 30, box.y + box.height / 2);
};
const rowsNow = (page) => page.evaluate(() => window.__rows().map((row) => ({ id: row.id, name: row.name })));
const rowsChanges = async (page) => (await events(page, 'onRowsChange')).length;
const gridFocused = (page) => page.evaluate(() => document.activeElement !== null && document.activeElement !== document.body && document.activeElement.closest('.ssg-root') !== null);

// 開いているメニューの様子。
const menu = (page) =>
  page.evaluate(() => {
    const panel = document.querySelector('.ssg-menu-panel');
    if (!panel) return null;
    const content = panel.querySelector('.hm-menu');
    const r = panel.getBoundingClientRect();
    const c = content?.getBoundingClientRect();
    const active = document.activeElement;
    const items = [...(content?.querySelectorAll('.hm-item') ?? [])];
    return {
      role: panel.getAttribute('role'),
      name: panel.getAttribute('aria-label'),
      visible: getComputedStyle(panel).visibility !== 'hidden',
      custom: panel.classList.contains('ssg-menu-panel--custom'),
      kind: content?.getAttribute('data-menu') ?? null,
      column: content?.getAttribute('data-column') ?? null,
      target: content?.getAttribute('data-target') ?? null,
      title: content?.querySelector('.hm-title')?.textContent ?? null,
      builtIn: panel.querySelectorAll('.ssg-menu-item').length,
      inner: [...panel.querySelectorAll('.ssg-menu-item .hm-inner')].map((e) => ({ name: e.getAttribute('data-name'), menu: e.getAttribute('data-menu'), checked: e.getAttribute('data-checked') })),
      plain: [...panel.querySelectorAll('.ssg-menu-item')].filter((e) => !e.querySelector('.hm-inner')).map((e) => (e.textContent ?? '').trim()),
      names: items.map((i) => i.getAttribute('data-name')),
      labels: items.map((i) => i.querySelector('.hm-text')?.textContent ?? ''),
      disabled: items.filter((i) => i.disabled).map((i) => i.getAttribute('data-name')),
      checked: items.filter((i) => i.getAttribute('aria-checked') === 'true').map((i) => i.getAttribute('data-name')),
      radios: items.filter((i) => i.getAttribute('role') === 'menuitemradio').map((i) => i.getAttribute('data-name')),
      active: active?.classList.contains('hm-item') ? items.indexOf(active) : -1,
      onPanel: active === panel,
      activeText: (active?.textContent ?? '').trim().slice(0, 40),
      inside: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 0.5 && r.bottom <= window.innerHeight + 0.5,
      fits: c ? c.left >= r.left - 0.5 && c.right <= r.right + 0.5 : null,
      extra: c ? Math.round(r.width - c.width) : null,
      scrollX: panel.scrollWidth > panel.clientWidth,
      scrollY: panel.scrollHeight > panel.clientHeight,
      rect: { left: Math.round(r.left), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
    };
  });
const note = (page) =>
  page.evaluate(() => {
    const panel = document.querySelector('.ssg-note-editor');
    if (!panel) return null;
    const content = panel.querySelector('.hn-note');
    const input = panel.querySelector('textarea');
    const r = panel.getBoundingClientRect();
    const active = document.activeElement;
    return {
      custom: panel.classList.contains('ssg-note-editor--custom'),
      role: panel.getAttribute('role'),
      name: panel.getAttribute('aria-label'),
      title: content?.querySelector('.hn-title')?.textContent ?? null,
      row: content?.getAttribute('data-row') ?? null,
      column: content?.getAttribute('data-column') ?? null,
      readOnly: content?.getAttribute('data-readonly') ?? null,
      hasNote: content?.getAttribute('data-hasnote') ?? null,
      value: input?.value ?? null,
      inputReadOnly: input?.readOnly ?? null,
      areas: panel.querySelectorAll('textarea').length,
      focused: active === input ? 'input' : (active?.className ?? null),
      buttons: [...(content?.querySelectorAll('button') ?? [])].map((b) => b.className),
      inside: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 0.5 && r.bottom <= window.innerHeight + 0.5,
      scrollX: panel.scrollWidth > panel.clientWidth,
      width: Math.round(r.width),
    };
  });
const find = (page) =>
  page.evaluate(() => {
    const bar = document.querySelector('.ssg-find-bar');
    if (!bar) return null;
    const content = bar.querySelector('.hf-bar');
    const inputs = [...bar.querySelectorAll('input[type="text"]')];
    const active = document.activeElement;
    const r = bar.getBoundingClientRect();
    const c = content?.getBoundingClientRect();
    return {
      custom: bar.classList.contains('ssg-find-bar--custom'),
      role: bar.getAttribute('role'),
      drawn: content !== null,
      query: content?.getAttribute('data-query') ?? null,
      count: Number(content?.getAttribute('data-count') ?? -1),
      current: content?.getAttribute('data-current') ?? null,
      text: content?.querySelector('.hf-count')?.textContent ?? null,
      value: inputs[0]?.value ?? null,
      inputs: inputs.length,
      focus: active === inputs[0] ? 'query' : active !== null && active === inputs[1] ? 'replace' : (active?.className ?? null),
      replaceOpen: content?.querySelector('.hf-replace') !== null && content !== null,
      toggle: (content?.querySelector('.hf-toggle') ?? null) !== null,
      expanded: content?.querySelector('.hf-toggle')?.getAttribute('aria-expanded') ?? null,
      one: content?.querySelector('.hf-one')?.disabled ?? null,
      scope: content?.querySelector('.hf-scope')?.checked ?? null,
      message: content?.querySelector('.hf-message')?.textContent ?? null,
      live: [...bar.querySelectorAll('[aria-live]')].map((e) => (e.textContent ?? '').trim()),
      fits: c ? c.left >= r.left - 0.5 && c.right <= r.right + 0.5 && c.bottom <= r.bottom + 0.5 : null,
    };
  });
const standardMenu = (page) => page.evaluate(() => window.__setProps({ enableContextMenu: 'standard', getContextMenuItems: undefined }));
const setupNotes = (page, notes, writable = true) =>
  page.evaluate(
    ({ notes, writable }) => {
      window.__noteChanges = [];
      const onCellNotesChange = (next, change) => {
        window.__noteChanges.push({ type: change.type, rowKey: change.rowKey, columnKey: change.columnKey, text: change.note?.text ?? null });
        window.__setProps({ cellNotes: next });
      };
      window.__setProps({ cellNotes: notes, onCellNotesChange: writable ? onCellNotesChange : undefined });
    },
    { notes, writable },
  );
const noteChanges = (page) => page.evaluate(() => window.__noteChanges);

// ── 右クリックのメニュー ──
const { page, close, pageErrors } = await open('basic', { query: 'n=40&ps=2', viewport: { width: 1400, height: 800 } });
await waitIdle(page, 300);
{
  await rightClick(page, 2, 'name');
  const own = await until(() => menu(page), (v) => v?.visible === true && v.onPanel);
  check(
    '右クリック: 利用側の項目(見出し・区切り・項目)を描く。枠は role=menu と名前のまま、内製の項目なし',
    own?.role === 'menu' && Boolean(own.name) && own.custom && own.kind === 'cell' && own.target === 'cell' && own.builtIn === 0 && own.labels.join() === 'ログ,削除' && own.title === own.name,
    own,
  );
  check('右クリック: 枠は中身の幅に合い、画面に収まり、横にはみ出さない', own?.inside && own.fits && own.extra < 40 && !own.scrollX, { rect: own?.rect, extra: own?.extra, fits: own?.fits, scrollX: own?.scrollX });
  await page.keyboard.press('ArrowDown');
  const down = await menu(page);
  await page.keyboard.press('ArrowDown');
  const second = await menu(page);
  await page.keyboard.press('ArrowDown');
  const wrapped = await menu(page);
  check(
    '右クリック: 開いたときのフォーカスは枠(内製と同じ)、↓ で最初の項目 → 次 → 最後の次は最初へ',
    own?.onPanel === true && down?.active === 0 && second?.active === 1 && wrapped?.active === 0,
    { onPanel: own?.onPanel, down: down?.active, second: second?.active, wrapped: wrapped?.active },
  );
  await clearEvents(page);
  await page.keyboard.press('Enter');
  await waitIdle(page, 200);
  check('右クリック: Enter で項目が動き、閉じてフォーカスがグリッドへ戻る', (await events(page, 'ctx-select')).length === 1 && (await menu(page)) === null && (await gridFocused(page)), { select: await events(page, 'ctx-select') });

  await standardMenu(page);
  await waitIdle(page, 100);
  await rightClick(page, 3, 'name');
  const std = await until(() => menu(page), (v) => (v?.names.length ?? 0) > 4);
  check(
    '標準の項目: 組み込みの名前(cut / copy / paste / insertRowAbove …)で渡る',
    ['cut', 'copy', 'paste', 'insertRowAbove', 'insertRowBelow', 'deleteRows', 'clearContents', 'filterByValue', 'sortAscending', 'sortDescending'].every((n) => std?.names.includes(n)),
    std?.names,
  );
  await page.screenshot({ path: `${OUT}popup-slots-2-${tag}-menu.png` });
  await page.keyboard.press('End');
  const end = await menu(page);
  await page.keyboard.press('Home');
  const home = await menu(page);
  check('標準の項目: End / Home', end?.active === (std?.names.length ?? 0) - 1 && home?.active === 0, { end: end?.active, home: home?.active });
  await clickAt(page, '.hm-item[data-name="insertRowBelow"]');
  const inserted = await rowsNow(page);
  check('標準の項目: 描いた「下に行を挿入」を押すと 1 行増えて閉じる', inserted.length === 41 && (await menu(page)) === null, inserted.length);
  await page.keyboard.press('Control+z');
  await waitIdle(page, 200);
  check('標準の項目: そのまま Ctrl+Z で戻る(フォーカスがグリッドにある)', (await rowsNow(page)).length === 40, (await rowsNow(page)).length);

  await cell(page, 1, 'name').click();
  await page.keyboard.press('Shift+F10');
  const byKey = await until(() => menu(page), (v) => v?.visible === true && v.active === 0);
  check('Shift+F10 でも描いたメニュー', byKey?.custom === true && byKey.kind === 'cell' && byKey.active === 0, byKey && { kind: byKey.kind, active: byKey.active });
  await page.keyboard.press('Escape');
  await waitIdle(page, 200);
  check('Escape で閉じてフォーカスがグリッドへ戻る', (await menu(page)) === null && (await gridFocused(page)));

  // 押せない項目(書けないセルの切り取り・内容を消す)は ↓ で飛ばす。
  await page.evaluate(() => window.__setProps({ canEditCell: (_r, _c, _row, column) => column.key !== 'price' }));
  await waitIdle(page, 150);
  await rightClick(page, 2, 'price');
  const locked = await until(() => menu(page), (v) => v?.visible === true);
  const visited = [];
  for (let i = 0; i < (locked?.names.length ?? 0); i += 1) {
    await page.keyboard.press('ArrowDown');
    visited.push((await menu(page))?.active ?? -1);
  }
  const visitedNames = visited.map((i) => locked.names[i]);
  check(
    '押せない項目は描いたボタンの disabled のまま、↓ で飛ばす',
    locked.disabled.includes('cut') && locked.disabled.includes('clearContents') && !visited.includes(-1) && locked.names.every((n) => visitedNames.includes(n) !== locked.disabled.includes(n)),
    { disabled: locked.disabled, visitedNames },
  );
  await page.evaluate(() => window.__setProps({ canEditCell: undefined }));
  await page.mouse.click(1200, 300);
  await waitIdle(page, 200);
  check('外を押すと閉じる', (await menu(page)) === null);

}

// ── 列メニュー ──
{
  await cell(page, 1, 'qty').click();
  await page.keyboard.press('Alt+ArrowDown');
  const col = await until(() => menu(page), (v) => v?.visible === true && v.active === 0);
  check(
    '列メニュー: Alt+↓ で描いたメニュー(menu column・列のキー・見出し)、内製の項目なし',
    col?.custom && col.kind === 'column' && col.column === 'qty' && col.builtIn === 0 && col.target === '' && (col.title ?? '').includes('数量'),
    col && { kind: col.kind, column: col.column, title: col.title, names: col.names },
  );
  check('列メニュー: 枠が中身の幅に合い画面に収まる', col?.inside && col.fits && col.extra < 40 && !col.scrollX, { rect: col?.rect, extra: col?.extra });
  check('列メニュー: 列の固定の 3 つが選ぶ項目(menuitemradio)で、今は「固定なし」', ['pinNone', 'pinLeft', 'pinRight'].every((n) => col?.radios.includes(n)) && col.checked.includes('pinNone'), { radios: col?.radios, checked: col?.checked });
  const path = [];
  for (let i = 0; i < (col?.names.length ?? 0); i += 1) {
    path.push(col.names[(await menu(page))?.active ?? -1] ?? '?');
    await page.keyboard.press('ArrowDown');
  }
  const enabled = col.names.filter((n) => !col.disabled.includes(n));
  check('列メニュー: ↓ で選ぶ項目も含めてすべての押せる項目を順に通る', enabled.every((n) => path.includes(n)), { path, enabled });
  await page.screenshot({ path: `${OUT}popup-slots-2-${tag}-column.png` });
  await clickAt(page, '.hm-item[data-name="pinLeft"]');
  const pinned = await until(() => page.evaluate(() => document.querySelector('.ssg-body-row[data-pane="left"] .ssg-body-cell[data-ssg-col-key="qty"]') !== null), Boolean);
  check('列メニュー: 描いた「左に固定」で固定して閉じる', pinned && (await menu(page)) === null, { pinned });
  await cell(page, 1, 'qty').click();
  await page.keyboard.press('Alt+ArrowDown');
  const again = await until(() => menu(page), (v) => v?.visible === true);
  check('列メニュー: 開き直すと選んでいる印が「左に固定」へ', again?.checked.includes('pinLeft') && !again.checked.includes('pinNone'), again?.checked);
  await clickAt(page, '.hm-item[data-name="pinNone"]');
  await cell(page, 1, 'qty').click();
  await page.keyboard.press('Alt+ArrowDown');
  await until(() => menu(page), (v) => v?.visible === true);
  await clickAt(page, '.hm-item[data-name="sortAscending"]');
  const sort = await page.evaluate(() => window.__grid.getState().sort ?? window.__grid.getState().sorts ?? null);
  check('列メニュー: 描いた「昇順」で並べ替える', JSON.stringify(sort).includes('qty') && (await menu(page)) === null, sort);
  await page.evaluate(() => window.__grid.applyState({ sort: [], sorts: [] }));
  await waitIdle(page, 200);

  await page.evaluate(() => void (window.__psMenuDefault = 'column'));
  await cell(page, 1, 'name').click();
  await page.keyboard.press('Alt+ArrowDown');
  const builtIn = await until(() => menu(page), (v) => v?.visible === true);
  check('列メニュー: undefined を返すと内製の中身(枠の印なし・幅 220px)', builtIn !== null && builtIn.kind === null && !builtIn.custom && builtIn.builtIn > 4 && builtIn.rect.width === 220, builtIn && { builtIn: builtIn.builtIn, custom: builtIn.custom, width: builtIn.rect.width });
  await page.keyboard.press('Escape');
  await waitIdle(page, 150);
  await page.evaluate(() => void (window.__psMenuDefault = undefined));
}

// ── メモの画面 ──
{
  await setupNotes(page, []);
  await waitIdle(page, 100);
  await cell(page, 2, 'name').click();
  await page.keyboard.press('Shift+F2');
  const opened = await until(() => note(page), (v) => v?.focused === 'input');
  check(
    'メモ: Shift+F2 で描いた画面(role dialog・名前・行と列のキー・入力欄 1 つ)、フォーカスは入力欄',
    opened?.custom && opened.role === 'dialog' && Boolean(opened.name) && opened.row === '3' && opened.column === 'name' && opened.areas === 1 && opened.hasNote === 'false' && opened.readOnly === 'false' && opened.buttons.join() === 'hn-cancel,hn-save',
    opened,
  );
  check('メモ: 枠が中身の幅に合い画面に収まる', opened?.inside && !opened.scrollX && opened.width >= 300 && opened.width < 340, { width: opened?.width, scrollX: opened?.scrollX });
  await page.keyboard.type('確認ずみ abc');
  await waitIdle(page, 100);
  const typed = await note(page);
  check('メモ: 打つ間、入力欄にフォーカスが残る', typed?.value === '確認ずみ abc' && typed.focused === 'input', { value: typed?.value, focused: typed?.focused });
  await page.screenshot({ path: `${OUT}popup-slots-2-${tag}-note.png` });
  await page.keyboard.press('Control+Enter');
  await waitIdle(page, 250);
  check('メモ: Ctrl+Enter で保存して閉じ、フォーカスがグリッドへ戻る', (await note(page)) === null && JSON.stringify(await noteChanges(page)).includes('確認ずみ abc') && (await gridFocused(page)), await noteChanges(page));

  await page.keyboard.press('Shift+F2');
  const existing = await until(() => note(page), (v) => v?.focused === 'input');
  check('メモ: 開き直すとメモがあり(hasNote)、描いた「削除」が出る', existing?.hasNote === 'true' && existing.value === '確認ずみ abc' && existing.buttons.join() === 'hn-remove,hn-cancel,hn-save', existing);
  const trail = [];
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.press('Tab');
    trail.push((await note(page))?.focused);
  }
  check('メモ: Tab は描いたボタンを通って入力欄へ戻る(閉じ込め)', trail.join() === 'hn-remove,hn-cancel,hn-save,input', trail);
  if (BROWSER === 'webkitgtk') {
    // WebKitGTK のドライバは Shift+Tab を key "Unidentified" で送る(内製の画面でも同じ)。
    skip('メモ: Shift+Tab は最後のボタンへ', 'ドライバの Shift+Tab の key が "Unidentified"');
  } else {
    await page.keyboard.press('Shift+Tab');
    check('メモ: Shift+Tab は最後のボタンへ', (await note(page))?.focused === 'hn-save', (await note(page))?.focused);
  }
  await page.evaluate(() => document.querySelector('.hn-note textarea').focus());
  await page.keyboard.type('X');
  await clickAt(page, '.hn-cancel');
  check('メモ: 描いた「閉じる」は書かずに閉じる', (await note(page)) === null && (await noteChanges(page)).length === 1, await noteChanges(page));
  await cell(page, 2, 'name').click();
  await page.keyboard.press('Shift+F2');
  await until(() => note(page), (v) => v?.focused === 'input');
  await page.keyboard.press('End');
  await page.keyboard.type(' 済');
  await clickAt(page, '.hn-save');
  check('メモ: 描いた「保存」', (await note(page)) === null && (await noteChanges(page)).at(-1)?.text?.endsWith('済') === true, await noteChanges(page));
  await cell(page, 2, 'name').click();
  await page.keyboard.press('Shift+F2');
  await until(() => note(page), (v) => v?.focused === 'input');
  await page.keyboard.type('!');
  await cell(page, 6, 'price').click();
  await waitIdle(page, 250);
  check('メモ: 外を押すと保存して閉じる', (await note(page)) === null && (await noteChanges(page)).length === 3, await noteChanges(page));
  await cell(page, 2, 'name').click();
  await page.keyboard.press('Shift+F2');
  await until(() => note(page), (v) => v?.focused === 'input');
  await page.keyboard.type('捨てる');
  await page.keyboard.press('Escape');
  await waitIdle(page, 200);
  check('メモ: Escape は書かずに閉じる', (await note(page)) === null && (await noteChanges(page)).length === 3);
  await page.keyboard.press('Shift+F2');
  await until(() => note(page), (v) => v?.focused === 'input');
  await clickAt(page, '.hn-remove');
  check('メモ: 描いた「削除」', (await note(page)) === null && (await noteChanges(page)).length === 4 && (await noteChanges(page)).at(-1)?.text === null, (await noteChanges(page)).at(-1));

  await setupNotes(page, [{ rowKey: 3, columnKey: 'name', text: '見るだけ' }], false);
  await waitIdle(page, 100);
  await cell(page, 2, 'name').click();
  await page.keyboard.press('Shift+F2');
  const viewOnly = await until(() => note(page), (v) => v !== null);
  check('メモ: 見るだけの表(readOnly・入力欄も読み取り専用・保存と削除を出さない)', viewOnly?.readOnly === 'true' && viewOnly.inputReadOnly === true && viewOnly.buttons.join() === 'hn-cancel' && viewOnly.value === '見るだけ', viewOnly);
  await page.keyboard.press('Escape');
  await waitIdle(page, 200);
}

// ── 検索バー ──
{
  await page.evaluate(() => window.__setProps({ find: { replace: true } }));
  await waitIdle(page, 150);
  await cell(page, 1, 'price').click();
  await page.keyboard.press('Control+f');
  const opened = await until(() => find(page), (v) => v?.focus === 'query');
  check('検索: Ctrl+F で描いたバー(role search・入力欄 1 つ)、フォーカスは入力欄、置換の段は閉じた形', opened?.custom && opened.drawn && opened.role === 'search' && opened.inputs === 1 && opened.toggle && !opened.replaceOpen && opened.fits, opened);
  const focusTrail = [];
  for (const ch of 'item-00000') {
    await page.keyboard.type(ch);
    await waitIdle(page, 40);
    focusTrail.push((await find(page))?.focus);
  }
  const typed = await until(() => find(page), (v) => v?.count === 9);
  check('検索: 1 文字ずつ打つ間フォーカスが入力欄に残り、件数が出る', focusTrail.every((f) => f === 'query') && typed?.value === 'item-00000' && typed.count === 9 && typed.query === 'item-00000', { focusTrail, typed });
  check('検索: 件数の読み上げは見えない文で 1 つ', typed?.live.includes(typed.text) === true, { live: typed?.live, text: typed?.text });
  const first = Number(typed?.current);
  await page.keyboard.press('Enter');
  await waitIdle(page, 100);
  const next = await find(page);
  await clickAt(page, '.hf-next');
  const byButton = await find(page);
  await clickAt(page, '.hf-prev');
  const prev = await find(page);
  check('検索: Enter と描いた ↓ ↑ で当たりを動く', Number(next?.current) === (first % 9) + 1 && Number(byButton?.current) === (Number(next?.current) % 9) + 1 && prev?.current === next?.current, { first, next: next?.current, byButton: byButton?.current, prev: prev?.current });

  await clickAt(page, '.hf-toggle');
  const expanded = await find(page);
  check('置換: 描いた ▸ で段を開く(入力欄が 2 つ・aria-expanded)', expanded?.replaceOpen && expanded.inputs === 2 && expanded.expanded === 'true', expanded);
  await page.evaluate(() => document.querySelectorAll('.ssg-find-bar input[type="text"]')[1].focus());
  await page.keyboard.type('X-');
  await waitIdle(page, 100);
  const replacing = await find(page);
  check('置換: 置換後の欄に打つ間もフォーカスが残る', replacing?.focus === 'replace' && replacing.one === false, { focus: replacing?.focus, one: replacing?.one });
  await page.screenshot({ path: `${OUT}popup-slots-2-${tag}-find.png` });
  await clickAt(page, '.hf-scope');
  const noRange = await find(page);
  check('置換: 範囲を選ばずに「選んだ範囲だけ」を入れると知らせ', noRange?.scope === false && Boolean(noRange.message), { scope: noRange?.scope, message: noRange?.message });
  await clearEvents(page);
  await clickAt(page, '.hf-one');
  await waitIdle(page, 200);
  const one = (await rowsNow(page)).filter((r) => r.name.startsWith('X-')).length;
  await clickAt(page, '.hf-all');
  const all = await until(async () => (await rowsNow(page)).filter((r) => r.name.startsWith('X-')).length, (v) => v === 9);
  const done = await find(page);
  check('置換: 描いた「置換」で 1 件、「すべて置換」で残り(onRowsChange は 1 回ずつ)・知らせ', one === 1 && all === 9 && (await rowsChanges(page)) === 2 && Boolean(done?.message), { one, all, changes: await rowsChanges(page), message: done?.message });

  // 置換が使えなくなっても(readOnly)描いた入力欄は作り直されず、フォーカスが残る。
  await page.evaluate(() => document.querySelector('.ssg-find-bar input[type="text"]').focus());
  await page.evaluate(() => window.__setProps({ readOnly: true }));
  await waitIdle(page, 200);
  const locked = await find(page);
  check('置換: readOnly にすると ctx.replace が無くなり、検索の入力欄のフォーカスは残る', locked?.toggle === false && !locked.replaceOpen && locked.focus === 'query', locked);
  await page.evaluate(() => window.__setProps({ readOnly: false }));
  await waitIdle(page, 200);
  await clickAt(page, '.hf-close');
  check('検索: 描いた × で閉じてフォーカスがグリッドへ', (await find(page)) === null && (await gridFocused(page)));
  await page.keyboard.press('Control+h');
  const viaH = await until(() => find(page), (v) => v?.replaceOpen === true);
  check('検索: Ctrl+H は置換の段を開いた形', viaH?.replaceOpen === true && viaH.inputs === 2, viaH && { open: viaH.replaceOpen, focus: viaH.focus });
  await page.evaluate(() => document.querySelector('.hf-all').focus());
  await page.keyboard.press('Escape');
  await waitIdle(page, 200);
  check('検索: 描いたボタンの Escape でも閉じてフォーカスがグリッドへ', (await find(page)) === null && (await gridFocused(page)));
}
check('ページの例外・開発時の警告なし(?ps=2)', unexpectedPageErrors(pageErrors).length === 0, unexpectedPageErrors(pageErrors));
await close();

// ── 画面の右下で開いた後に大きくなる中身(PR-R1) ──
{
  const { page, close, pageErrors } = await open('basic', { query: 'n=40&ps=2', viewport: { width: 1100, height: 600 } });
  await waitIdle(page, 300);
  const corner = await page.evaluate(() => {
    const row = [...document.querySelectorAll('.ssg-center-pane .ssg-body-row')].filter((e) => e.getBoundingClientRect().bottom < 470).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).at(-1);
    return { x: 1060, y: row.getBoundingClientRect().top + 10 };
  });
  await rightClickAt(page, corner.x, corner.y);
  const before = await until(() => menu(page), (v) => v?.visible === true);
  check('画面の右下: 枠が画面に収まる', before?.inside === true && before.rect.left < corner.x, before && { rect: before.rect, corner });
  await page.evaluate(() => document.querySelector('.hm-grow').click());
  const after = await until(() => menu(page), (v) => v?.inside === true && v.rect.height !== before?.rect.height);
  check('開いた後に中身が大きくなったら置き直して画面に収まる(PR-R1)', after?.inside === true && !after.scrollX && after.rect.height > (before?.rect.height ?? 0), { before: before?.rect, after: after?.rect });
  await page.keyboard.press('Escape');
  check('ページの例外・開発時の警告なし(大きくなる中身)', unexpectedPageErrors(pageErrors).length === 0, unexpectedPageErrors(pageErrors));
  await close();
}

// ── 画面より背の高いメニュー(PR-R6) ──
{
  const { page, close, pageErrors } = await open('basic', { query: 'n=40&ps=2&pstall=1', viewport: { width: 1000, height: 600 } });
  await waitIdle(page, 300);
  await rightClick(page, 2, 'name');
  const tall = await until(() => menu(page), (v) => v?.visible === true);
  check('背の高いメニュー: 画面に収まり、縦だけスクロールする(横のスクロールバーなし)', tall?.inside && tall.scrollY && !tall.scrollX, tall && { rect: tall.rect, scrollX: tall.scrollX, scrollY: tall.scrollY });
  await page.keyboard.press('Escape');
  await waitIdle(page, 150);
  await cell(page, 1, 'qty').click();
  await page.keyboard.press('Alt+ArrowDown');
  const tallColumn = await until(() => menu(page), (v) => v?.visible === true);
  check('背の高い列メニュー: 同じ', tallColumn?.inside && tallColumn.scrollY && !tallColumn.scrollX, tallColumn && { rect: tallColumn.rect, scrollX: tallColumn.scrollX, scrollY: tallColumn.scrollY });
  await page.keyboard.press('Escape');
  check('ページの例外・開発時の警告なし(背の高いメニュー)', unexpectedPageErrors(pageErrors).length === 0, unexpectedPageErrors(pageErrors));
  await close();
}

// ── renderMenuItem だけ(?ps=item) ──
{
  const { page, close, pageErrors } = await open('basic', { query: 'n=40&ps=item', viewport: { width: 1400, height: 800 } });
  await waitIdle(page, 300);
  await standardMenu(page);
  await waitIdle(page, 100);
  await rightClick(page, 2, 'name');
  const items = await until(() => menu(page), (v) => (v?.inner.length ?? 0) > 4);
  check(
    'renderMenuItem: 内製のボタンの中だけを描き、undefined の項目(copy)は内製の中身。枠の印なし',
    items !== null && !items.custom && items.inner.every((i) => i.menu === 'cell') && items.inner.some((i) => i.name === 'cut') && items.plain.length === 1 && items.plain[0].includes('コピー'),
    items && { inner: items.inner.map((i) => i.name), plain: items.plain, custom: items.custom },
  );
  await page.screenshot({ path: `${OUT}popup-slots-2-${tag}-item.png` });
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const moved = await page.evaluate(() => document.activeElement?.getAttribute('role'));
  check('renderMenuItem: ↓ は内製の項目を動く', moved === 'menuitem', moved);
  await clickAt(page, '.ssg-menu-item .hm-inner[data-name="insertRowAbove"]');
  check('renderMenuItem: 描いた中身を押すと項目が動いて閉じる', (await rowsNow(page)).length === 41 && (await menu(page)) === null, (await rowsNow(page)).length);
  await cell(page, 1, 'qty').click();
  await page.keyboard.press('Alt+ArrowDown');
  const column = await until(() => menu(page), (v) => (v?.inner.length ?? 0) > 3);
  check('renderMenuItem: 列メニューでも(menu column)', column !== null && !column.custom && column.inner.every((i) => i.menu === 'column') && column.rect.width === 220, column && { inner: column.inner, width: column.rect.width });
  await page.keyboard.press('Escape');
  check('ページの例外・開発時の警告なし(?ps=item)', unexpectedPageErrors(pageErrors).length === 0, unexpectedPageErrors(pageErrors));
  await close();
}

// ── 口を使わない表 ──
{
  const { page, close, pageErrors } = await open('basic', { query: 'n=40', viewport: { width: 1400, height: 800 } });
  await waitIdle(page, 300);
  await standardMenu(page);
  await setupNotes(page, []);
  await page.evaluate(() => window.__setProps({ find: { replace: true } }));
  await waitIdle(page, 150);
  await rightClick(page, 2, 'name');
  const cellMenu = await until(() => menu(page), (v) => v?.visible === true);
  await page.keyboard.press('Escape');
  await waitIdle(page, 150);
  await cell(page, 1, 'qty').click();
  await page.keyboard.press('Alt+ArrowDown');
  const columnMenu = await until(() => menu(page), (v) => v?.visible === true);
  await page.keyboard.press('Escape');
  await waitIdle(page, 150);
  await page.keyboard.press('Shift+F2');
  const noteEditor = await until(() => note(page), (v) => v !== null);
  await page.keyboard.press('Escape');
  await waitIdle(page, 150);
  await page.keyboard.press('Control+f');
  const bar = await until(() => find(page), (v) => v !== null);
  check('口なし: 4 つとも枠の印(--custom)が付かず内製の中身', [cellMenu, columnMenu, noteEditor, bar].every((v) => v !== null && v.custom === false) && cellMenu.builtIn > 5 && columnMenu.builtIn > 5 && bar.drawn === false, { cell: cellMenu?.custom, column: columnMenu?.custom, note: noteEditor?.custom, find: bar?.custom });
  check('ページの例外・開発時の警告なし(口なし)', unexpectedPageErrors(pageErrors).length === 0, unexpectedPageErrors(pageErrors));
  await close();
}
summary();