// 追加(2.8.1): 2.8.0 の総点検(docs/audits/2026-12-25-sweep/)の急ぎの所見の、実ブラウザでの確かめ。
//   - V1-05 標準の右クリックのメニューを開いている間に行が減っても落ちず、メニューを閉じる(その後も表が動く)。
//   - V3-02 メモを書いている間に行が減っても落ちず、書いた分を保存して閉じる。
//   - V1-08 number のエディタの上でホイールを回しながら打っても、数字が落ちず、値も増減しない。
//   - V1-03 ハンドルの書き込み 2 回の間に 1 秒を超える同期の処理があっても、1 回目が消えない。
//   残りの高・中:
//   - V3-03 / A3-04 打っている途中で行が消えた・取り直しが始まったとき、続きの文字を別の行へ入れない(選び直せば打てる)。
//   - V1-06 serverSide の表でメニューを開いている間に取り直しで行がずれても、右クリックした行に効く。
//   - V3-04 フィルハンドルを引く途中で行が動いたらやめる(値だけの更新なら続ける)。
//   - V3-08 日本語の変換の途中で行がずれても始めた行へ入り、消えたら捨てる(Chromium だけ)。
//   Solid 版は SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/。
import { open, check, skip, summary, SUPPORTS, waitIdle, unexpectedPageErrors, cell, BROWSER } from './pw.mjs';

const name = (page, index) => page.evaluate((i) => window.__rows()[i]?.name, index);
const noErrors = (label, pageErrors) => {
  const unexpected = unexpectedPageErrors(pageErrors);
  check(`${label}: ページのエラーが無い`, unexpected.length === 0, unexpected);
};

// ───────────────────────── V1-05 右クリックのメニュー ─────────────────────────
for (const [label, scenario, shrink] of [
  ['削除', 'basic', () => window.__setRows(window.__rows().slice(0, 5))],
  ['空にする', 'basic', () => window.__setRows([])],
  ['絞り込み', 'basic', () => window.__grid.applyState({ filters: { globalText: '000002' } })],
  ['グループを閉じる', 'grouping', () => window.__grid.collapseAllGroups()],
]) {
  const { page, pageErrors, close } = await open(scenario, { query: 'n=30' });
  await page.evaluate(() => window.__setProps({ enableContextMenu: 'standard', getContextMenuItems: undefined }));
  await waitIdle(page, 200);
  await cell(page, 8, 'name').click({ button: 'right' });
  await page.locator('[role=menuitem]').first().waitFor();
  await page.evaluate(shrink);
  await waitIdle(page, 500);
  check(`メニュー(${label}): 表が残る`, (await page.locator('.ssg-root').count()) === 1);
  check(`メニュー(${label}): メニューを閉じる`, (await page.locator('[role=menuitem]').count()) === 0);
  // 反応が止まっていないこと(Solid 版は例外の後、表が描き直されなくなっていた)。
  await page.evaluate(() => {
    window.__grid.applyState({ filters: { globalText: '' } });
    window.__setRows([{ ...window.__rows()[0], id: 9001, name: '足した行', category: '足した' }]);
  });
  await waitIdle(page, 300);
  if (scenario === 'grouping') {
    await page.evaluate(() => window.__grid.expandAllGroups());
    await waitIdle(page, 300);
  }
  check(`メニュー(${label}): その後も描き直す`, (await page.locator('.ssg-body-cell', { hasText: '足した行' }).count()) > 0);
  noErrors(`メニュー(${label})`, pageErrors);
  await close();
}

// ───────────────────────── V3-02 メモの画面 ─────────────────────────
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=30' });
  await page.evaluate(() => {
    window.__notes = [];
    const set = (next) => {
      window.__notes = next;
      window.__setProps({ cellNotes: next, onCellNotesChange: set });
    };
    set([]);
  });
  await waitIdle(page, 200);
  await cell(page, 8, 'name').click();
  await page.keyboard.press('Shift+F2');
  await page.locator('textarea').waitFor();
  await page.keyboard.type('memo text');
  const rowKey = await page.evaluate(() => window.__rows()[8].id);
  await page.evaluate(() => window.__setRows(window.__rows().slice(0, 5)));
  await waitIdle(page, 400);
  const notes = await page.evaluate(() => window.__notes);
  check('メモ: 書いた分を保存する', notes.length === 1 && notes[0].rowKey === rowKey && notes[0].text === 'memo text', notes);
  check('メモ: 画面を閉じる', (await page.locator('textarea').count()) === 0);
  noErrors('メモ', pageErrors);
  await close();
}

