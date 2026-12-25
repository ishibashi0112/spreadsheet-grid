// 追加(2.8.1): 2.8.0 の総点検(docs/audits/2026-12-25-sweep/)の急ぎの所見の、実ブラウザでの確かめ。
//   - V1-05 標準の右クリックのメニューを開いている間に行が減っても落ちず、メニューを閉じる(その後も表が動く)。
//   - V3-02 メモを書いている間に行が減っても落ちず、書いた分を保存して閉じる。
//   - V1-08 number のエディタの上でホイールを回しながら打っても、数字が落ちず、値も増減しない。
//   - V1-03 ハンドルの書き込み 2 回の間に 1 秒を超える同期の処理があっても、1 回目が消えない。
//   Solid 版は SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/。
import { open, check, summary, waitIdle, unexpectedPageErrors, cell } from './pw.mjs';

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
    const wheel = (async () => {
      while (!stop) {
        await page.mouse.wheel(0, round % 2 === 0 ? 1 : -1);
      }
    })();
    for (const digit of '1234567890') {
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

summary();