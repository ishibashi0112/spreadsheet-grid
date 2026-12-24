// 追加(2.7.1): 2.1〜2.7 の総点検(docs/audits/2026-12-23-sweep/)で直した所見の、実ブラウザでの確かめ。
//   - C2-02 数値のエディタを開いてホイールを回しても、値が変わらない(表はスクロールする)。
//   - C2-04 右クリックのメニューを開いている間に行が増えても、押した項目は右クリックした行に効く。行が消えたら閉じる。
//   - C1-01 直した行を消し、保存済みの値へ戻してから元に戻しても、直したセルの未保存の印が残る。
//   - R3-04 serverSide の表で find_rows が全部の行を調べても、表のスクロール位置が動かない。
//   Solid 版は SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/。
import { open, check, summary, waitIdle, unexpectedPageErrors, cell, cellText, scrollContainer } from './pw.mjs';

const rowOf = (page, id) => page.evaluate((wanted) => window.__rows().find((row) => row.id === wanted) ?? null, id);
const idAt = (page, index) => page.evaluate((at) => window.__rows()[at].id, index);
const scrollTop = async (page) => (await scrollContainer(page)).evaluate((element) => element.scrollTop);

// ───────────────────────── C2-02 ホイール ─────────────────────────
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=200' });
  const id = await idAt(page, 6);
  const before = (await rowOf(page, id)).qty;
  await cell(page, 6, 'qty').dblclick();
  const input = page.locator('input[type="number"]');
  await input.waitFor();
  const opened = await input.inputValue();
  const box = await input.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  // WebKitGTK の WebDriver は 2 回目からの量を前の量との差で送るので、増えていく量にする。
  for (const delta of [40, 100]) {
    await page.mouse.wheel(0, delta);
    await waitIdle(page, 80);
  }
  check('ホイールを回しても数値のエディタの値が変わらない', (await input.inputValue()) === opened, { opened, now: await input.inputValue() });
  check('エディタの上のホイールで表はスクロールする', (await scrollTop(page)) > 0, await scrollTop(page));
  await page.keyboard.press('Control+A');
  await page.keyboard.type('43');
  await page.keyboard.press('Enter');
  await waitIdle(page, 200);
  check('ホイールの後も打って確定できる', before !== 43 && (await rowOf(page, id)).qty === 43, (await rowOf(page, id)).qty);
  const unexpected = unexpectedPageErrors(pageErrors);
  check('ホイール: ページのエラーが無い', unexpected.length === 0, unexpected);
  await close();
}

// ───────────────────────── C2-04 右クリックのメニュー ─────────────────────────
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=30' });
  await page.evaluate(() => window.__setProps({ enableContextMenu: 'standard', getContextMenuItems: undefined, enableRowSelection: false }));
  await waitIdle(page, 200);
  const items = page.locator('[role="menuitem"]');
  const addOnTop = (id) =>
    page.evaluate((newId) => {
      const rows = window.__rows();
      window.__setRows([{ ...rows[0], id: newId, name: `追加 ${newId}` }, ...rows]);
    }, id);
  const target = await idAt(page, 5);
  const name = await cellText(page, 5, 'name');
  await cell(page, 5, 'name').click({ button: 'right' });
  await items.first().waitFor();
  await addOnTop(9001);
  await waitIdle(page, 200);
  await items.filter({ hasText: '内容を消す' }).click();
  await waitIdle(page, 200);
  const cleared = await rowOf(page, target);
  const cleaned = await page.evaluate(() => window.__rows().filter((row) => !row.name).length);
  check('メニューを開いている間に行が増えても、右クリックした行の内容を消す', !cleared.name && cleaned === 1, { name, cleared: cleared.name, cleaned });

  const doomed = await idAt(page, 8);
  const count = await page.evaluate(() => window.__rows().length);
  await cell(page, 8, 'name').click({ button: 'right' });
  await items.first().waitFor();
  await addOnTop(9002);
  await waitIdle(page, 200);
  await items.filter({ hasText: '行を削除' }).click();
  await waitIdle(page, 200);
  check(
    'メニューを開いている間に行が増えても、右クリックした行を消す',
    (await rowOf(page, doomed)) === null && (await page.evaluate(() => window.__rows().length)) === count,
  );

  const gone = await idAt(page, 4);
  await cell(page, 4, 'name').click({ button: 'right' });
  await items.first().waitFor();
  await page.evaluate((id) => window.__setRows(window.__rows().filter((row) => row.id !== id)), gone);
  await waitIdle(page, 300);
  check('右クリックした行が消えたら、メニューが閉じる', (await items.count()) === 0);
  const unexpected = unexpectedPageErrors(pageErrors);
  check('メニュー: ページのエラーが無い', unexpected.length === 0, unexpected);
  await close();
}

