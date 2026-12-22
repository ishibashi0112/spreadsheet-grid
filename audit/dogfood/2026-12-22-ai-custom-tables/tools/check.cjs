// 実アプリでの確かめ(カスタムした表も AI が扱える): 3 本のアプリを開き、道具で読む・絞り込む・操作する(確認の画面を人として押す)を見る。
//   使い方: node check.cjs A1=http://localhost:5301 A2=http://localhost:5302 A3=http://localhost:5303
const { chromium } = require('playwright');
const OUT = process.env.SHOTS ?? '/tmp/df/shots';
require('node:fs').mkdirSync(OUT, { recursive: true });
let fails = 0;
let total = 0;
const ok = (name, cond, extra) => {
  total += 1;
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond || extra === undefined ? '' : ` — ${JSON.stringify(extra)?.slice(0, 900)}`}`);
  if (!cond) fails += 1;
};
const VIEW = { mode: 'replace', filters: [], sort: [], search: null, hide: [], show: [], customFilters: [] };
const urls = Object.fromEntries(process.argv.slice(2).map((a) => a.split(/=(.*)/).slice(0, 2)));

const open = async (browser, id, query = '') => {
  const p = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text().slice(0, 400)); });
  await p.goto(urls[id] + query);
  await p.waitForSelector('.ssg-body-row');
  await p.waitForTimeout(500);
  const call = (name, input) => p.evaluate(([n, i]) => window.__tools.execute(n, i), [name, input]);
  // 確認の画面が出るまで待って、読んでから押す。
  const callWith = async (name, input, button) => {
    const run = call(name, input);
    await p.waitForSelector('[data-summary]');
    const summary = await p.locator('[data-summary]').innerText();
    const rows = await p.locator('[data-rows] li').allInnerTexts();
    if (id === 'A1' && button === '行う') await p.screenshot({ path: `${OUT}/${id}${query ? '-dark' : ''}-confirm.png` });
    await p.getByRole('button', { name: button, exact: true }).click();
    return { result: await run, summary, rows };
  };
  return { p, errors, call, callWith };
};

const apps = {
  async A1(browser, query) {
    const { p, errors, call, callWith } = await open(browser, 'A1', query);
    const t = `A1${query ? ' ダーク' : ''}: `;
    ok(`${t}画面と AI の読みの差なし`, (await p.evaluate(() => window.__gaps())).length === 0, await p.evaluate(() => window.__gaps()));
    const read = await call('expenses_read_rows', { start: 0, count: 6, columns: null });
    ok(`${t}描いた文字のまま読む`, JSON.stringify(read.rows[1]).includes('承認待ち') && JSON.stringify(read.rows[1]).includes('石田 開発') && JSON.stringify(read.rows[1]).includes('["出張","急ぎ"]'), read.rows[1]);
    const view = await call('expenses_set_view', { ...VIEW, customFilters: [{ column: 'amount', value: { min: 50000, max: null } }] });
    ok(`${t}Zod の条件が効く`, view.ok && view.rowCounts.shown < 60 && view.rowCounts.shown > 0, view);
    const bad = await call('expenses_set_view', { ...VIEW, customFilters: [{ column: 'amount', value: { min: -1, max: null } }] });
    ok(`${t}Zod の範囲の外は理由つきで断る`, bad.changed === false && bad.dropped?.length === 1, bad);
    const rows = await call('expenses_read_rows', { start: 0, count: 50, columns: ['status', 'amount'] });
    const waiting = rows.rows.filter((r) => r.cells[1] === '承認待ち' ).map((r) => r.key);
    ok(`${t}行ごとの操作が読める`, rows.rows.every((r) => (r.actions ?? []).includes('approve') === waiting.includes(r.key)), rows.rows.slice(0, 4));
    const no = await callWith('expenses_approve', { rowKeys: waiting.slice(0, 2) }, 'やめる');
    ok(`${t}「やめる」で変わらない`, no.result.ok === false && (await p.evaluate((k) => window.__rows.find((r) => r.id === k).status, waiting[0])) === 'waiting', no);
    const yes = await callWith('expenses_approve', { rowKeys: [...waiting.slice(0, 2), 'E-1003', 'nope'] }, '行う');
    ok(`${t}確認の文と行が人の画面と同じ文字`, yes.summary === '2 行に「承認する」を行います' && yes.rows.length === 2 && yes.rows[0].includes('承認待ち'), yes);
    ok(`${t}承認が表に反映し、できない行は理由つき`, yes.result.done === 2 && yes.result.skipped?.[0]?.reason === '承認待ちの経費だけです' && yes.result.notFound?.length === 1 && (await p.evaluate((k) => window.__rows.find((r) => r.id === k).status, waiting[0])) === 'approved', yes.result);
    const noReason = await call('expenses_reject', { rowKeys: [waiting[2]], input: { reason: '' } });
    ok(`${t}入力の検査(空の理由)`, noReason.ok === false && /reason/.test(noReason.error), noReason);
    const rej = await callWith('expenses_reject', { rowKeys: [waiting[2]], input: { reason: '領収書が無い' } }, '行う');
    ok(`${t}理由つきの差し戻し`, rej.result.ok && (await p.evaluate((k) => window.__rows.find((r) => r.id === k).comment, waiting[2])) === '領収書が無い', rej.result);
    const sum = await call('expenses_total', { rowKeys: waiting.slice(0, 3) });
    ok(`${t}読むだけの操作は聞かずに値を返す`, sum.ok && sum.result.total > 150000, sum);
    const obj = await call('expenses_set_cells', { edits: [{ rowKey: waiting[3] ?? 'E-1001', column: 'applicant', value: '石田' }] });
    ok(`${t}オブジェクトの列は上書きしない`, JSON.stringify(obj).includes('noTextForm') || /object/.test(JSON.stringify(obj)), obj);
    await call('expenses_set_view', VIEW);
    await p.getByRole('textbox').first().fill('5 万円以上を高い順に');
    await p.keyboard.press('Enter');
    await p.waitForTimeout(500);
    const after = await call('expenses_get_view', {});
    ok(`${t}ことばの絞り込みからも自前の条件が入る`, after.view.customFilters?.[0]?.value?.min === 50000, after.view);
    ok(`${t}見本の頼みに JSON Schema の決まりが入る`, await p.evaluate(() => /customFilters/.test(JSON.stringify(window.__askRequest.schema)) && window.__askRequest.prompt.includes('customFilters')));
    await p.screenshot({ path: `${OUT}/A1${query ? '-dark' : ''}.png` });
    ok(`${t}コンソールの知らせ・例外なし`, errors.length === 0, errors);
    if (!query) {
      const off = await open(browser, 'A1', '?noai');
      const gaps = await off.p.evaluate(() => window.__gaps());
      const seen = new Set(gaps.map((g) => `${g.column}:${g.kind}`));
      ok(`${t}ai と actions を外すと検査が全部見つける`, ['status:text', 'applicant:text', 'amount:filter', 'actions:action'].every((k) => seen.has(k)), gaps);
    }
  },
  async A2(browser, query) {
    const { p, errors, call, callWith } = await open(browser, 'A2', query);
    const t = `A2${query ? ' ダーク' : ''}: `;
    const gaps = await p.evaluate(() => window.__gaps());
    // 「次の月の点検」は表のボタンではないので、見つかる差は無いはず。
    ok(`${t}画面と AI の読みの差なし(ラベル行つき)`, gaps.length === 0, gaps);
    const read = await call('machines_read_rows', { start: 0, count: 6, columns: null });
    ok(`${t}判定と仕様を画面の文字で読む`, JSON.stringify(read.rows).includes('要注意') && JSON.stringify(read.rows).includes('5 kW 北川'), read);
    const view = await call('machines_set_view', { ...VIEW, customFilters: [{ column: 'hours', value: { atLeast: 600 } }] });
    ok(`${t}ArkType + parse の条件が効く`, view.ok && view.changed && (await p.locator('.ssg-body-cell', { hasText: '時間' }).allInnerTexts()).every((s) => parseInt(s, 10) >= 600), view);
    const got = await call('machines_get_view', {});
    ok(`${t}今の条件が画面の文字で読める`, got.view.customFilters?.[0]?.text === '600 時間以上', got.view);
    const bad = await call('machines_set_view', { ...VIEW, customFilters: [{ column: 'hours', value: { atLeast: -5 } }] });
    ok(`${t}ArkType の検査で断る`, bad.changed === false && bad.dropped?.length === 1, bad);
    await call('machines_set_view', VIEW);
    const label = await call('machines_finish_check', { rowKeys: ['S1'] });
    ok(`${t}ラベル行には操作しない`, label.ok === false || label.done === 0 || label.notFound?.length === 1, label);
    const done = await callWith('machines_finish_check', { rowKeys: ['M-105', 'M-102'] }, '行う');
    ok(`${t}操作が反映し、確認に画面の文字`, done.result.done === 2 && done.rows.some((r) => r.includes('停止')) && (await p.evaluate(() => window.__rows.find((r) => r.id === 'M-105').done)), done);
    const again = await call('machines_finish_check', { rowKeys: ['M-105'] });
    ok(`${t}済んだ行は理由つきで断る(確認も出ない)`, JSON.stringify(again).includes('もう済んでいます') && (await p.locator('[data-summary]').count()) === 0, again);
    const table = await callWith('machines_new_month', {}, '行う');
    ok(`${t}表全体の操作`, table.summary === '「次の月の点検を始める」を行います' && table.result.ok && (await p.evaluate(() => window.__rows.every((r) => !r.done))), table);
    const obj = await call('machines_set_cells', { edits: [{ rowKey: 'M-101', column: 'spec', value: '9 kW 南星' }] });
    ok(`${t}オブジェクトの列は上書きしない`, (await p.evaluate(() => typeof window.__rows.find((r) => r.id === 'M-101').spec)) === 'object', obj);
    // 人が描いたボタンを押した後も、AI の読みが追従する(Solid の行の描き直し)。
    await p.getByRole('button', { name: '点検を済ませる' }).first().click();
    await p.waitForTimeout(200);
    const follow = await call('machines_read_rows', { start: 0, count: 3, columns: ['done'] });
    ok(`${t}画面のボタンの後の読みが新しい`, JSON.stringify(follow.rows).includes('済み'), follow.rows);
    await p.getByRole('textbox').first().fill('500 時間以上');
    await p.keyboard.press('Enter');
    await p.waitForTimeout(500);
    ok(`${t}ことばの絞り込みからも入る`, (await call('machines_get_view', {})).view.customFilters?.[0]?.text === '500 時間以上');
    await p.screenshot({ path: `${OUT}/A2${query ? '-dark' : ''}.png` });
    ok(`${t}コンソールの知らせ・例外なし`, errors.length === 0, errors);
  },
  async A3(browser, query) {
    const { p, errors, call, callWith } = await open(browser, 'A3', query);
    const t = `A3${query ? ' ダーク' : ''}: `;
    await p.waitForFunction(() => document.querySelector('.mantine-Badge-root'));
    const gaps = await p.evaluate(() => window.__gaps());
    ok(`${t}画面と AI の読みの差なし(serverSide・/lazy)`, gaps.length === 0, gaps);
    const view = await call('tickets_set_view', { ...VIEW, customFilters: [{ column: 'age', value: { olderThan: 50 } }] });
    ok(`${t}Valibot の条件がサーバーまで届く`, view.ok && (await p.evaluate(() => window.__queries.at(-1)?.age?.value?.olderThan)) === 50, view);
    await p.waitForTimeout(400);
    const rows = await call('tickets_read_rows', { start: 0, count: 10, columns: ['owner', 'priority', 'age', 'closed'] });
    ok(`${t}取り直した行を画面の文字で読む`, rows.rows.length === 10 && rows.rows.every((r) => ['Urgent', 'Normal', 'Low'].includes(r.cells[1]) && r.cells[3] === 'Open') && JSON.stringify(rows.rows).includes('Unassigned'), rows);
    const keys = rows.rows.slice(0, 2).map((r) => r.key);
    const done = await callWith('tickets_close', { rowKeys: keys }, 'Run');
    ok(`${t}英語の確認の文`, done.summary === '"Close ticket" on rows: 2' && done.rows[0].includes('Open'), done);
    await p.waitForTimeout(500);
    const after = await call('tickets_read_rows', { start: 0, count: 2, columns: ['closed'] });
    ok(`${t}非同期の操作の後、サーバーの新しい値を読む`, done.result.done === 2 && after.rows.every((r) => r.cells[0] === 'Closed'), { done: done.result, after });
    const again = await call('tickets_close', { rowKeys: keys });
    ok(`${t}閉じた行は断る`, JSON.stringify(again).includes('Already closed'), again);
    const far = await call('tickets_close', { rowKeys: [2499] });
    ok(`${t}読み込んでいない行は断る`, far.ok === false || far.notFound?.length === 1, far);
    // set_view の説明は、日本語の頼み方の例を前から含む。
    ok(`${t}結果に日本語が混ざらない`, !/[\u3040-\u30ff\u4e00-\u9fff]/.test(JSON.stringify([view, rows, done.result, again, far, await p.evaluate(() => window.__tools.definitions.filter((d) => !d.name.endsWith('_set_view')))])));
    await p.screenshot({ path: `${OUT}/A3${query ? '-dark' : ''}.png` });
    ok(`${t}コンソールの知らせ・例外なし`, errors.length === 0, errors);
  },
};
(async () => {
  const browser = await chromium.launch();
  await Promise.all(Object.keys(urls).flatMap((id) => ['', '?dark'].map((q) => apps[id](browser, q).catch((e) => ok(`${id}${q}: 途中で止まった ${e.message.slice(0, 1500)}`, false)))));
  await browser.close();
  console.log(`== ${total - fails}/${total}`);
})();