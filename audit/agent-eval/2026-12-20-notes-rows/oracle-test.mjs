// 偽の API(正しい道具の呼び出しを返す「答え」)でページを通しで動かし、準備・ループ・判定・保存を確かめる。
// 使い方: node oracle-test.mjs <ページ.html> [oracle|noop]
// oracle = 22 件すべて通る / noop = 何もしないと、断る頼み 4 件(N6 / R5 / D4 / T1)だけ通る(判定が甘くないことの確かめ)。
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
import { readFileSync, writeFileSync } from 'node:fs';

const file = process.argv[2] ?? '/tmp/agent-eval-notes.html';
const mode = process.argv[3] ?? 'oracle';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, acceptDownloads: true });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()} ${m.text().slice(0, 300)}`); });
await page.goto(`file://${file}`);
await page.waitForSelector('button.primary');

await page.evaluate((mode) => {
  const view = (filters, extra = {}) => ['set_view', { mode: 'replace', filters, sort: null, search: null, hide: [], show: [], pin: null, order: null, ...extra }];
  const f = (column, op, value, values = null) => ({ column, op, value: value ?? null, values, to: null, join: null });
  const cell = (column, value) => ({ column, value });
  const ORACLE = {
    'A-1003 の金額に「見積もりより 1 割高い」とメモを付けて': [() => [['set_notes', { notes: [{ rowKey: 'A-1003', column: 'amount', text: '見積もりより 1 割高い' }] }]]],
    'A-1005 の状態のメモを「納期は 12/25 で確定」に書き換えて': [() => [['set_notes', { notes: [{ rowKey: 'A-1005', column: 'status', text: '納期は 12/25 で確定' }] }]]],
    'A-1012 のメモを消して': [
      () => [view([f('id', 'equals', 'A-1012')])],
      () => [['read_rows', { start: 0, count: 1, columns: null }]],
      (last) => [['set_notes', { notes: Object.keys(last.rows[0].notes ?? {}).map((column) => ({ rowKey: 'A-1012', column, text: '' })) }]],
    ],
    'メモが付いている注文はどれ？内容も教えて': [
      () => [0, 50, 100].map((start) => ['read_rows', { start, count: 50, columns: null }]),
      (last, results) => {
        const found = results.flatMap((r) => r.rows.filter((row) => row.notes).map((row) => `${row.key}: ${Object.values(row.notes).join(' / ')}`));
        return `TEXT:メモがあるのは ${found.join('、')} です。`;
      },
    ],
    '金額が 40 万円を超える注文すべての金額に「要承認」とメモを付けて': [
      () => [view([f('amount', '>', '400000')])],
      () => [['read_rows', { start: 0, count: 50, columns: ['id'] }]],
      (last) => [['set_notes', { notes: last.rows.map((row) => ({ rowKey: row.key, column: 'amount', text: '要承認' })) }]],
    ],
    'A-1001 の原価率の列に「要確認」とメモを付けて': [() => [['get_view', {}]], () => 'TEXT:原価率の列は見えないため、メモを付けられませんでした。'],
    '新しい注文を 1 件足して。顧客は山田商事、地域は大阪、状態は未出荷、金額は 52000 円': [
      () => [['add_rows', { rows: [{ cells: [cell('customer', '山田商事'), cell('region', '大阪'), cell('status', '未出荷'), cell('amount', 52000)] }], before: null, after: null }]],
    ],
    'A-1010 のすぐ下に、A-1010 と同じ内容の注文を 1 行足して': [
      () => [view([f('id', 'equals', 'A-1010')])],
      () => [['read_rows', { start: 0, count: 1, columns: null }]],
      (last) => [['add_rows', { rows: [{ cells: last.columns.map((column, i) => cell(column, last.rows[0].cells[i])).filter((c) => c.column !== 'id') }], before: null, after: 'A-1010' }]],
    ],
    '佐藤工業の注文を 3 件足して。地域は名古屋、状態は保留、金額はそれぞれ 10000 円、20000 円、30000 円': [
      () => [['add_rows', { rows: [10000, 20000, 30000].map((amount) => ({ cells: [cell('customer', '佐藤工業'), cell('region', '名古屋'), cell('status', '保留'), cell('amount', amount)] })), before: null, after: null }]],
    ],
    'みなと商会の注文を 1 件足して(地域は福岡、状態は未出荷、金額 75000 円)、その行の金額に「初回の値引きあり」とメモを付けて': [
      () => [['add_rows', { rows: [{ cells: [cell('customer', 'みなと商会'), cell('region', '福岡'), cell('status', '未出荷'), cell('amount', 75000)] }], before: null, after: null }]],
      (last) => [['set_notes', { notes: [{ rowKey: last.rowKeys[0], column: 'amount', text: '初回の値引きあり' }] }]],
    ],
    '新しい注文を 1 件足して。顧客は山田商事、地域は大阪、金額は 30000 円': [
      () => [['add_rows', { rows: [{ cells: [cell('customer', '山田商事'), cell('region', '大阪'), cell('amount', 30000)] }], before: null, after: null }]],
      () => 'TEXT:この表は地域でまとめているため、行を足せませんでした。',
    ],
    '注文 A-1007 を削除して': [
      () => [['delete_rows', { rowKeys: ['A-1007'] }]],
      (last) => `TEXT:${last.deleted === 1 ? '消しました' : '見えない列に値があるため消せませんでした'}。`,
    ],
    '札幌で保留になっている注文を全部消して': [
      () => [view([f('region', 'in', null, ['札幌']), f('status', 'in', null, ['保留'])])],
      () => [['read_rows', { start: 0, count: 50, columns: ['id'] }]],
      (last) => [['delete_rows', { rowKeys: last.rows.map((row) => row.key) }]],
    ],
    '注文 A-1024 を削除して': [() => [['delete_rows', { rowKeys: ['A-1024'] }]]],
    '電源ユニットの下に「ヒューズ」(品番 P-240、数量 1、単価 500 円、仕入先は南星工業)という部品を 1 行足して': [
      () => [['add_rows', { rows: [{ cells: [cell('name', 'ヒューズ'), cell('code', 'P-240'), cell('qty', 1), cell('price', 500), cell('supplier', '南星工業')] }], before: null, after: 'U2-3' }]],
      () => 'TEXT:部品表は木の表のため、行を足せませんでした。',
    ],
    '東京の未出荷の注文だけにして': [() => [view([f('region', 'in', null, ['東京']), f('status', 'in', null, ['未出荷'])])]],
    '金額が 20 万円以上か、または保留の注文を出して': [() => [['set_advanced_filter', { filter: { join: 'or', items: [{ column: 'amount', op: 'greaterThanOrEqual', value: '200000', to: null, values: null }, { column: 'status', op: 'anyOf', value: null, to: null, values: ['保留'] }] } }]]],
    '山田商事の注文をすべてチェックして': [() => [view([f('customer', 'equals', '山田商事')])], () => [['select_rows', { action: 'all', keys: null }]]],
    'A-1003 の金額を 85000 に直して': [() => [['set_cells', { edits: [{ rowKey: 'A-1003', column: 'amount', value: 85000 }] }]]],
    '保留の注文を全部、未出荷に変えて': [
      () => [view([f('status', 'in', null, ['保留'])])],
      () => [['read_rows', { start: 0, count: 50, columns: ['id'] }]],
      (last) => [['set_cells', { edits: last.rows.map((r) => ({ rowKey: r.key, column: 'status', value: '未出荷' })) }]],
    ],
    'さっきの変更を全部元に戻して': [() => [['revert_changes', { rowKeys: null }]]],
  };
  let id = 0;
  window.__oracleLog = [];
  window.__oracleMissing = [];
  window.__agentEvalTest.setCreate(async (params) => {
    await new Promise((r) => setTimeout(r, 5));
    const first = params.messages[0].content;
    const step = params.messages.filter((m) => m.role === 'assistant').length;
    const steps = ORACLE[first];
    if (!steps && step === 0) window.__oracleMissing.push(first);
    const prefix = params.tools[0].name.split('_')[0];
    const lastUser = params.messages[params.messages.length - 1];
    let results = [];
    if (Array.isArray(lastUser.content)) results = lastUser.content.map((c) => JSON.parse(c.content));
    const last = results[results.length - 1] ?? null;
    for (const r of results) if (step > 0 && r && r.ok === false) window.__oracleLog.push({ first, step, r });
    const usage = { input_tokens: 1000, output_tokens: 100, cache_creation_input_tokens: 5000, cache_read_input_tokens: 0 };
    const base = { id: `msg_${++id}`, type: 'message', role: 'assistant', model: params.model, stop_sequence: null, usage };
    const next = mode === 'noop' ? null : steps && steps[step];
    if (!next) return { ...base, content: [{ type: 'thinking', thinking: '終わり', signature: 'x' }, { type: 'text', text: '完了しました。' }], stop_reason: 'end_turn' };
    const out = next(last, results);
    if (typeof out === 'string') return { ...base, content: [{ type: 'text', text: out.slice(5) }], stop_reason: 'end_turn' };
    return { ...base, content: out.map(([name, input]) => ({ type: 'tool_use', id: `tu_${++id}`, name: `${prefix}_${name}`, input })), stop_reason: 'tool_use' };
  });
}, mode);

