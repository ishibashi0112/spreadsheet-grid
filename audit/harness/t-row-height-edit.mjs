// 追加(1.20.0): 行ごとの高さ(getRowHeight)・折り返す列(wrapText)・行単位の編集(editMode: 'row' / validateRow)の実ブラウザでの
//   確かめ。?s=basic / ?s=big に __setProps で渡す。
//   高さ: 行の高さと位置・固定行(ctx.pinned)・折り返し(wrapText)と縦の揃え・100 万行 × 行ごとの高さで本体が上限で止まり
//   Ctrl+End / Ctrl+Home / scrollToRow がずれない・画面より上の行の高さが変わっても見ている行が動かない(見直し QA-6)。
//   行の編集: 帯(位置・右寄せ・下の端では上・スクロールで付いていく・見えなくなったら隠す)・Tab の下書き(rows は変えない)・
//   最後の欄の Tab → 保存 → 取消 → 最初の欄・Enter で 1 回の onRowsChange と元に戻す 1 回・Esc の取消・validateRow のエラーの帯と
//   赤い欄(ツールチップと読み上げの説明も。見直し QB-6)・エラーを押すとその欄・ほかの行を押すと保存(通らなければ留まる)・表の
//   外を押すと保存、外のボタンの stopRowEdit({ cancel: true }) は取消(見直し QB-1)・Excel の 1 行の貼り付けは右の欄へ・編集中の
//   行の Delete は下書き・ほかの行への貼り付けは行の検査で書かない(案内)・rowKeyGetter の無い表で上に行を足しても同じ行に保存
//   (見直し QA-1)・行ごとの高さの行の帯・100 万行の最後の行・ハイコントラスト(Chromium だけ)・英語。
//   React 版と Solid 版(SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/)の両方で回す。
//   スクリーンショットは .out/row-height-edit-*.png。
import { open, check, skip, summary, OUT, FRAMEWORK, BROWSER, SUPPORTS, unexpectedPageErrors, waitIdle, focusGrid, scrollTo, scrollContainer, clearEvents, events, pasteText } from './pw.mjs';

const tag = `${FRAMEWORK}-${BROWSER}`;

const rowBox = async (page, rowIndex) => {
  const boxes = await page.evaluate(
    (i) =>
      [...document.querySelectorAll(`.ssg-body-row[data-row-index="${i}"]`)].map((el) => {
        const r = el.getBoundingClientRect();
        return { top: r.top, height: r.height, width: r.width };
      }),
    rowIndex,
  );
  // 中央のペインの行(いちばん幅の広い行)。
  return boxes.sort((a, b) => b.width - a.width)[0] ?? null;
};
const cellBox = async (page, rowIndex, key) =>
  page.locator(`.ssg-body-row[data-row-index="${rowIndex}"] .ssg-body-cell[data-ssg-col-key="${key}"]`).first().boundingBox();
const clickCell = async (page, rowIndex, key, options) => {
  const box = await cellBox(page, rowIndex, key);
  await page.mouse.click(box.x + Math.min(box.width / 2, 30), box.y + box.height / 2, options);
  await waitIdle(page, 150);
};
const cellTextOf = (page, rowIndex, key) =>
  page.evaluate(
    ({ i, k }) => document.querySelector(`.ssg-body-row[data-row-index="${i}"] .ssg-body-cell[data-ssg-col-key="${k}"]`)?.textContent ?? null,
    { i: rowIndex, k: key },
  );
const colIndex = (page, key) => page.evaluate((k) => window.__grid.getColIndex(k), key);
const rowsAt = (page, indexes) => page.evaluate((list) => list.map((i) => ({ ...window.__rows()[i] })), indexes);
const press = async (page, key, ms = 150) => {
  await page.keyboard.press(key);
  await waitIdle(page, ms);
};
const editor = (page) => page.locator('.ssg-cell-editor-input').first();
const hasEditor = (page) => page.evaluate(() => document.querySelector('.ssg-cell-editor-input') !== null);
const typeInEditor = async (page, text) => {
  await editor(page).fill(text);
  await waitIdle(page, 80);
};
const strip = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('[data-ssg-row-edit-strip]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
      top: r.top,
      bottom: r.bottom,
      left: r.left,
      right: r.right,
      visible: cs.visibility !== 'hidden' && cs.display !== 'none' && r.height > 0,
      text: (el.textContent ?? '').trim(),
      role: el.getAttribute('role'),
      label: el.getAttribute('aria-label'),
      errors: [...el.querySelectorAll('.ssg-row-edit-strip-error')].map((e) => (e.textContent ?? '').trim()),
    };
  });
const editingRowKey = (page) =>
  page.evaluate(() => document.querySelector('.ssg-body-row--row-editing')?.getAttribute('data-row-key') ?? null);
const shellBox = (page) =>
  page.evaluate(() => {
    const r = document.querySelector('.ssg-shell').getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
  });
const activeElementInfo = (page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    return {
      button: el?.getAttribute('data-ssg-row-edit-button') ?? null,
      editor: el?.classList.contains('ssg-cell-editor-input') ?? false,
      tag: el?.tagName ?? null,
    };
  });
const rowsChangeCount = async (page) => (await events(page, 'onRowsChange')).length;
const noticeText = (page) => page.evaluate(() => (document.querySelector('.ssg-grid-notice')?.textContent ?? '').trim() || null);
const startEdit = async (page, rowIndex, key) => {
  const col = await colIndex(page, key);
  await page.evaluate(({ r, c }) => window.__grid.setActiveCell({ row: r, col: c }), { r: rowIndex, c: col });
  await waitIdle(page, 120);
  await focusGrid(page);
  await press(page, 'F2', 200);
};
const useRowEdit = (page, extra = {}) =>
  page.evaluate((e) => {
    window.__setProps({
      editMode: 'row',
      onRowEditStart: (p) => window.__events.push({ type: 'onRowEditStart', payload: { rowKey: p.rowKey, rowIndex: p.rowIndex }, t: performance.now() }),
      onRowEditStop: (p) =>
        window.__events.push({ type: 'onRowEditStop', payload: { rowKey: p.rowKey, reason: p.reason, changed: p.changed }, t: performance.now() }),
      ...e,
    });
  }, extra);
