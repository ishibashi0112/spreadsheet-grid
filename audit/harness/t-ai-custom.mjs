// 追加(2.6.0 / カスタムした表を AI に見せる): 列の ai(hint / read / filter)・道具の actions・/testing の findAiGaps を実ブラウザの
//   表で確かめる(`?s=basic&n=300&aic=1`。列は shared.ts の withAiColumns、セルの中身は main.tsx / solid/main.tsx の harnessAiCells)。
//   - findAiGaps: 列の ai と actions を外した道具では 5 種類の抜けがすべて出る・付けると 1 件も無い。
//   - 読む: 画面のバッジの言葉・オブジェクトの担当の名前・エクスポートに出ない列。行ごとに今できる操作。
//   - 自前の絞り込み: set_view の customFilters → 表の行・チップの文字・値の形の誤り・null で外す。
//   - 操作: 確認の中身・「はい」で表のバッジとボタンが替わる・できない行の理由・「いいえ」・確認の口が無い表・聞いている間に
//     本物のボタンを押された行・描かれていない遠くの行。
//   - オブジェクトの列への set_cells は書かずに理由を返す(人の貼り付けも 2.7.0 からは書かず、開発時に 1 回知らせる)。
//   - 本物の WebMCP(Chromium)にアプリの操作も登録される。
//   Solid 版は SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/。スクリーンショットは .out/ai-custom-<版>-<ブラウザ>.png。
import { open, check, skip, summary, waitIdle, unexpectedPageErrors, events, clearEvents, cell, BROWSER, FRAMEWORK, OUT, SUPPORTS } from './pw.mjs';

// 道具を作る(ページの中)。ai: false は列の ai を、actions: false はアプリの操作を外す(2.5 と同じ書き方の表)。
//   confirm は 'manual' のとき window.__answer(true / false) まで待つ。
const setupTools = (page, options = {}) =>
  page.evaluate(({ ai = true, actions = true, confirm = 'yes' }) => {
    window.__asked = [];
    const ask = (request) => {
      const { signal, ...rest } = request;
      window.__asked.push(JSON.parse(JSON.stringify(rest)));
      return confirm === 'manual' ? new Promise((resolve) => (window.__answer = resolve)) : confirm === 'yes';
    };
    window.__tools = window.__agent.createGridAgentTools({
      grid: () => window.__grid,
      columns: ai ? window.__columns() : window.__columns().map((column) => ({ ...column, ai: undefined })),
      name: 'audit',
      readRows: true,
      editCells: true,
      ...(confirm === 'none' ? {} : { confirm: ask }),
      ...(actions
        ? {
            actions: [
              {
                name: 'approve',
                title: '承認する',
                description: 'Approve requests that wait for approval.',
                available: (row) => row.status === 'open' || `承認待ちではありません(${row.status})`,
                run: ({ rowKeys }) => window.__approve(rowKeys),
              },
              {
                name: 'count',
                title: '承認待ちを数える',
                description: 'Count the requests that wait for approval in the whole table.',
                target: 'table',
                readOnly: true,
                run: () => ({ waiting: window.__rows().filter((row) => row.status === 'open').length }),
              },
            ],
          }
        : {}),
    });
    return window.__tools.definitions.map((tool) => tool.name);
  }, options);
const run = (page, name, input = {}) =>
  page.evaluate(({ name, input }) => window.__tools.execute(`audit_${name}`, input), { name, input });
const gaps = (page) => page.evaluate(() => window.__agent.findAiGaps(document.querySelector('.ssg-root'), window.__tools));
const until = async (read, ok, timeout = 2500) => {
  const start = Date.now();
  let value = await read();
  while (!ok(value) && Date.now() - start < timeout) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    value = await read();
  }
  return value;
};
const text = (page, rowKey, column) =>
  page.evaluate(
    ({ rowKey, column }) =>
      document.querySelector(`.ssg-body-row[data-row-key="${rowKey}"] [data-ssg-col-key="${column}"]`)?.textContent.trim() ?? null,
    { rowKey, column },
  );
const keys = (page) =>
  page.evaluate(() => [...new Set([...document.querySelectorAll('.ssg-body-row[data-row-key]')].map((row) => Number(row.dataset.rowKey)))]);

const { page, pageErrors, close } = await open('basic', { query: 'n=300&aic=1' });
await waitIdle(page, 300);