// ───────────────────────── V1-08 ホイールを回しながら打つ ─────────────────────────
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=200' });
  await waitIdle(page, 200);
  const seen = [];
  for (let round = 0; round < 6; round += 1) {
    const box = await cell(page, 2, 'qty').boundingBox();
    await page.mouse.dblclick(box.x + 40, box.y + 10);
    await waitIdle(page, 80);
    await page.keyboard.press('Control+a');
    let stop = false;
    const turn = () => page.mouse.wheel(0, round % 2 === 0 ? 1 : -1);
    // WebKitGTK の WebDriver は操作を 2 つ重ねて送れない(A previous interaction is still underway)ので、交互に送る。
    const overlaps = BROWSER !== 'webkitgtk';
    const wheel = (async () => {
      while (overlaps && !stop) {
        await turn();
      }
    })();
    for (const digit of '1234567890') {
      if (!overlaps) {
        await turn();
      }
      await page.keyboard.press(digit);
    }
    stop = true;
    await wheel;
    await waitIdle(page, 60);
    seen.push(await page.evaluate(() => document.querySelector('.ssg-cell-editor-input')?.value ?? null));
    await page.keyboard.press('Escape');
    await waitIdle(page, 60);
  }
  check('ホイール: 回しながら打った数字が落ちない', seen.every((value) => value === '1234567890'), seen);
  // ホイールだけなら値は変わらない(2.7.1 の C2-02 のまま)。
  const box = await cell(page, 2, 'qty').boundingBox();
  await page.mouse.dblclick(box.x + 40, box.y + 10);
  await waitIdle(page, 80);
  const value = () => page.evaluate(() => document.querySelector('.ssg-cell-editor-input')?.value ?? null);
  const before = await value();
  for (let i = 0; i < 5; i += 1) {
    await page.mouse.wheel(0, 1);
    await waitIdle(page, 20);
  }
  check('ホイール: 回すだけでは値が変わらない', before !== null && (await value()) === before, { before, after: await value() });
  noErrors('ホイール', pageErrors);
  await close();
}

// ───────────────────────── V1-03 重い同期の処理をはさむ書き込み ─────────────────────────
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=5' });
  await waitIdle(page, 200);
  await page.evaluate(() => {
    const [first, second] = window.__rows();
    window.__grid.setCellValues([{ rowKey: first.id, columnKey: 'name', value: 'X1' }]);
    const start = performance.now();
    while (performance.now() - start < 1300);
    window.__grid.setCellValues([{ rowKey: second.id, columnKey: 'name', value: 'X2' }]);
  });
  await waitIdle(page, 300);
  const names = [await name(page, 0), await name(page, 1)];
  check('書き込み: 1 秒を超えて止まった後も、先の書き込みが残る', names.join() === 'X1,X2', names);
  noErrors('書き込み', pageErrors);
  await close();
}

// ───────────────────────── V3-03 打っている途中で行が消える ─────────────────────────
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=30' });
  await waitIdle(page, 200);
  await cell(page, 1, 'name').click();
  await page.keyboard.type('ab');
  await page.evaluate(() => window.__setRows(window.__rows().filter((_, index) => index !== 1)));
  await waitIdle(page, 150);
  await page.keyboard.type('cd');
  await page.keyboard.press('Enter');
  await waitIdle(page, 200);
  const after = await page.evaluate(() => window.__rows().slice(0, 4).map((row) => `${row.id}:${row.name}`));
  check('打つ途中で行が消えた: 続きの文字を別の行へ入れない', after.join() === '1:item-000001,3:item-000003,4:item-000004,5:item-000005', after);
  check('打つ途中で行が消えた: 案内を出す', (await page.locator('.ssg-grid-notice').count()) === 1);
  await cell(page, 1, 'name').click();
  await page.keyboard.type('ef');
  await page.keyboard.press('Enter');
  await waitIdle(page, 200);
  check('打つ途中で行が消えた: 選び直せば打てる', (await name(page, 1)) === 'ef', await name(page, 1));
  noErrors('打つ途中で行が消えた', pageErrors);
  await close();
}