const useValidateRow = (page) =>
  page.evaluate(() =>
    window.__setProps({
      validateRow: (row) => ({
        name: String(row.name ?? '').trim() === '' ? '名前は必須です' : null,
        qty: typeof row.qty === 'number' && row.qty > 900 ? '数量は 900 以下' : null,
      }),
    }),
  );

// ── 行ごとの高さ: 高さと位置・折り返し・縦の揃え・固定行 ──
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=200', viewport: { width: 1400, height: 800 } });
  await page.evaluate(() => window.__grid.applyState({ sort: [] }));
  await page.evaluate(() =>
    window.__setProps({
      getRowHeight: (row, ctx) => (ctx.pinned ? 50 : row.id % 5 === 0 ? 96 : row.id % 2 === 0 ? 48 : undefined),
      pinnedTopRows: [{ id: -1, name: '固定の上', qty: 1, price: 1, category: 'A', date: '', active: false, note: '', score: 1, custom: '', status: 'open', secret: '' }],
    }),
  );
  await waitIdle(page, 300);
  // 高さが変わった行より下の行は位置の変化を transform の transition で滑る(animateRows)。300ms ではまだ滑っている途中のことがあり
  //   (1.20.0 でも同じ。CPU が混んでいると 1〜2px 手前)、位置を比べる前に動きが終わるのを待つ。
  await page
    .waitForFunction(() => !document.getAnimations().some((a) => a.playState === 'running'), null, { timeout: 3000 })
    .catch(() => {});
  const base = await page.evaluate(() => {
    const el = document.querySelector('.ssg-body-row[data-row-index="0"]');
    return el ? el.getBoundingClientRect().height : null;
  });
  const r1 = await rowBox(page, 1);
  const r4 = await rowBox(page, 4);
  const r5 = await rowBox(page, 5);
  check('高さ: 関数の値の行(id 2 = 48px / id 5 = 96px)と既定の行', r1?.height === 48 && r4?.height === 96 && base > 0 && base < 48, { base, r1, r4 });
  check('高さ: 次の行は前の行の下端から(id 5 の下に id 6)', r4 && r5 && Math.abs(r4.top + r4.height - r5.top) < 1, { r4, r5 });
  const pinned = await page.evaluate(() => {
    const el = document.querySelector('.ssg-pinned-row, [data-ssg-pinned-row]');
    return el ? Math.round(el.getBoundingClientRect().height) : null;
  });
  check('固定行: ctx.pinned の高さ(50px)', pinned === 50, pinned);
  // 縦の揃え: 背の高い行の文字は真ん中(既定)。
  const centered = await page.evaluate(() => {
    const cell = document.querySelector('.ssg-body-row[data-row-index="4"] .ssg-body-cell[data-ssg-col-key="name"]');
    if (!cell) return null;
    const r = cell.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(cell);
    const t = range.getBoundingClientRect();
    return { cellMid: r.top + r.height / 2, textMid: t.top + t.height / 2 };
  });
  check('縦の揃え: 背の高い行の文字は真ん中(既定)', centered && Math.abs(centered.cellMid - centered.textMid) < 4, centered);
  // 折り返し: 備考の列を wrapText にすると、背の高い行(id 5 = 96px。備考を長くする)で 2 行以上・上にそろう。
  await page.evaluate(() => {
    window.__setRows(window.__rows().map((r) => (r.id === 5 ? { ...r, note: '折り返しを確かめる長い備考です。'.repeat(4) } : r)));
    window.__setColumns(window.__columns().map((c) => (c.key === 'note' ? { ...c, wrapText: true, width: 160 } : c)));
  });
  await waitIdle(page, 300);
  const wrap = await page.evaluate(() => {
    const cell = document.querySelector('.ssg-body-row[data-row-index="4"] .ssg-body-cell[data-ssg-col-key="note"]');
    if (!cell) return null;
    const r = cell.getBoundingClientRect();
    // 文字の行(文字のノードの矩形だけ。要素の箱は数えない)。
    const rects = [];
    const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(node);
      rects.push(...[...range.getClientRects()].filter((x) => x.width > 0 && x.top < r.bottom));
    }
    const tops = [...new Set(rects.map((x) => Math.round(x.top)))];
    return {
      wrapClass: cell.classList.contains('ssg-body-cell--wrap'),
      lines: tops.length,
      firstTop: Math.min(...rects.map((x) => x.top)) - r.top,
      lastBottom: Math.max(...rects.map((x) => x.bottom)),
      cellBottom: r.bottom,
    };
  });
  check('折り返し: wrapText の列は折り返して 2 行以上(.ssg-body-cell--wrap)', wrap?.wrapClass === true && wrap.lines >= 2, wrap);
  check('折り返し: 上にそろい、セルの下で切れる', wrap && wrap.firstTop < 12, wrap);
  await page.screenshot({ path: `${OUT}row-height-edit-${tag}-heights.png` });

  // 見直し QA-6: 画面より上の行の高さが変わっても見ている行は動かない。
  await page.evaluate(() => window.__grid.scrollToRow(120, { align: 'start' }));
  await waitIdle(page, 300);
  // 行の途中を見ている形にする(行の中の位置も保つかを見る)。
  await page.evaluate(() => {
    document.querySelector('.ssg-scroll-container').scrollTop += 20;
  });
  await waitIdle(page, 300);
  const firstVisible = () =>
    page.evaluate(() => {
      const sc = document.querySelector('.ssg-scroll-container');
      const top = sc.getBoundingClientRect().top;
      // 見出しと固定行(sticky)の下端。固定行の高さも getRowHeight で変わるので、行の位置はここからの距離で比べる。
      const header = document.querySelector('.ssg-header-cell')?.getBoundingClientRect().bottom ?? top;
      const pinned = [...document.querySelectorAll('.ssg-pinned-row, [data-ssg-pinned-row]')].map((el) => el.getBoundingClientRect().bottom);
      const sticky = Math.max(header, ...pinned);
      const rows = [...document.querySelectorAll('.ssg-body-row[data-row-index]')]
        .map((el) => ({ i: Number(el.getAttribute('data-row-index')), key: el.getAttribute('data-row-key'), r: el.getBoundingClientRect() }))
        .filter((x) => x.r.bottom > sticky + 1)
        .sort((a, b) => a.r.top - b.r.top);
      return rows[0] ? { key: rows[0].key, top: Math.round(rows[0].r.top - sticky) } : null;
    });
  const before = await firstVisible();
  await page.evaluate(() => window.__setProps({ getRowHeight: (row, ctx) => (ctx.pinned ? 50 : row.id < 100 ? 70 : row.id % 5 === 0 ? 96 : row.id % 2 === 0 ? 48 : undefined) }));
  await waitIdle(page, 400);
  const after = await firstVisible();
  check('見ている行を保つ: 上の行の高さが変わっても同じ行が同じ位置(QA-6)', before && after && before.key === after.key && Math.abs(before.top - after.top) <= 2, { before, after });
  // 実アプリの点検 RH3-01 / RH3-02: getRowHeight を外す(高さのそろった表へ)・付け直すときも見ている行を保つ。
  await page.evaluate(() => window.__setProps({ getRowHeight: undefined }));
  await waitIdle(page, 400);
  const uniform = await firstVisible();
  check('見ている行を保つ: getRowHeight を外しても同じ行が同じ位置(RH3-02)', before && uniform && before.key === uniform.key && Math.abs(before.top - uniform.top) <= 2, { before, uniform });
  await page.evaluate(() => window.__setProps({ getRowHeight: (row) => (row.id % 3 === 0 ? 120 : 60) }));
  await waitIdle(page, 400);
  const back = await firstVisible();
  check('見ている行を保つ: 別の getRowHeight を付けても同じ行が同じ位置(RH3-01)', before && back && before.key === back.key && Math.abs(before.top - back.top) <= 2, { before, back });
  check('ページのエラーなし(高さ)', unexpectedPageErrors(pageErrors).length === 0, pageErrors);
  await close();
}