// ───────────────────────── 見え方の検査 ─────────────────────────
await setupTools(page, { ai: false, actions: false });
const before = await gaps(page);
const kinds = before.map((gap) => `${gap.column}:${gap.kind}`).sort();
check(
  'findAiGaps: 列の ai も actions も無い道具では、バッジ・担当・備考・ボタン・自前の絞り込みの 5 つが出る',
  JSON.stringify(kinds) === JSON.stringify(['approve:action', 'note:notReadable', 'owner:text', 'price:filter', 'status:text']),
  before,
);
const plain = await run(page, 'read_rows', { start: 0, count: 2, columns: ['owner', 'status', 'note'] });
check(
  'ai の無い列: オブジェクトは [object Object] でなく空 + unreadable、エクスポートに出ない列は notReadable',
  plain.ok === true && !JSON.stringify(plain).includes('[object') && plain.unreadable?.columns.includes('owner') && plain.notReadable?.columns.includes('note'),
  plain,
);

const names = await setupTools(page);
check('アプリの操作が道具になる(audit_approve / audit_count)', names.includes('audit_approve') && names.includes('audit_count'), names);
const after = await gaps(page);
check('findAiGaps: 列の ai と actions を付けると 1 件も無い', after.length === 0, after);

// ───────────────────────── 読む ─────────────────────────
const read = await run(page, 'read_rows', { start: 0, count: 3, columns: null });
const at = (row, column) => row.cells[read.columns.indexOf(column)];
check(
  'read_rows: 状態と担当は画面と同じ文字、備考も読める、[object Object] が無い',
  read.ok === true &&
    at(read.rows[0], 'status') === (await text(page, 1, 'status')) &&
    at(read.rows[0], 'owner') === (await text(page, 1, 'owner')) &&
    at(read.rows[1], 'note') === 'note 1' &&
    !JSON.stringify(read).includes('[object'),
  read,
);
check(
  'read_rows: 行ごとに今できる操作(承認待ちの行だけ approve)',
  JSON.stringify(read.rows.map((row) => row.actions)) === '[["approve"],[],[]]',
  read.rows.map((row) => row.actions),
);
// 追加(2.6.0): 列の文字で探して数える道具。画面と同じ文字(ai.read)で当たり、行ごとの操作も返り、見え方は変わらない。
const everyRow = { rows: [] };
for (let more = true; more; ) {
  const part = await run(page, 'read_rows', { start: everyRow.rows.length, count: 100, columns: ['status'] });
  everyRow.rows.push(...part.rows);
  everyRow.rowCounts = part.rowCounts;
  more = part.more && part.rows.length > 0;
}
const statusText = everyRow.rows[0]?.cells[0];
const found = await run(page, 'find_rows', {
  where: [{ column: 'status', op: 'equals', values: [statusText] }],
  totals: null,
  groupBy: 'status',
  start: 0,
  count: 5,
  columns: ['status'],
});
const statusCount = everyRow.rows.filter((row) => row.cells[0] === statusText).length;
check(
  'find_rows: 画面の状態の文字で探した行が、自分で数えた行と同じで、件数は変わらない',
  everyRow.rows.length === 300 && found.ok === true && found.matched === statusCount && found.groups?.[0]?.rows === statusCount &&
    found.rows.every((row) => row.cells[0] === statusText) && found.rowCounts.shown === everyRow.rowCounts.shown,
  { statusText, statusCount, found },
);
const counted = await run(page, 'count');
check('何も変えない操作は聞かずに結果を返す', counted.ok === true && counted.result?.waiting === 100 && (await page.evaluate(() => window.__asked.length)) === 0, counted);