// ───────────────────────── A3-04 取り直しの途中から打つ ─────────────────────────
for (const refetch of ['skeleton', 'keep']) {
  const { page, pageErrors, close } = await open('ssrm');
  await page.evaluate((value) => window.__setProps({ serverSideRefetch: value }), refetch);
  await waitIdle(page, 400);
  await cell(page, 4, 'name').click();
  // WebDriver は 1 回の往復が遅いので、打ち始める前に取り直しが終わらないように応答を遅くする。
  await page.evaluate((latency) => {
    const { server } = window.__ssrm;
    server.unshift({ ...server[0], id: 99001, name: '新しい行' });
    window.__ssrm.latency = latency;
    window.__grid.refreshServerSide();
  }, SUPPORTS.cdp === false ? 900 : 400);
  await waitIdle(page, 150);
  await page.keyboard.type('123456', { delay: 90 });
  await page.keyboard.press('Enter');
  await waitIdle(page, 900);
  const sent = () => page.evaluate(() => window.__ssrm.updates.flat().map((update) => update.changes.map((change) => change.newValue)));
  check(`取り直し(${refetch}): 途中から打った文字の後ろだけを書かない`, (await sent()).length === 0, await sent());
  await page.evaluate(() => {
    window.__ssrm.latency = 30;
  });
  await cell(page, 3, 'name').click();
  await page.keyboard.type('ok');
  await page.keyboard.press('Enter');
  await waitIdle(page, 300);
  check(`取り直し(${refetch}): 選び直せば打てる`, (await sent()).join() === 'ok', await sent());
  noErrors(`取り直し(${refetch})`, pageErrors);
  await close();
}

// ───────────────────────── V1-06 serverSide のメニュー ─────────────────────────
for (const shift of [true, false]) {
  const label = shift ? '行がずれた' : '同じ行のまま';
  const { page, pageErrors, close } = await open('ssrm');
  await page.evaluate(() => window.__setProps({ enableContextMenu: 'standard', getContextMenuItems: undefined }));
  await waitIdle(page, 400);
  await cell(page, 4, 'name').click({ button: 'right' });
  await page.locator('[role=menuitem]').first().waitFor();
  const target = await page.evaluate((add) => {
    const { server } = window.__ssrm;
    const { id } = server[4];
    if (add) {
      server.unshift({ ...server[0], id: 99001, name: '新しい行' });
    }
    window.__grid.refreshServerSide();
    return id;
  }, shift);
  await waitIdle(page, 500);
  const item = page.locator('[role=menuitem]', { hasText: '内容を消す' });
  await item.click();
  await waitIdle(page, 300);
  const ids = await page.evaluate(() => window.__ssrm.updates.flat().map((update) => update.row.id));
  check(`メニュー(serverSide・${label}): 右クリックした行に効く`, ids.join() === String(target), { target, ids });
  noErrors(`メニュー(serverSide・${label})`, pageErrors);
  await close();
}

// ───────────────────────── V3-04 フィルハンドルを引く途中で行が動く ─────────────────────────
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=30' });
  await page.evaluate(() => window.__setProps({ fillHandle: true }));
  await waitIdle(page, 200);
  const dragFill = async (during) => {
    await cell(page, 2, 'name').click();
    await waitIdle(page, 200);
    const handle = await page.locator('.ssg-fill-handle').first().boundingBox();
    const to = await cell(page, 4, 'name').boundingBox();
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + 20, to.y + 5, { steps: 5 });
    await page.mouse.move(to.x + 20, to.y + 12, { steps: 3 });
    await page.evaluate(during);
    await waitIdle(page, 200);
    await page.mouse.up();
    await waitIdle(page, 200);
    return page.evaluate(() => window.__rows().map((row) => row.name));
  };
  const added = await dragFill(() => {
    const rows = window.__rows();
    window.__setRows([{ ...rows[0], id: 9001, name: 'A' }, { ...rows[0], id: 9002, name: 'B' }, ...rows]);
  });
  check('フィル: 引く途中で行が増えたらやめる', added.slice(0, 6).join() === 'A,B,item-000001,item-000002,item-000003,item-000004', added.slice(0, 6));
  // 値だけの更新では続ける(連番にならない名前の行から引く)。
  await page.evaluate(() => window.__setRows(window.__rows().map((row, index) => (index === 2 ? { ...row, name: '見本' } : row))));
  await waitIdle(page, 200);
  const filled = await dragFill(() => window.__setRows(window.__rows().map((row) => ({ ...row, qty: row.qty + 1 }))));
  check('フィル: 値だけの更新なら続けて埋める', filled.slice(2, 6).join() === '見本,見本,見本,item-000004', filled.slice(0, 7));
  noErrors('フィル', pageErrors);
  await close();
}