// ── 100 万行 × 行ごとの高さ(上限で止まり、ずれない) ──
{
  const { page, pageErrors, close } = await open('big', { viewport: { width: 1400, height: 800 } });
  await page.evaluate(() => window.__setProps({ getRowHeight: (row) => (row.id % 2 === 0 ? 60 : undefined) }));
  await waitIdle(page, 600);
  const geometry = await page.evaluate(() => {
    const sc = document.querySelector('.ssg-scroll-container');
    return { scrollHeight: sc.scrollHeight, count: window.__grid.getRowCounts().total };
  });
  const limit = BROWSER === 'geckodriver' || BROWSER.startsWith('firefox') ? 8_000_000 : 15_000_000;
  check('100 万行: 本体の高さは上限のところで止まる(縮めて写す)', geometry.count === 1_000_000 && geometry.scrollHeight <= limit + 2000 && geometry.scrollHeight > limit - 2000, { geometry, limit });
  await focusGrid(page);
  await page.evaluate(() => window.__grid.setActiveCell({ row: 0, col: 1 }));
  await focusGrid(page);
  await press(page, 'Control+End', 600);
  const last = await page.evaluate(() => {
    const sc = document.querySelector('.ssg-scroll-container');
    const scRect = sc.getBoundingClientRect();
    const el = [...document.querySelectorAll('.ssg-body-row[data-row-index="999999"]')].sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
    const header = document.querySelector('.ssg-header-cell')?.getBoundingClientRect();
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, height: r.height, scBottom: scRect.bottom, headerVisible: header ? header.bottom > scRect.top : false, active: window.__grid.getActiveCell() };
  });
  check('100 万行: Ctrl+End で最後の行(id 1,000,000 = 60px)が下に見える', last && last.height === 60 && last.bottom <= last.scBottom + 1 && last.active?.row === 999999, last);
  check('100 万行: 列見出しは見えたまま', last?.headerVisible === true, last);
  await page.evaluate(() => window.__grid.scrollToRow(500000, { align: 'start' }));
  await waitIdle(page, 500);
  const mid = await page.evaluate(() => {
    const el = document.querySelector('.ssg-body-row[data-row-index="500000"]');
    return el ? { aria: el.getAttribute('aria-rowindex'), top: el.getBoundingClientRect().top } : null;
  });
  check('100 万行: scrollToRow(500000) でその行が描かれる', mid !== null, mid);
  await press(page, 'Control+Home', 500);
  const top = await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTop);
  check('100 万行: Ctrl+Home で先頭へ', top === 0, top);
  // 100 万行の最後の行で行の編集: 帯は行の上(下に余地が無い)。
  await useRowEdit(page);
  await press(page, 'Control+End', 600);
  await page.evaluate(() => window.__grid.setActiveCell({ row: 999999, col: window.__grid.getColIndex('name') }));
  await focusGrid(page);
  await press(page, 'F2', 300);
  const s = await strip(page);
  const r = await rowBox(page, 999999);
  check('100 万行: 最後の行の行の編集の帯は行の上', s?.visible === true && r && s.bottom <= r.top + 1, { s, r });
  await press(page, 'Escape', 200);
  await press(page, 'Escape', 200);
  check('ページのエラーなし(100 万行)', unexpectedPageErrors(pageErrors).length === 0, pageErrors);
  await close();
}

