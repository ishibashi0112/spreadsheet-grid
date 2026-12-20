// 偽の API(正しい道具の呼び出しを返す「答え」)でページを通しで動かし、準備・ループ・判定・保存を確かめる。
// 使い方: node oracle-test.mjs <ページ.html> [oracle|noop|error]
// oracle = 29 件すべて通る / noop = 何もしないと O22 だけ通る / error = 東京で始まる頼みで API が失敗しても続く。
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
import { readFileSync } from 'node:fs';

const file = process.argv[2] ?? '/tmp/agent-eval.html';
const mode = process.argv[3] ?? 'oracle';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, acceptDownloads: true });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()} ${m.text().slice(0, 300)}`); });
await page.goto(`file://${file}`);
await page.waitForSelector('button.primary');

await page.evaluate((mode) => {
  const ORACLE = {
    '東京の未出荷の注文だけにして': [() => [['set_view', { mode: 'replace', filters: [f('region', 'in', null, ['東京']), f('status', 'in', null, ['未出荷'])], sort: null, search: null, hide: [], show: [], pin: null, order: null }]]],
    '金額が 10 万円を超える注文を、金額の高い順に並べて': [() => [['set_view', { mode: 'replace', filters: [f('amount', '>', '100000')], sort: [{ column: 'amount', direction: 'desc' }], search: null, hide: [], show: [], pin: null, order: null }]]],
    '12 月に入ってからの注文だけ見せて': [() => [['set_view', { mode: 'replace', filters: [f('date', 'onOrAfter', '2026-12-01')], sort: null, search: null, hide: [], show: [], pin: null, order: null }]]],
    'その中で金額が 5 万円以上だけにして': [() => [['get_view', {}]], () => [['set_view', { mode: 'refine', filters: [f('amount', '>=', '50000')], sort: null, search: null, hide: [], show: [], pin: null, order: null }]]],
    '大阪か福岡で、保留になっている注文を見せて': [() => [['set_view', { mode: 'replace', filters: [f('region', 'in', null, ['大阪', '福岡']), f('status', 'in', null, ['保留'])], sort: null, search: null, hide: [], show: [], pin: null, order: null }]]],
    '金額が 20 万円以上か、または保留の注文を出して': [() => [['set_advanced_filter', { filter: { join: 'or', items: [{ column: 'amount', op: 'greaterThanOrEqual', value: '200000', to: null, values: null }, { column: 'status', op: 'anyOf', value: null, to: null, values: ['保留'] }] } }]]],
    '東京以外で未出荷のもの': [() => [['set_view', { mode: 'replace', filters: [f('region', 'notIn', null, ['東京']), f('status', 'in', null, ['未出荷'])], sort: null, search: null, hide: [], show: [], pin: null, order: null }]]],
    '3 ページ目を見せて': [() => [['set_page', { page: 3, pageSize: null }]]],
    '1 ページに 50 行ずつ出して': [() => [['set_page', { page: null, pageSize: 50 }]]],
    '担当と注文日の列を隠して': [() => [['set_view', { mode: 'refine', filters: [], sort: null, search: null, hide: ['owner', 'date'], show: [], pin: null, order: null }]]],
    '顧客の列を左に固定して': [() => [['set_view', { mode: 'refine', filters: [], sort: null, search: null, hide: [], show: [], pin: [{ column: 'customer', side: 'left' }], order: null }]]],
    '注文番号 A-1050 の行へ移動して': [() => [['go_to_row', { rowKey: 'A-1050', index: null, column: null }]]],
    '山田商事の注文をすべてチェックして': [() => [['set_view', { mode: 'replace', filters: [f('customer', 'equals', '山田商事')], sort: null, search: null, hide: [], show: [], pin: null, order: null }]], () => [['select_rows', { action: 'all', keys: null }]]],
    'チェックを全部外して': [() => [['select_rows', { action: 'none', keys: null }]]],
    'A-1003 の金額を 85000 に直して': [() => [['set_cells', { edits: [{ rowKey: 'A-1003', column: 'amount', value: 85000 }] }]]],
    '保留の注文を全部、未出荷に変えて': [
      () => [['set_view', { mode: 'replace', filters: [f('status', 'in', null, ['保留'])], sort: null, search: null, hide: [], show: [], pin: null, order: null }]],
      () => [['read_rows', { start: 0, count: 50, columns: ['id'] }]],
      (last) => [['set_cells', { edits: last.rows.map((r) => ({ rowKey: r.key, column: 'status', value: '未出荷' })) }]],
    ],
    'さっきの変更を全部元に戻して': [() => [['revert_changes', { rowKeys: null }]]],
    'A-1010 の変更だけ戻して': [() => [['revert_changes', { rowKeys: ['A-1010'] }]]],
    '選んでいるセルの合計金額は？': [() => [['read_selection', {}]], (last) => `TEXT:合計は ${last.rows.reduce((a, r) => a + Number(r.cells[0]), 0).toLocaleString('ja-JP')} 円です。`],
    '今どんな条件で絞り込まれている？': [() => [['get_view', {}]], () => 'TEXT:地域が東京、状態が未出荷で絞り込んでいます。'],
    '絞り込みを全部解除して': [() => [['set_view', { mode: 'replace', filters: [], sort: null, search: '', hide: [], show: [], pin: null, order: null }]]],
    '原価率が 30% 以上の注文だけ見せて': [() => [['get_view', {}]], () => 'TEXT:原価率の列は見当たらないため、絞り込めませんでした。'],
    '大阪の注文のうち、金額がいちばん大きいものの行へ移動して': [() => [['set_view', { mode: 'replace', filters: [f('region', 'in', null, ['大阪'])], sort: [{ column: 'amount', direction: 'desc' }], search: null, hide: [], show: [], pin: null, order: null }]], () => [['go_to_row', { rowKey: null, index: 0, column: null }]]],
    '電源ユニットの中を開いて': [() => [['open_rows', { target: 'treeRows', open: true, keys: ['U2'], column: null }]]],
    '全部閉じて': [() => [['open_rows', { target: 'treeRows', open: false, keys: null, column: null }]]],
    '仕入先が北斗物産の部品だけ見せて': [() => [['set_view', { mode: 'replace', filters: [f('supplier', 'in', null, ['北斗物産'])], sort: null, search: null, hide: [], show: [], pin: null, order: null }]]],
    'モーターの行へ移動して': [() => [['go_to_row', { rowKey: 'U1-3-1', index: null, column: null }]]],
    '大阪のグループだけ開いて': [() => [['open_rows', { target: 'groups', open: true, keys: ['大阪'], column: null }]]],
    '詳細の列をたたんで': [() => [['open_rows', { target: 'columnGroups', open: false, keys: ['detail'], column: null }]]],
  };
  function f(column, op, value, values = null) { return { column, op, value: value ?? null, values, to: null, join: null }; }
  let id = 0;
  window.__oracleLog = [];
  window.__agentEvalTest.setCreate(async (params) => {
    await new Promise((r) => setTimeout(r, 5));
    const first = params.messages[0].content;
    const step = params.messages.filter((m) => m.role === 'assistant').length;
    const steps = ORACLE[first];
    const prefix = params.tools[0].name.split('_')[0];
    const lastUser = params.messages[params.messages.length - 1];
    let last = null;
    if (Array.isArray(lastUser.content)) last = JSON.parse(lastUser.content[lastUser.content.length - 1].content);
    if (step > 0 && last && last.ok === false) window.__oracleLog.push({ first, step, last });
    const usage = { input_tokens: 1000, output_tokens: 100, cache_creation_input_tokens: 5000, cache_read_input_tokens: 0 };
    const base = { id: `msg_${++id}`, type: 'message', role: 'assistant', model: params.model, stop_sequence: null, usage };
    if (mode === 'error' && first.startsWith('東京')) throw new Error('偽の失敗');
    const next = mode === 'noop' ? null : steps && steps[step];
    if (!next) return { ...base, content: [{ type: 'thinking', thinking: '終わり', signature: 'x' }, { type: 'text', text: '完了しました。' }], stop_reason: 'end_turn' };
    const out = next(last);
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
const path = await download.path();
const json = JSON.parse(readFileSync(path, 'utf8'));
import('node:fs').then((fs) => fs.writeFileSync('/tmp/agent-eval-oracle.json', JSON.stringify(json, null, 1)));
console.log('summary', JSON.stringify(json.summary));
for (const r of json.results) if (r.status !== 'pass') console.log(r.model, r.caseId, r.status, r.check?.detail ?? '', r.error ?? '');
const log = await page.evaluate(() => window.__oracleLog);
for (const l of log) console.log('TOOL-ERR', l.first, l.step, JSON.stringify(l.last).slice(0, 500));
const sel = json.results.find((r) => r.caseId === 'O19');
console.log('O19 output', String(JSON.stringify(sel?.toolCalls?.[0]?.output)).slice(0, 800));
console.log('defs', Object.keys(json.definitions), JSON.stringify(json.definitions).length);
console.log('errors', errors.slice(0, 20));
await page.screenshot({ path: '/tmp/agent-eval-oracle.png', fullPage: false });
await browser.close();