// ───────────────────────── V3-08 日本語の変換の途中で行が動く ─────────────────────────
if (!SUPPORTS.cdp) {
  skip('変換: 途中で行が動く', 'CDP の Input.imeSetComposition で変換を流すため Chromium だけ');
} else {
  const { page, pageErrors, close } = await open('basic', { query: 'n=30' });
  await page.evaluate(() => window.__setProps({ imeDirectInput: true }));
  await waitIdle(page, 200);
  await cell(page, 3, 'name').click();
  await waitIdle(page, 100);
  const cdp = await page.context().newCDPSession(page);
  const compose = async (during) => {
    await cdp.send('Input.imeSetComposition', { text: 'か', selectionStart: 1, selectionEnd: 1 });
    await waitIdle(page, 100);
    await page.evaluate(during);
    await waitIdle(page, 150);
    await cdp.send('Input.insertText', { text: '漢' });
    await waitIdle(page, 200);
    await page.keyboard.press('Enter');
    await waitIdle(page, 200);
    return page.evaluate(() => window.__rows().filter((row) => row.name === '漢').map((row) => row.id));
  };
  const moved = await compose(() => window.__setRows([{ ...window.__rows()[0], id: 9001, name: '追加' }, ...window.__rows()]));
  check('変換: 途中で行がずれても、始めた行へ入る', moved.join() === '4', moved);
  await cell(page, 6, 'name').click();
  await waitIdle(page, 100);
  const gone = await compose(() => window.__setRows(window.__rows().filter((_, index) => index !== 6)));
  check('変換: 途中で行が消えたら、別の行へ入れない', gone.join() === '4', gone);
  noErrors('変換', pageErrors);
  await close();
}