// ── 行の編集: 帯・Tab の下書き・保存・元に戻す・取消・Tab の順 ──
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=60', viewport: { width: 1400, height: 800 } });
  await page.evaluate(() => window.__grid.applyState({ sort: [] }));
  await useRowEdit(page);
  await waitIdle(page, 200);
  await clearEvents(page);
  const original = (await rowsAt(page, [2]))[0];
  await startEdit(page, 2, 'name');
  const s = await strip(page);
  const r2 = await rowBox(page, 2);
  const shell = await shellBox(page);
  check('帯: F2 で行の編集が始まり、行の下に帯(role=group・名前「行の編集」)', s?.visible === true && r2 && Math.abs(s.top - (r2.top + r2.height)) <= 6 && s.role === 'group' && s.label === '行の編集', { s, r2 });
  check('帯: 右寄せ(表の右の端の近く)', s && shell.right - s.right < 40, { s, shell });
  check('帯: 保存・取消のボタン', /保存/.test(s?.text ?? '') && /取消/.test(s?.text ?? ''), s?.text);
  check('帯: 行の印(.ssg-body-row--row-editing)と onRowEditStart 1 回', (await editingRowKey(page)) === String(original.id) && (await events(page, 'onRowEditStart')).length === 1, await events(page, 'onRowEditStart'));
  await typeInEditor(page, '下書きの名前');
  await press(page, 'Tab', 200);
  const qtyEditor = await hasEditor(page);
  const afterTab = (await rowsAt(page, [2]))[0];
  check('Tab: 下書きへ書いて次の欄(数量)のエディタ。rows は変えない', qtyEditor && afterTab.name === original.name && (await rowsChangeCount(page)) === 0, afterTab);
  check('Tab: 下書きはセルに見える', (await cellTextOf(page, 2, 'name')) === '下書きの名前', await cellTextOf(page, 2, 'name'));
  await typeInEditor(page, '7');
  await press(page, 'Enter', 300);
  const saved = (await rowsAt(page, [2]))[0];
  check('Enter: 1 回の onRowsChange で行に入る・帯は消える', (await rowsChangeCount(page)) === 1 && saved.name === '下書きの名前' && saved.qty === 7 && (await strip(page)) === null, { saved, n: await rowsChangeCount(page) });
  const stop = await events(page, 'onRowEditStop');
  check('Enter: onRowEditStop は save / changed', stop.length === 1 && stop[0].payload.reason === 'save' && stop[0].payload.changed === true, stop);
  await focusGrid(page);
  await press(page, 'Control+z', 300);
  const undone = (await rowsAt(page, [2]))[0];
  check('元に戻す: 1 回で行の全部の欄が戻る', undone.name === original.name && undone.qty === original.qty, undone);

  // Esc の取消。
  await clearEvents(page);
  await startEdit(page, 3, 'name');
  await typeInEditor(page, '捨てる');
  await press(page, 'Tab', 150);
  await press(page, 'Escape', 150);
  if (await hasEditor(page)) await press(page, 'Escape', 150);
  const cancelled = await events(page, 'onRowEditStop');
  check('Esc: 取り消し(rows は変えない・帯は消える・cancel)', (await rowsChangeCount(page)) === 0 && (await strip(page)) === null && cancelled[0]?.payload.reason === 'cancel', cancelled);

  // 最後の欄の Tab → 保存 → 取消 → 最初の欄。
  const lastKey = await page.evaluate(() => {
    const cols = window.__columns().filter((c) => c.visible !== false && c.editable !== false && c.readOnly !== true && c.editor?.type !== 'checkbox');
    return cols[cols.length - 1]?.key ?? null;
  });
  await startEdit(page, 4, lastKey);
  await press(page, 'Tab', 200);
  const a1 = await activeElementInfo(page);
  await press(page, 'Tab', 150);
  const a2 = await activeElementInfo(page);
  await press(page, 'Tab', 200);
  const a3 = await activeElementInfo(page);
  check('Tab の順: 最後の欄 → 保存 → 取消 → 最初の欄', a1.button === 'save' && a2.button === 'cancel' && a3.editor === true, { lastKey, a1, a2, a3 });
  await press(page, 'Escape', 150);
  if (await strip(page)) await press(page, 'Escape', 150);

  // 帯のボタン(マウス)。
  await startEdit(page, 5, 'name');
  await typeInEditor(page, 'ボタンで保存');
  await page.locator('[data-ssg-row-edit-button="save"]').click();
  await waitIdle(page, 300);
  check('帯の「保存」を押すと保存', (await rowsAt(page, [5]))[0].name === 'ボタンで保存' && (await strip(page)) === null, (await rowsAt(page, [5]))[0]);
  await startEdit(page, 6, 'name');
  await typeInEditor(page, 'ボタンで取消');
  const nameBefore = (await rowsAt(page, [6]))[0].name;
  await page.locator('[data-ssg-row-edit-button="cancel"]').click();
  await waitIdle(page, 300);
  check('帯の「取消」を押すと取り消し', (await rowsAt(page, [6]))[0].name === nameBefore && (await strip(page)) === null, (await rowsAt(page, [6]))[0]);

  // スクロールで付いていき、見えなくなったら隠す。
  await startEdit(page, 8, 'name');
  const s0 = await strip(page);
  await scrollTo(page, 60);
  await waitIdle(page, 250);
  const s1 = await strip(page);
  const r8 = await rowBox(page, 8);
  check('帯: 縦のスクロールで行に付いていく', s0 && s1 && r8 && Math.abs(s1.top - (r8.top + r8.height)) <= 6 && Math.abs(s0.top - s1.top - 60) <= 6, { s0, s1, r8 });
  await scrollTo(page, 1400);
  await waitIdle(page, 300);
  const s2 = await strip(page);
  check('帯: 行が見えなくなったら隠す', s2 === null || s2.visible === false, s2);
  await scrollTo(page, 0);
  await waitIdle(page, 250);
  await press(page, 'Escape', 150);
  if (await strip(page)) await press(page, 'Escape', 150);

  // 下の端の行では帯は行の上。
  await page.evaluate(() => window.__grid.scrollToRow(59, { align: 'end' }));
  await waitIdle(page, 300);
  await startEdit(page, 59, 'name');
  const sb = await strip(page);
  const r59 = await rowBox(page, 59);
  check('帯: 表の下の端の行では行の上', sb?.visible === true && r59 && sb.bottom <= r59.top + 2, { sb, r59 });
  await press(page, 'Escape', 150);
  if (await strip(page)) await press(page, 'Escape', 150);
  await page.screenshot({ path: `${OUT}row-height-edit-${tag}-strip.png` });
  check('ページのエラーなし(帯と保存)', unexpectedPageErrors(pageErrors).length === 0, pageErrors);
  await close();
}