// ───────────────────────── C1-01 未保存の印 ─────────────────────────
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=30&tc=rows' });
  const id = await idAt(page, 3);
  await cell(page, 3, 'name').dblclick();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('直した名前');
  await page.keyboard.press('Enter');
  await waitIdle(page, 200);
  await page.evaluate((key) => window.__grid.deleteRows([key]), id);
  await waitIdle(page, 200);
  await page.evaluate(() => window.__grid.revertChanges());
  await waitIdle(page, 200);
  const reverted = await rowOf(page, id);
  await cell(page, 0, 'name').click();
  await page.keyboard.press('Control+Z');
  await waitIdle(page, 200);
  await page.keyboard.press('Control+Z');
  await waitIdle(page, 200);
  const changes = await page.evaluate(() => window.__grid.getChanges().rows.map((change) => [change.rowKey, change.columnKeys]));
  check(
    '直した行を消して戻した後に元に戻すと、直した値と未保存の印が戻る',
    reverted !== null &&
      reverted.name !== '直した名前' &&
      (await rowOf(page, id))?.name === '直した名前' &&
      JSON.stringify(changes) === JSON.stringify([[id, ['name']]]) &&
      (await page.locator('.ssg-body-cell--unsaved').count()) === 1,
    changes,
  );
  const unexpected = unexpectedPageErrors(pageErrors);
  check('未保存の印: ページのエラーが無い', unexpected.length === 0, unexpected);
  await close();
}

// ───────────────────────── R3-04 serverSide の find_rows ─────────────────────────
{
  const { page, pageErrors, close } = await open('ssrm');
  await cell(page, 0, 'name').waitFor();
  await waitIdle(page, 300);
  const result = await page.evaluate(async () => {
    const box = document.querySelector('.ssg-scroll-container');
    const seen = new Set();
    const note = () => seen.add(box.scrollTop);
    box.addEventListener('scroll', note);
    const tools = window.__agent.createGridAgentTools({
      grid: () => window.__grid,
      columns: window.__columns(),
      name: 'audit',
      description: 'サーバーの表',
      readRows: true,
    });
    const run = (name, input) => tools.tools.find((tool) => tool.name === name).execute(input);
    const found = await run('audit_find_rows', { where: [], groupBy: null, totals: ['qty'], columns: null });
    box.removeEventListener('scroll', note);
    return { found, server: window.__ssrm.server.reduce((sum, row) => sum + (row.qty ?? 0), 0), scrolls: [...seen], top: box.scrollTop, shown: window.__grid.getRowCounts().shown };
  });
  check(
    'serverSide の find_rows が 10,000 行すべてを読み、合計がサーバーの値と同じ',
    result.found.matched === 10_000 && result.found.totals?.qty?.sum === result.server,
    { matched: result.found.matched, sum: result.found.totals?.qty?.sum, server: result.server, error: result.found.error },
  );
  check('serverSide の find_rows で表が動かない', result.scrolls.every((top) => top === 0) && result.top === 0, result.scrolls);
  const unexpected = unexpectedPageErrors(pageErrors);
  check('find_rows: ページのエラーが無い', unexpected.length === 0, unexpected);
  await close();
}
summary();