// ───────────────────────── V4-03 / A3-01 / A3-02 / A3-03 まだ rows に入っていない編集 ─────────────────────────
{
  const names = (page, count) => page.evaluate((n) => window.__rows().slice(0, n).map((row) => row.name), count);
  const { page, pageErrors, close } = await open('basic', { query: 'n=30&tc=1' });
  await page.evaluate(() => window.__setProps({ onRowsChange: (next) => setTimeout(() => window.__setRows(next), 40) }));
  await waitIdle(page, 200);
  await cell(page, 1, 'name').click();
  for (const text of ['A1', 'A2', 'A3']) {
    await page.keyboard.type(text);
    await page.keyboard.press('Enter');
  }
  await waitIdle(page, 500);
  const typed = await names(page, 4);
  check('遅れて入れる: 続けて打った 3 つが残る', typed.slice(1).join() === 'A1,A2,A3', typed);
  check('遅れて入れる: 3 つとも未保存', (await page.evaluate(() => window.__grid.getChanges().rows.length)) === 3);
  await page.keyboard.press('Control+z');
  await waitIdle(page, 200);
  await page.keyboard.press('Control+z');
  await waitIdle(page, 200);
  const undone = await names(page, 4);
  check('遅れて入れる: 1 つずつ元に戻る', undone.slice(1).join() === 'A1,item-000003,item-000004', undone);
  await page.evaluate(() => {
    window.__grid.setCellValues([{ rowKey: 5, columnKey: 'name', value: 'B' }]);
    window.__grid.applyRows((prev) => prev.map((row) => (row.id === 5 ? { ...row, name: 'item-000005', qty: 777 } : row)), { asSaved: true });
  });
  await waitIdle(page, 400);
  const absorbed = await page.evaluate(() => [window.__rows()[4].name, window.__rows()[4].qty, window.__grid.getChanges().rows.length].join());
  check('遅れて入れる: 応答を先に取り込んでも編集が残る', absorbed === 'B,777,2', absorbed);
  noErrors('遅れて入れる', pageErrors);
  await close();
}
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=30&tc=1' });
  await page.evaluate(() => {
    // 写しはページの側の関数で作る(WebDriver の Firefox は台本をページと別の領域で動かし、写しの prototype が別になる)。
    const copyRow = window.eval('(row) => ({ ...row })');
    window.__setProps({
      onRowsChange: (next) => {
        const prev = window.__rows();
        window.__setRows(next.map((row, index) => (row === prev[index] ? row : copyRow(row))));
      },
    });
  });
  await waitIdle(page, 200);
  await cell(page, 1, 'name').click();
  await page.keyboard.type('A1');
  await page.keyboard.press('Enter');
  await waitIdle(page, 200);
  check('行を写して入れる親: 未保存に数える', (await page.evaluate(() => window.__grid.getChanges().rows.length)) === 1);
  await page.keyboard.press('Control+z');
  await waitIdle(page, 200);
  const back = await page.evaluate(() => window.__rows()[1].name);
  check('行を写して入れる親: 元に戻せる', back === 'item-000002', back);
  noErrors('行を写して入れる親', pageErrors);
  await close();
}
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=5&tc=rows&nr=1' });
  await page.locator('[data-ssg-new-row] [data-ssg-col-key="name"], [data-ssg-new-row][data-ssg-col-key="name"]').first().click();
  await page.keyboard.type('NEW');
  await page.keyboard.press('Tab');
  await waitIdle(page, 200);
  await page.evaluate(() => {
    window.__grid.deleteRows([2]);
    window.__grid.commitNewRow();
  });
  await waitIdle(page, 300);
  const result = await page.evaluate(() => {
    const changes = window.__grid.getChanges();
    return [window.__rows().map((row) => row.name).join('/'), changes.addedCount, changes.removedCount].join();
  });
  check('入力行: 行を消した直後に確定しても、消した行が戻らず、足した行を数える', result === 'item-000001/item-000003/item-000004/item-000005/NEW,1,1', result);
  noErrors('入力行', pageErrors);
  await close();
}