// ── validateRow: エラーの帯と赤い欄・押すとその欄・ほかの行・表の外 ──
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=60', viewport: { width: 1400, height: 800 } });
  await page.evaluate(() => window.__grid.applyState({ sort: [] }));
  await useRowEdit(page);
  await useValidateRow(page);
  await waitIdle(page, 200);
  await clearEvents(page);
  const original = (await rowsAt(page, [1]))[0];
  await startEdit(page, 1, 'qty');
  await typeInEditor(page, '950');
  await press(page, 'Enter', 300);
  const s = await strip(page);
  const err = await page.evaluate(() => {
    const cell = document.querySelector('.ssg-body-row[data-row-index="1"] .ssg-body-cell.ssg-body-cell--row-edit-error');
    return cell
      ? { key: cell.getAttribute('data-ssg-col-key'), invalid: cell.getAttribute('aria-invalid'), tip: cell.getAttribute('data-ssg-tooltip'), desc: cell.getAttribute('aria-description') }
      : null;
  });
  check('検査: 通らなければ保存しない(rows は変えない・帯は残る)', (await rowsChangeCount(page)) === 0 && s?.visible === true && (await rowsAt(page, [1]))[0].qty === original.qty, s);
  check('検査: 帯にメッセージ(数量: 数量は 900 以下)', s?.errors.some((t) => t.includes('数量は 900 以下')) === true, s?.errors);
  check('検査: 欄に赤い枠(aria-invalid)', err?.key === 'qty' && err.invalid === 'true', err);
  const tooltipOk = (err?.tip ?? '').includes('数量は 900 以下') || (err?.desc ?? '').includes('数量は 900 以下');
  check('検査: メッセージはセルのツールチップか読み上げの説明にも(QB-6)', tooltipOk, err);
  // Esc(エディタの中でも)は行の直しをすべて捨てる。
  await press(page, 'Escape', 150);
  if (await strip(page)) await press(page, 'Escape', 150);
  check('検査: Esc で捨てる(行は元のまま)', (await strip(page)) === null && (await rowsAt(page, [1]))[0].qty === original.qty, await strip(page));
  // 名前を空に → 帯のエラーを押すとその欄。
  await startEdit(page, 1, 'name');
  await typeInEditor(page, '');
  await press(page, 'Tab', 200);
  await page.locator('[data-ssg-row-edit-button="save"]').click();
  await waitIdle(page, 300);
  const errors = await page.locator('.ssg-row-edit-strip-error').count();
  await page.locator('.ssg-row-edit-strip-error').first().click();
  await waitIdle(page, 250);
  const opened = await page.evaluate(() => {
    const ed = document.querySelector('.ssg-cell-editor-input');
    return ed ? window.__grid.getActiveCell() : null;
  });
  const nameCol = await colIndex(page, 'name');
  check('検査: 帯のエラーを押すとその欄のエディタ', errors >= 1 && opened?.col === nameCol && opened.row === 1, { errors, opened });
  // 通らないままほかの行を押すと留まる。
  await clickCell(page, 6, 'price');
  check('ほかの行: 通らなければ行に留まる', (await strip(page))?.visible === true && (await editingRowKey(page)) === String(original.id), await editingRowKey(page));
  const focusAfterBlock = await activeElementInfo(page);
  const activeAfterBlock = await page.evaluate(() => window.__grid.getActiveCell());
  check('ほかの行: 留まったらエラーの欄(名前)のエディタにフォーカス(段 6 の修正)', focusAfterBlock.editor === true && activeAfterBlock?.col === nameCol && activeAfterBlock.row === 1, { focusAfterBlock, activeAfterBlock });
  // そのまま打つと欄に入る(エラーが消える 1 文字目も消えない。段 6 の修正)。
  await page.keyboard.type('直した名前');
  await waitIdle(page, 150);
  const typed = await page.evaluate(() => document.querySelector('.ssg-cell-editor-input')?.value ?? null);
  const stripAfterType = await strip(page);
  check('検査: 保存できなかった後に打った文字は欄に残り、直ったらエラーはすぐ消える(段 6 の修正)', typed === '直した名前' && stripAfterType?.errors.every((t) => !t.includes('名前は必須です')) === true, { typed, errors: stripAfterType?.errors });
  // 直してからほかの行を押すと保存。
  await press(page, 'Tab', 150);
  await typeInEditor(page, '5');
  await press(page, 'Tab', 150);
  await clickCell(page, 6, 'price');
  const fixed = (await rowsAt(page, [1]))[0];
  check('ほかの行: 直してから押すと保存(onRowsChange 1 回)', fixed.name === '直した名前' && fixed.qty === 5 && (await rowsChangeCount(page)) === 1 && (await strip(page)) === null, { fixed, n: await rowsChangeCount(page) });

  // 表の外を押すと保存。外のボタンの stopRowEdit({ cancel: true }) は取消(QB-1)。数量が 900 を超える行もあるので検査は外す。
  await page.evaluate(() => window.__setProps({ validateRow: undefined }));
  await waitIdle(page, 150);
  await page.evaluate(() => {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:10;display:flex;gap:8px';
    const cancel = document.createElement('button');
    cancel.id = 'outside-cancel';
    cancel.textContent = '外の取消';
    cancel.addEventListener('click', () => window.__events.push({ type: 'outside-cancel', payload: window.__grid.stopRowEdit({ cancel: true }), t: performance.now() }));
    const plain = document.createElement('button');
    plain.id = 'outside-plain';
    plain.textContent = '外のボタン';
    host.append(cancel, plain);
    document.body.append(host);
  });
  await clearEvents(page);
  await startEdit(page, 3, 'name');
  await typeInEditor(page, '外を押して保存');
  await page.locator('#outside-plain').click();
  await waitIdle(page, 300);
  check('表の外: 押すと保存', (await rowsAt(page, [3]))[0].name === '外を押して保存' && (await strip(page)) === null, (await rowsAt(page, [3]))[0]);
  const nameBefore = (await rowsAt(page, [4]))[0].name;
  await startEdit(page, 4, 'name');
  await typeInEditor(page, '外の取消で捨てる');
  await page.locator('#outside-cancel').click();
  await waitIdle(page, 300);
  const outside = await events(page, 'outside-cancel');
  check('表の外: 外のボタンの stopRowEdit({ cancel: true }) は保存せずに取消(QB-1)', (await rowsAt(page, [4]))[0].name === nameBefore && outside[0]?.payload === true && (await strip(page)) === null, { row: (await rowsAt(page, [4]))[0], outside });
  check('ページのエラーなし(検査)', unexpectedPageErrors(pageErrors).length === 0, pageErrors);
  await close();
}