// ───────────────────────── 自前の絞り込み ─────────────────────────
const VIEW = { mode: 'refine', filters: [], sort: null, search: null, hide: [], show: [] };
const filtered = await run(page, 'set_view', { ...VIEW, customFilters: [{ column: 'price', value: { min: 900, max: 1000 } }] });
await waitIdle(page, 300);
const prices = await page.evaluate(() => {
  const byKey = new Map(window.__rows().map((row) => [String(row.id), row.price]));
  return [...document.querySelectorAll('.ssg-body-row[data-row-key]')].map((row) => byKey.get(row.dataset.rowKey));
});
const expected = await page.evaluate(() => window.__rows().filter((row) => row.price >= 900 && row.price <= 1000).length);
check(
  'set_view の customFilters: 表の行が範囲の中だけになり、件数も合う',
  filtered.ok === true && filtered.rowCounts?.shown === expected && prices.length > 0 && prices.every((price) => price >= 900 && price <= 1000),
  { filtered, prices, expected },
);
const chip = await page.evaluate(() => document.querySelector('.ssg-root').textContent.includes('900〜1000'));
check('自前の絞り込みの条件の文字が表のチップに出る', chip);
const view = await run(page, 'get_view');
check('get_view: 今の条件に値の形のまま入る', JSON.stringify(view.view?.customFilters ?? null).includes('"min":900'), view.view);
const wrong = await run(page, 'set_view', { ...VIEW, customFilters: [{ column: 'price', value: { min: '900' } }] });
check(
  '値の形が違うと、その条件だけを入れず、足りない所を dropped で返す',
  wrong.changed === false && wrong.dropped?.length === 1 && wrong.dropped[0].includes('value.max is missing'),
  wrong,
);
check('(前の条件のまま)', (await page.evaluate(() => window.__grid.getRowCounts().shown)) === expected);
const removed = await run(page, 'set_view', { ...VIEW, customFilters: [{ column: 'price', value: null }] });
await waitIdle(page, 300);
check('null で外れ、全部の行に戻る', removed.ok === true && removed.rowCounts?.shown === 300, removed);

// ───────────────────────── 操作 ─────────────────────────
await setupTools(page, { confirm: 'manual' });
await clearEvents(page);
const start = (input) =>
  page.evaluate((value) => {
    window.__asked = [];
    window.__pending = window.__tools.execute('audit_approve', value);
  }, input);
const asked = () => until(() => page.evaluate(() => window.__asked[0] ?? null), (value) => value !== null);
const answer = (value) =>
  page.evaluate((ok) => {
    window.__answer(ok);
    return window.__pending;
  }, value);

await start({ rowKeys: [1, 2, 4, 9999] });
const request = await asked();
check(
  '確認: 呼び名・行の数・できる行だけ・画面と同じ文字の行',
  request?.action?.title === '承認する' && JSON.stringify(request.rowKeys) === '[1,4]' && request.rows[0]?.status === '承認待ち' && request.summary.includes('2') && request.summary.includes('承認する'),
  request,
);
check('確認の間は何も変わらない', (await text(page, 1, 'status')) === '承認待ち' && (await events(page, 'approve')).length === 0);
const approved = await answer(true);
await waitIdle(page, 300);
check(
  '「はい」: 2 行に行い、できない行は理由つき、無い行は notFound',
  approved.ok === true && approved.done === 2 && approved.skipped?.length === 1 && approved.skipped[0].rowKey === 2 && approved.skipped[0].reason.includes('closed') && JSON.stringify(approved.notFound) === '[9999]',
  approved,
);
check(
  '表のバッジが替わり、行のボタンが消える',
  (await text(page, 1, 'status')) === '承認済み' && (await text(page, 4, 'approve')) === '' && (await text(page, 7, 'approve')) === '承認する',
);
check('run は 1 回だけ', (await events(page, 'approve')).length === 1);

await start({ rowKeys: [7] });
await asked();
const declined = await answer(false);
check('「いいえ」: 行わない', declined.ok === false && /declined/.test(declined.error) && (await text(page, 7, 'status')) === '承認待ち', declined);

// 聞いている間に、人が本物のボタンを押した行。
await start({ rowKeys: [7, 10] });
await asked();
await page.locator('.ssg-body-row[data-row-key="7"] .ha-approve').click();
await waitIdle(page, 200);
const raced = await answer(true);
await waitIdle(page, 200);
check(
  '聞いている間に人がボタンを押した行があれば、1 行も行わない',
  raced.ok === false && /rows changed/.test(raced.error) && (await text(page, 7, 'status')) === '承認済み' && (await text(page, 10, 'status')) === '承認待ち',
  raced,
);

// 描かれていない遠くの行(100 番目の承認待ち = 298)。
check('(遠くの行 298 は描かれていない)', !(await keys(page)).includes(298));
await start({ rowKeys: ['298'] });
const farRequest = await asked();
const far = await answer(true);
check(
  '描かれていない行にも行える(文字で書いた数のキーも)',
  far.ok === true && far.done === 1 && farRequest.rows[0]?.status === '承認待ち' && (await page.evaluate(() => window.__rows()[297].status)) === 'closed',
  { far, farRequest },
);

await setupTools(page, { confirm: 'none' });
const unasked = await run(page, 'approve', { rowKeys: [10] });
check('確認の口が無い表では行わない', unasked.ok === false && /has not set up a way to ask/.test(unasked.error) && (await text(page, 10, 'status')) === '承認待ち', unasked);