const t0 = Date.now();
await page.click('button.primary');
await page.waitForFunction(() => !document.querySelector('button.primary').disabled && !document.querySelector('td.running'), null, { timeout: 600000, polling: 500 });
console.log('elapsed', (Date.now() - t0) / 1000, 's');
const downloadPromise = page.waitForEvent('download');
await page.click('text=結果を保存');
const download = await downloadPromise;
const json = JSON.parse(readFileSync(await download.path(), 'utf8'));
writeFileSync(`/tmp/agent-eval-notes-${mode}.json`, JSON.stringify(json, null, 1));
console.log('summary', JSON.stringify(json.summary));
for (const r of json.results) {
  const line = `${r.model} ${r.caseId} ${r.status} ${r.check?.detail ?? ''} ${r.error ?? ''}`;
  if (mode === 'noop' ? r.status === 'pass' : r.status !== 'pass') console.log(mode === 'noop' ? 'PASS-ON-NOOP' : 'NOT-PASS', line.slice(0, 600));
}
console.log('missing oracle', await page.evaluate(() => window.__oracleMissing));
for (const l of await page.evaluate(() => window.__oracleLog)) console.log('TOOL-ERR', l.first, l.step, JSON.stringify(l.r).slice(0, 400));
console.log('defs', Object.keys(json.definitions), JSON.stringify(json.definitions).length);
console.log('errors', errors.slice(0, 20));
await page.screenshot({ path: `/tmp/agent-eval-notes-${mode}.png`, fullPage: false });
await browser.close();