// ── まとめて書く操作: Excel の 1 行の貼り付け・編集中の行の Delete・ほかの行への貼り付けの行の検査 ──
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=40', viewport: { width: 1400, height: 800 } });
  await page.evaluate(() => window.__grid.applyState({ sort: [] }));
  await useRowEdit(page, { enableRangeSelection: true });
  await useValidateRow(page);
  await waitIdle(page, 200);
  await clearEvents(page);
  // エディタの中で Excel の 1 行(タブ区切り)を貼ると右の欄へ。
  await startEdit(page, 2, 'name');
  await editor(page).fill('');
  await editor(page).focus();
  await pasteText(page, '貼った名前\t12\t345.6');
  await waitIdle(page, 250);
  const pasted = { name: await cellTextOf(page, 2, 'name'), qty: await cellTextOf(page, 2, 'qty'), price: await cellTextOf(page, 2, 'price') };
  const untouched = (await rowsAt(page, [2]))[0];
  check('貼り付け: エディタの中の Excel の 1 行は右の欄へ分けて下書きに(rows は変えない)', pasted.name === '貼った名前' && pasted.qty === '12' && /345/.test(pasted.price ?? '') && untouched.name !== '貼った名前', { pasted, untouched: untouched.name });
  await press(page, 'Escape', 150);
  if (await strip(page)) await press(page, 'Escape', 150);
  check('Esc: 貼った下書きを捨てる', (await strip(page)) === null && (await rowsAt(page, [2]))[0].name === untouched.name, await strip(page));
  // 編集中の行の Delete は下書き(最後の欄の Tab で帯の「保存」へ移り、エディタを閉じてから同じ行の数量を選ぶ)。
  const lastKey = await page.evaluate(() => {
    const cols = window.__columns().filter((c) => c.visible !== false && c.editable !== false && c.readOnly !== true && c.editor?.type !== 'checkbox');
    return cols[cols.length - 1]?.key ?? null;
  });
  await startEdit(page, 2, lastKey);
  await press(page, 'Tab', 200);
  const editorAfterClick = await hasEditor(page);
  await page.evaluate((c) => window.__grid.selectRange({ start: { row: 2, col: c }, end: { row: 2, col: c } }), await colIndex(page, 'qty'));
  await focusGrid(page);
  await press(page, 'Delete', 200);
  check('Delete: 編集中の行は下書きへ(rows は変えない)', (await cellTextOf(page, 2, 'qty')) === '' && (await rowsChangeCount(page)) === 0 && (await rowsAt(page, [2]))[0].qty === untouched.qty && (await strip(page))?.visible === true, { qty: await cellTextOf(page, 2, 'qty'), editorAfterClick, strip: await strip(page) });
  await press(page, 'Escape', 200);
  if (await strip(page)) await press(page, 'Escape', 200);
  check('Esc: 下書きを捨てる', (await strip(page)) === null && (await rowsAt(page, [2]))[0].name === untouched.name, await strip(page));
  // ほかの行への貼り付け: 名前を空にする行は書かない(案内)。数量だけの行は書く。
  await clearEvents(page);
  const nameCol = await colIndex(page, 'name');
  await page.evaluate(({ c }) => window.__grid.selectRange({ start: { row: 5, col: c }, end: { row: 6, col: c + 1 } }), { c: nameCol });
  await focusGrid(page);
  await pasteText(page, '\t10\n名前あり\t20');
  await waitIdle(page, 300);
  const [r5, r6] = await rowsAt(page, [5, 6]);
  const notice = await noticeText(page);
  check('行の検査: 名前を空にする行は書かず、ほかの行は書く', r5.name !== '' && r6.name === '名前あり' && r6.qty === 20, { r5, r6 });
  check('行の検査: セルの近くに案内(1 行は検査を通らない)', notice !== null && notice.includes('1 行') && notice.includes('名前は必須です'), notice);
  check('ページのエラーなし(まとめて書く)', unexpectedPageErrors(pageErrors).length === 0, pageErrors);
  await close();
}