// ───────────────────────── オブジェクトの列へ書く ─────────────────────────
await setupTools(page);
const ownerBefore = await text(page, 1, 'owner');
const written = await run(page, 'set_cells', { edits: [{ rowKey: 1, column: 'owner', value: '別の人' }, { rowKey: 1, column: 'name', value: '書ける列' }] });
await waitIdle(page, 200);
check(
  'set_cells: オブジェクトの列は飛ばして理由を返し、ほかの列は書く',
  written.ok === true && written.written === 1 && written.skipped?.length === 1 && written.skipped[0].column === 'owner' && (await text(page, 1, 'owner')) === ownerBefore && (await text(page, 1, 'name')) === '書ける列',
  written,
);
if (BROWSER === 'chromium' || FRAMEWORK === 'react') {
  await page.screenshot({ path: `${OUT}ai-custom-${FRAMEWORK}-${BROWSER}.png` });
}
const unexpected = unexpectedPageErrors(pageErrors);
check('ページのエラーが無い', unexpected.length === 0, unexpected);
if (SUPPORTS.clipboardSeed) {
  await page.evaluate(() => navigator.clipboard.writeText('貼った文字'));
  const before = [await text(page, 1, 'owner'), await text(page, 2, 'owner')];
  await cell(page, 0, 'owner').click();
  await page.keyboard.press('Control+V');
  await waitIdle(page, 300);
  const warned = pageErrors.filter((line) => line.includes('owner'));
  check('人の貼り付けも文字で上書きせず、開発時に 1 回だけ知らせる', (await text(page, 1, 'owner')) === before[0] && warned.length === 1, { before, warned });
  await cell(page, 1, 'owner').click();
  await page.keyboard.press('Control+V');
  await waitIdle(page, 300);
  check('(ほかの行も同じ)', (await text(page, 2, 'owner')) === before[1]);
  check('(2 回目は知らせない)', pageErrors.filter((line) => line.includes('owner')).length === 1);
} else {
  skip('人の貼り付けの知らせ', '本物のクリップボードを使えるのは Chromium だけ');
}
await close();

// ───────────────────────── 自分のセルを描かない表(既定の列)では何も出ない ─────────────────────────
{
  const basic = await open('basic', { query: 'n=60' });
  await waitIdle(basic.page, 200);
  await basic.page.evaluate(() => {
    window.__tools = window.__agent.createGridAgentTools({ grid: () => window.__grid, columns: window.__columns(), name: 'audit', readRows: true });
  });
  const none = await gaps(basic.page);
  // カテゴリは select の列で、画面は値(A)、AI は候補の名前(カテゴリ A)を読む = 本当に違う 1 つだけ。
  check(
    'findAiGaps: 自前の描き方が無い表で出るのは、セルに値・AI に候補の名前を見せている select の列だけ',
    none.length === 1 && none[0].column === 'category' && none[0].screen === 'A' && none[0].ai === 'カテゴリ A',
    none,
  );
  const schema = await basic.page.evaluate(() => JSON.stringify(window.__tools.definitions));
  check('自前の絞り込みを AI に渡していない表の道具に customFilters の欄は無い', !schema.includes('customFilters'));
  await basic.close();
}

// ───────────────────────── 本物の WebMCP ─────────────────────────
if (BROWSER === 'chromium') {
  const real = await open('basic', { query: 'n=20&aic=1', args: ['--enable-features=WebMCP'] });
  await setupTools(real.page);
  const result = await real.page.evaluate(async () => {
    const context = document.modelContext;
    if (!context) return null;
    const registered = await window.__agent.registerGridAgentTools(window.__tools);
    const tool = (await context.getTools()).find((item) => item.name === 'audit_approve');
    const output = await context.executeTool(tool, { rowKeys: [1] });
    return { registered, title: tool?.title, annotations: tool?.annotations, output: typeof output === 'string' ? JSON.parse(output) : output };
  });
  if (result === null) {
    skip('本物の WebMCP', 'この Chromium には document.modelContext が無い');
  } else {
    await waitIdle(real.page, 200);
    check(
      '本物の WebMCP: アプリの操作も登録され、呼ぶと確認してから表が変わる',
      result.registered === true && result.output?.ok === true && result.output.done === 1 && (await text(real.page, 1, 'status')) === '承認済み' && (await real.page.evaluate(() => window.__asked.length)) === 1,
      result,
    );
  }
  await real.close();
} else {
  skip('本物の WebMCP', 'Chromium の --enable-features=WebMCP だけで見る');
}
summary();