// ---- A2-1 / V1-07 / V2-05: 選択と列の名前 ----
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=30' });
  await page.evaluate(() => window.__setProps({ enableRangeSelection: false }));
  await waitIdle(page, 200);
  await cell(page, 0, 'name').click();
  await page.keyboard.press('Control+A');
  await waitIdle(page, 100);
  await cell(page, 3, 'name').click();
  await waitIdle(page, 100);
  await page.keyboard.press('Delete');
  await waitIdle(page, 200);
  const empty = await page.evaluate(() => window.__rows().flatMap((row, index) => (row.name ? [] : [index])).join());
  check('範囲の選択の無い表: Ctrl+A の後に押したセルだけを消す', empty === '3', empty);
  noErrors('範囲の選択の無い表', pageErrors);
  await close();
}
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=30&tc=1' });
  await page.evaluate(() => window.__setProps({ enableContextMenu: 'standard' }));
  await waitIdle(page, 200);
  await page.evaluate(() =>
    window.__grid.setCellValues(
      [0, 1, 6].map((index) => ({ rowKey: window.__grid.getRowKey(index), columnKey: 'name', value: `x${index}` })),
    ),
  );
  await waitIdle(page, 200);
  await cell(page, 0, 'name').click();
  await cell(page, 1, 'name').click({ modifiers: ['Shift'] });
  await cell(page, 6, 'name').click({ button: 'right' });
  const item = page.locator('[role=menuitem]', { hasText: '変更を取り消す' });
  await item.first().waitFor();
  const labels = (await item.allTextContents()).join('/');
  check('範囲の外の右クリック: 取り消しの項目は右クリックしたセルの分', !labels.includes('選択範囲'), labels);
  await item.first().click();
  await waitIdle(page, 200);
  const names = await page.evaluate(() => [0, 1, 6].map((index) => window.__rows()[index].name).join());
  check('範囲の外の右クリック: 前の範囲の変更は残る', names === 'x0,x1,item-000007', names);
  noErrors('範囲の外の右クリック', pageErrors);
  await close();
}
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=10' });
  await page.evaluate(() =>
    window.__setColumns(
      ['name', 'constructor', 'toString', 'valueOf', '__proto__', 'price'].map((key) => ({
        key,
        title: key,
        width: 100,
        getValue: (row) => (key === 'name' || key === 'price' ? row[key] : 'v'),
      })),
    ),
  );
  await waitIdle(page, 300);
  const xs = await page.evaluate(() =>
    [...document.querySelectorAll('.ssg-body-cell[data-ssg-col-key]')]
      .slice(0, 6)
      .map((el) => Math.round(el.getBoundingClientRect().width))
      .join(),
  );
  check('constructor などの名前の列: 幅が書いたとおり', xs === '100,100,100,100,100,100', xs);
  noErrors('constructor などの名前の列', pageErrors);
  await close();
}
{
  // A1-02 / A1-03: 文字にできない値と null の行。
  const { page, pageErrors, close } = await open('basic', { query: 'n=20' });
  await page.evaluate(() => {
    const rows = window.__rows().slice();
    rows[2] = { ...rows[2], note: Object.create(null) };
    rows[4] = null;
    window.__setProps({ rowKeyGetter: (row, index) => row?.id ?? `n${index}` });
    window.__setRows(rows);
  });
  await waitIdle(page, 200);
  await cell(page, 1, 'name').click();
  await cell(page, 6, 'price').click({ modifiers: ['Shift'] });
  await waitIdle(page, 200);
  check('文字にできない値と null の行: 範囲を選べる', (await page.evaluate(() => window.__grid.getSelection()?.range?.end.row)) === 6);
  noErrors('文字にできない値と null の行', pageErrors);
  await close();
}
{
  // V4-02: 表を含む一部だけの全画面。
  const { page, pageErrors, close } = await open('basic', { query: 'n=30' });
  await page.evaluate(() => {
    const wrapper = document.querySelector('.ssg-root').parentElement;
    document.addEventListener('click', () => wrapper.requestFullscreen?.().catch(() => {}), { once: true, capture: true });
  });
  await cell(page, 2, 'name').click();
  await waitIdle(page, 600);
  if (!(await page.evaluate(() => document.fullscreenElement !== null))) {
    skip('一部だけの全画面: メニューが全画面の要素の中', 'このブラウザでは全画面にできない');
  } else {
    await cell(page, 3, 'name').click({ button: 'right' });
    await waitIdle(page, 300);
    const inside = await page.evaluate(() => {
      const menu = document.querySelector('[role=menu]');
      if (menu === null || !document.fullscreenElement.contains(menu)) return false;
      const rect = menu.getBoundingClientRect();
      return menu.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + 12));
    });
    check('一部だけの全画面: メニューが全画面の要素の中で見える', inside);
  }
  noErrors('一部だけの全画面', pageErrors);
  await close();
}
{
  // V4-04: 右から左に書くページ。
  const { page, pageErrors, close } = await open('basic', { query: 'n=30' });
  await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
  await waitIdle(page, 300);
  const from = await cell(page, 1, 'name').boundingBox();
  const to = await cell(page, 3, 'price').boundingBox();
  check('dir="rtl": 列は左から右', from.x < to.x, `${from.x} / ${to.x}`);
  await page.mouse.move(from.x + 10, from.y + 8);
  await page.mouse.down();
  await page.mouse.move(to.x + 10, to.y + 8, { steps: 6 });
  await page.mouse.up();
  await waitIdle(page, 200);
  const range = await page.evaluate(() => {
    const { start, end } = window.__grid.getSelection().range;
    return [start.row, start.col, end.row, end.col].join();
  });
  const expected = await page.evaluate(() =>
    [1, window.__grid.getColIndex('name'), 3, window.__grid.getColIndex('price')].join(),
  );
  check('dir="rtl": 引いた範囲を選ぶ', range === expected, `${range} / ${expected}`);
  noErrors('dir="rtl"', pageErrors);
  await close();
}

summary();