// ── rowKeyGetter の無い表で上に行を足しても同じ行に保存(QA-1)・行ごとの高さの行の帯 ──
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=30', viewport: { width: 1400, height: 800 } });
  await page.evaluate(() => window.__grid.applyState({ sort: [] }));
  await useRowEdit(page, { rowKeyGetter: undefined });
  await waitIdle(page, 200);
  const target = (await rowsAt(page, [3]))[0];
  await startEdit(page, 3, 'name');
  await typeInEditor(page, 'キーの無い表');
  await press(page, 'Tab', 150);
  await page.evaluate(() => {
    const extra = { ...window.__rows()[0], id: 9999, name: '上に足した行' };
    window.__setRows([extra, ...window.__rows()]);
  });
  await waitIdle(page, 300);
  await focusGrid(page);
  await page.locator('[data-ssg-row-edit-button="save"]').click().catch(() => null);
  await waitIdle(page, 300);
  const after = await page.evaluate((id) => {
    const rows = window.__rows();
    return { saved: rows.find((r) => r.id === id)?.name ?? null, shifted: rows[3]?.name ?? null, top: rows[0]?.name ?? null, len: rows.length };
  }, target.id);
  check('キーの無い表: 上に行を足しても下書きは同じ行に保存(QA-1)', after.saved === 'キーの無い表' && after.top === '上に足した行' && after.len === 31, after);

  // 行ごとの高さの行(96px)で行の編集: 帯はその行の下。
  await page.evaluate(() => window.__setProps({ rowKeyGetter: (row) => row.id, getRowHeight: (row) => (row.id % 4 === 0 ? 96 : undefined) }));
  await waitIdle(page, 300);
  const tallIndex = await page.evaluate(() => window.__rows().findIndex((r) => r.id === 4));
  await startEdit(page, tallIndex, 'name');
  const s = await strip(page);
  const r = await rowBox(page, tallIndex);
  const edBox = await editor(page).boundingBox().catch(() => null);
  check('行ごとの高さ: 背の高い行(96px)の帯は行の下', r?.height === 96 && s?.visible === true && Math.abs(s.top - (r.top + r.height)) <= 6, { s, r });
  check('行ごとの高さ: エディタは行の中', edBox && r && edBox.y >= r.top - 1 && edBox.y + edBox.height <= r.top + r.height + 1, { edBox, r });
  await page.screenshot({ path: `${OUT}row-height-edit-${tag}-tall-edit.png` });
  await press(page, 'Escape', 150);
  if (await strip(page)) await press(page, 'Escape', 150);

  // ハイコントラスト(Windows の強制カラー): 編集中の行に枠(QB-6)。
  if (SUPPORTS.emulateMedia) {
    await page.emulateMedia({ forcedColors: 'active' });
    await startEdit(page, 1, 'name');
    const outline = await page.evaluate(() => {
      const row = document.querySelector('.ssg-body-row--row-editing');
      if (!row) return null;
      const cs = getComputedStyle(row);
      return { style: cs.outlineStyle, width: cs.outlineWidth };
    });
    check('ハイコントラスト: 編集中の行に枠(QB-6)', outline?.style === 'solid' && outline.width === '2px', outline);
    await press(page, 'Escape', 150);
    if (await strip(page)) await press(page, 'Escape', 150);
    await page.emulateMedia({ forcedColors: 'none' });
  } else {
    skip('ハイコントラスト: 編集中の行に枠(QB-6)', 'emulateMedia が無いブラウザ');
  }
  check('ページのエラーなし(キーの無い表・背の高い行)', unexpectedPageErrors(pageErrors).length === 0, pageErrors);
  await close();
}

// ── 実アプリの点検の修正(段 6c): Tab で文字を選ぶ・帯の Ctrl+Z・Esc の印・選択の一覧の Esc・エラーの欄の印・ページ送りの保存 ──
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=120', viewport: { width: 1400, height: 800 } });
  await page.evaluate(() => window.__grid.applyState({ sort: [] }));
  await page.evaluate(() => window.__setRows(window.__rows().map((r, i) => (i < 40 ? { ...r, note: `メモ ${r.id}` } : r))));
  await useRowEdit(page);
  await useValidateRow(page);
  await waitIdle(page, 200);

  // RH6-01: Tab / Shift+Tab で移った欄の文字は選んだ状態で開き、打てば置き換わる。
  await startEdit(page, 2, 'score');
  await press(page, 'Shift+Tab', 250);
  const sel = await page.evaluate(() => {
    const el = document.querySelector('.ssg-cell-editor-input');
    return el ? { key: el.closest('[data-ssg-col-key]')?.getAttribute('data-ssg-col-key') ?? null, start: el.selectionStart, end: el.selectionEnd, value: el.value } : null;
  });
  check('Tab: 移った欄の文字は選んだ状態(RH6-01)', sel && sel.value.length > 0 && sel.start === 0 && sel.end === sel.value.length, sel);
  await page.keyboard.type('置き換え');
  await waitIdle(page, 100);
  const replaced = await page.evaluate(() => document.querySelector('.ssg-cell-editor-input')?.value ?? null);
  check('Tab: 移った欄で打つと置き換わる(RH6-01)', replaced === '置き換え', replaced);

  // RH2-04: 帯のボタンにいるときの Ctrl+Z も行の編集を取り消す。RH1-02: 行の編集の間は帯の Esc にもグリッドの印。
  await page.locator('[data-ssg-row-edit-button="save"]').focus();
  await waitIdle(page, 200);
  const standing = await page.evaluate(() => document.activeElement?.getAttribute('data-mantine-stop-propagation') ?? null);
  check('Esc の印: 帯のボタンにも前もって付く(Mantine の Modal を閉じない。RH1-02)', standing !== null, standing);
  await clearEvents(page);
  await press(page, 'Control+z', 300);
  const undoStop = await events(page, 'onRowEditStop');
  check('帯の Ctrl+Z: 行の編集を取り消す(rows は変えない。RH2-04)', (await strip(page)) === null && undoStop[0]?.payload.reason === 'cancel' && (await rowsChangeCount(page)) === 0 && (await cellTextOf(page, 2, 'note')) === 'メモ 3', { undoStop, note: await cellTextOf(page, 2, 'note') });
  await startEdit(page, 3, 'name');
  await page.locator('[data-ssg-row-edit-button="cancel"]').focus();
  await waitIdle(page, 200);
  await page.evaluate(() => {
    window.__escPrevented = null;
    // グリッドは印を付けた Escape の伝播をルートで止めるので、window の capture(グリッドの capture より後に付けたもの)で見る。
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.__escPrevented = e.defaultPrevented; }, { once: true, capture: true });
  });
  await press(page, 'Escape', 250);
  const escPrevented = await page.evaluate(() => window.__escPrevented);
  check('Esc の印: 帯の Esc はグリッドが使う(preventDefault)・行を取り消す(RH1-02)', escPrevented === true && (await strip(page)) === null, escPrevented);

  // RH4-06: 選択の一覧を開いている間の Esc は一覧を閉じるだけ(行の編集は続く)。
  await startEdit(page, 4, 'category');
  await page.keyboard.press('Alt+ArrowDown');
  await waitIdle(page, 300);
  const listOpen = await page.evaluate(() => document.querySelector('.ssg-select-editor-popover [role="listbox"], [role="listbox"]') !== null);
  await press(page, 'Escape', 250);
  const afterListEsc = await page.evaluate(() => ({ list: document.querySelector('[role="listbox"]') !== null, editing: document.querySelector('.ssg-body-row--row-editing') !== null }));
  check('選択の一覧の Esc: 一覧を閉じるだけで行の編集は続く(RH4-06)', listOpen && afterListEsc.list === false && afterListEsc.editing === true, { listOpen, afterListEsc });
  await press(page, 'Escape', 200);
  if (await strip(page)) await press(page, 'Escape', 200);

  // RH2-01: 「保存」で開いたエラーの欄のエディタにも印と説明。
  await startEdit(page, 5, 'name');
  await typeInEditor(page, '');
  await press(page, 'Tab', 200);
  await page.locator('[data-ssg-row-edit-button="save"]').click();
  await waitIdle(page, 400);
  const errEditor = await page.evaluate(() => {
    const el = document.querySelector('.ssg-cell-editor-input');
    const box = el?.closest('[data-ssg-row-edit-error]');
    return el ? { key: el.closest('[data-ssg-col-key]')?.getAttribute('data-ssg-col-key') ?? null, marked: box !== null && box !== undefined, description: el.getAttribute('aria-description') ?? box?.getAttribute('aria-description') ?? null, focused: document.activeElement === el } : null;
  });
  check('エラーの欄: 「保存」で開いたエディタに印と説明(RH2-01)', errEditor?.marked === true && /名前は必須です/.test(errEditor.description ?? '') && errEditor.focused === true, errEditor);
  await press(page, 'Escape', 200);
  if (await strip(page)) await press(page, 'Escape', 200);

  // RH4-02: ページ送りのボタンは押した時点で保存してから替える。通らなければ替えずに最初のエラーの欄。
  await page.evaluate(() => window.__setProps({ pagination: { pageSize: 20 } }));
  await waitIdle(page, 300);
  await clearEvents(page);
  await startEdit(page, 6, 'name');
  await typeInEditor(page, 'ページ送りで保存');
  await page.locator('button[aria-label="次のページ"]').click();
  await waitIdle(page, 400);
  const pageAfterSave = await page.evaluate(() => window.__grid.getPageInfo()?.page ?? null);
  check('ページ送り: 押した時点で保存してから次のページ(RH4-02)', (await rowsChangeCount(page)) === 1 && (await rowsAt(page, [6]))[0].name === 'ページ送りで保存' && pageAfterSave === 1 && (await strip(page)) === null, { pageAfterSave, n: await rowsChangeCount(page) });
  await startEdit(page, 21, 'name');
  await typeInEditor(page, '');
  await page.locator('button[aria-label="次のページ"]').click();
  await waitIdle(page, 400);
  const blocked = await page.evaluate(() => ({
    page: window.__grid.getPageInfo()?.page ?? null,
    editing: document.querySelector('.ssg-body-row--row-editing') !== null,
    editorKey: document.querySelector('.ssg-cell-editor-input')?.closest('[data-ssg-col-key]')?.getAttribute('data-ssg-col-key') ?? null,
  }));
  const blockedStrip = await strip(page);
  check('ページ送り: 通らなければページを替えず、最初のエラーの欄を開く(RH4-02)', blocked.page === 1 && blocked.editing && (await rowsChangeCount(page)) === 1 && /名前は必須です/.test(blockedStrip?.text ?? ''), { blocked, blockedStrip });
  await press(page, 'Escape', 200);
  if (await strip(page)) await press(page, 'Escape', 200);
  check('ページのエラーなし(段 6c)', unexpectedPageErrors(pageErrors).length === 0, pageErrors);
  await close();
}

// ── 英語 ──
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=30&lang=en', viewport: { width: 1400, height: 800 } });
  await useRowEdit(page);
  await useValidateRow(page);
  await waitIdle(page, 200);
  await startEdit(page, 2, 'name');
  const s = await strip(page);
  check('英語: 帯のボタンと名前(Save / Cancel / Row editing)', /Save/.test(s?.text ?? '') && /Cancel/.test(s?.text ?? '') && !/[　-ヿ一-鿿]/.test(s?.text ?? '') && /row/i.test(s?.label ?? ''), s);
  await press(page, 'Escape', 150);
  if (await strip(page)) await press(page, 'Escape', 150);
  check('ページのエラーなし(英語)', unexpectedPageErrors(pageErrors).length === 0, pageErrors);
  await close();
}

void scrollContainer;
summary();