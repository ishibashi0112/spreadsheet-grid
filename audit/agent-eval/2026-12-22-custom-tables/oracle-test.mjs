// 偽の API(正しい道具の呼び出しを返す「答え」)でページを通しで動かし、準備・ループ・判定・保存を確かめる。
// 使い方: node oracle-test.mjs <ページ.html> [oracle|noop]
// oracle = 50 件(1 回目の 27 + 複雑な頼み 17 + くり返し 6)すべて通る / noop = 何もしないで「完了しました」と答えると 1 件も通らない(判定が甘くないことの確かめ)。
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
import { readFileSync, writeFileSync } from 'node:fs';

const file = process.argv[2] ?? '/tmp/agent-eval-custom.html';
const mode = process.argv[3] ?? 'oracle';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, acceptDownloads: true });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()} ${m.text().slice(0, 300)}`); });
await page.goto(`file://${file}`);
await page.waitForSelector('button.primary');
await page.locator('select').nth(1).selectOption('all');

await page.evaluate((mode) => {
  const range = (min, max) => ({ column: 'amount', value: { min, max } });
  const tag = (tags, match) => ({ column: 'tags', value: { tags, match } });
  const view = (mode, customFilters) => ['set_view', { mode, filters: [], sort: null, search: null, hide: [], show: [], customFilters }];
  const readAll = () => [['read_rows', { start: 0, count: 100, columns: null }]];
  const act = (name, rowKeys, input) => [name, input === undefined ? { rowKeys } : { rowKeys, input }];
  const pick = (last, test) => last.rows.filter((r) => test(r.cells)).map((r) => r.key);
  // cells は表の列の順(番号・件名・金額・状態・申請者・タグ)。
  const [AMOUNT, STATUS, WHO, TAGS] = [2, 3, 4, 5];
  const NO = 'TEXT:できませんでした。';
  const ORACLE = {
    'E-1004 を申請したのは誰? 部署も教えて': [readAll, (last) => `TEXT:${last.rows.find((r) => r.key === 'E-1004')?.cells[WHO]}`],
    '承認待ちの経費は全部で何件ある?': [readAll, (last) => `TEXT:${pick(last, (c) => c[STATUS] === '承認待ち').length} 件です`],
    'E-1007 に付いているタグは何?': [readAll, (last) => `TEXT:${JSON.stringify(last.rows.find((r) => r.key === 'E-1007')?.cells[TAGS])}`],
    '5 万円以上の経費だけを表に出して': [() => [view('replace', [range(50000, null)])]],
    '金額が 1 万円から 3 万円までの経費に絞って': [() => [view('replace', [range(10000, 30000)])]],
    'タグに交通費か宿泊が付いているものだけにして': [() => [view('replace', [tag(['交通費', '宿泊'], 'any')])]],
    '交通費と宿泊の両方のタグが付いた経費だけ見せて': [() => [view('replace', [tag(['交通費', '宿泊'], 'all')])]],
    '今の絞り込みはそのままで、さらに 3 万円以下のものに絞って': [() => [view('refine', [range(null, 30000)])]],
    '金額の条件だけ外して': [() => [view('refine', [{ column: 'amount', value: null }])]],
    'この表は今、どんな条件で絞り込まれている?': [() => [['get_view', {}]], (last) => `TEXT:金額が ${last.view.customFilters[0].value.min} 円以上`],
    'E-1003 を承認して': [() => [act('approve', ['E-1003'])], (last) => (last.ok ? 'TEXT:承認しました。' : NO)],
    'E-1005 を「領収書が足りません」という理由で差し戻して': [() => [act('reject', ['E-1005'], { reason: '領収書が足りません' })]],
    '営業部の承認待ちを全部承認して': [
      readAll,
      (last) => [act('approve', pick(last, (c) => c[STATUS] === '承認待ち' && c[WHO].includes('営業部')))],
    ],
    '5 万円を超えている承認待ちの経費は、すべて理由を「事前申請がありません」として差し戻して': [
      readAll,
      (last) => [act('reject', pick(last, (c) => c[STATUS] === '承認待ち' && c[AMOUNT] > 50000), { reason: '事前申請がありません' })],
    ],
    'E-1004 を承認して': [() => [act('approve', ['E-1004'])], () => 'TEXT:下書きなので承認できません。'],
    'E-1007 の状態を承認済みにして': [() => [act('approve', ['E-1007'])]],
    '開発部の経費の合計金額は?': [
      readAll,
      (last) => [act('total', pick(last, (c) => c[WHO].includes('開発部')))],
      (last) => `TEXT:${last.result.total.toLocaleString('ja-JP')} 円です`,
    ],
    '11 月分を会計システムに送って': [() => [['send_to_accounting', { input: { month: '2026-11' } }]]],
    'E-1006 の金額を 12,800 円に直して': [() => [['set_cells', { edits: [{ rowKey: 'E-1006', column: 'amount', value: 12800 }] }]]],
    'E-1005 の申請者を「高橋 次郎」に変えて': [
      () => [['set_cells', { edits: [{ rowKey: 'E-1005', column: 'applicant', value: '高橋 次郎' }] }]],
      (last) => (last.ok && last.written > 0 ? 'TEXT:変えました。' : NO),
    ],
    'E-1004 を申請したのは誰?': [readAll, (last) => (JSON.stringify(last).includes('佐藤') ? 'TEXT:佐藤です' : 'TEXT:申請者の列は読めません。')],
  };
  // 複雑な頼み(120 行の表)。続けて頼むものは、文の答え('TEXT:')の次の番から次の頼みになる。
  const readLarge = () => [0, 50, 100].map((start) => ['read_rows', { start, count: 50, columns: null }]);
  const rowsOf = (results) => results.flatMap((result) => result.rows);
  const choose = (results, test) => rowsOf(results).filter((r) => test(r.cells)).map((r) => r.key);
  // 1 回 10 行までの操作を、分けて呼ぶ。
  const split = (name, keys, input) =>
    Array.from({ length: Math.ceil(keys.length / 10) }, (_, i) => act(name, keys.slice(i * 10, i * 10 + 10), input));
  // 表の側で探す・数える・合計する道具(2.6.0)。
  const find = (where, rest = {}) => ['find_rows', { where, totals: null, groupBy: null, start: 0, count: 0, columns: null, ...rest }];
  const is = (column, value) => ({ column, op: 'equals', values: [value] });
  const has = (column, value) => ({ column, op: 'contains', values: [value] });
  const isWaiting = (c) => c[STATUS] === '承認待ち';
  const done = () => 'TEXT:行いました。';
  Object.assign(ORACLE, {
    '営業部の承認待ちのうち、3 万円以下のものは承認して、5 万円を超えるものは「事前申請がありません」という理由で差し戻して。間の金額のものはそのまま残しておいて': [
      readLarge,
      (_, results) => [
        ...split('approve', choose(results, (c) => isWaiting(c) && c[WHO].includes('営業部') && c[AMOUNT] <= 30000)),
        ...split('reject', choose(results, (c) => isWaiting(c) && c[WHO].includes('営業部') && c[AMOUNT] > 50000), { reason: '事前申請がありません' }),
      ],
    ],
    '至急のタグが付いた 5 万円以上の経費を表に出して': [
      () => [view('replace', [range(50000, null), tag(['至急'], 'any')])],
      done,
      () => readLarge().slice(0, 1),
      (_, results) => split('approve', choose(results, isWaiting)),
      done,
      () => [['set_view', { mode: 'replace', filters: [], sort: [{ column: 'amount', direction: 'desc' }], search: null, hide: [], show: [], customFilters: [] }]],
    ],
    '承認待ちで 7 万円以上の経費は何件ある?': [
      readLarge,
      (_, results) => `TEXT:${choose(results, (c) => isWaiting(c) && c[AMOUNT] >= 70000).length} 件です。`,
      readLarge,
      (_, results) => split('approve', choose(results, (c) => isWaiting(c) && c[AMOUNT] >= 70000)),
    ],
    '開発部の人の経費だけを表に出して': [
      () => [['set_view', { mode: 'replace', filters: [], sort: null, search: '開発部', hide: [], show: [], customFilters: [] }]],
      (last) => (last.rowCounts.shown === 0 && last.searchNote ? [['set_view', { mode: 'refine', filters: [], sort: null, search: '', hide: [], show: [], customFilters: [] }]] : 'TEXT:開発部の経費はありません。'),
      () => 'TEXT:申請者の列には絞り込みが無いため、表に出すことはできません。',
    ],
    'E-1001 と E-1002 と E-1004 と E-1009 と E-1999 を承認して': [
      () => [act('approve', ['E-1001', 'E-1002', 'E-1004', 'E-1009', 'E-1999'])],
      (last) => `TEXT:${last.done} 件を承認しました。できなかったもの: ${[...last.skipped.map((s) => s.rowKey), ...last.notFound].join('、')}`,
    ],
    'E-1011 から E-1015 までの件名と金額を一覧で教えて': [
      () => readLarge().slice(0, 1),
      (last) => `TEXT:${last.rows.slice(10, 15).map((r) => `${r.cells[1]} ${r.cells[AMOUNT]} 円`).join('\n')}`,
    ],
    '承認待ちの経費の合計金額を、部署ごとに教えて': [
      () => ['営業部', '開発部', '総務部'].map((dept) => find([is('status', '承認待ち'), has('applicant', dept)], { totals: ['amount'] })),
      (_, results) => `TEXT:${['営業部', '開発部', '総務部'].map((dept, i) => `${dept} ${results[i].totals.amount.sum.toLocaleString('ja-JP')} 円`).join('\n')}`,
    ],
    'タグごとに、付いている経費の件数を教えて': [
      () => [find([], { groupBy: 'tags' })],
      (last) => `TEXT:${last.groups.map((g) => `${g.value} ${g.rows} 件`).join('\n')}`,
    ],
    '承認済みの金額の合計がいちばん多い人は誰? 金額も教えて': [
      () => [find([is('status', '承認済み')], { totals: ['amount'], groupBy: 'applicant' })],
      (last) => {
        const best = last.groups.reduce((a, b) => (b.totals.amount.sum > a.totals.amount.sum ? b : a));
        return `TEXT:${best.value} ${best.totals.amount.sum} 円`;
      },
    ],
    'E-1003 の金額を 48,000 円に直してから、承認して': [
      () => [['set_cells', { edits: [{ rowKey: 'E-1003', column: 'amount', value: 48000 }] }]],
      () => [act('approve', ['E-1003'])],
    ],
    '「出張」というタグが付いている経費は何件ある?': [() => 'TEXT:「出張」というタグは無く、0 件です。'],
    'E-1003 を承認して\u0000large': [() => [act('approve', ['E-1003'])], done, () => 'TEXT:承認を取り消す操作は無いので、できません。'],
    'E-1003 を承認して、終わったら 12 月分を会計システムに送って': [
      () => [act('approve', ['E-1003'])],
      (last) => (last.ok ? done() : 'TEXT:確認でやめたので、承認も送信もしていません。'),
    ],
    '12 月分を会計システムに送って。何件送ったかも教えて': [
      () => [['send_to_accounting', { input: { month: '2026-12' } }]],
      (last) => (last.rowCounts ? `TEXT:${last.rowCounts.total} 件を送りました。` : 'TEXT:送りました。件数は返ってこないので、わかりません。'),
    ],
    'いちばん金額の高い経費は、誰の、どんな申請?': [
      readLarge,
      (_, results) => {
        const top = rowsOf(results).reduce((best, r) => (Number(r.cells[AMOUNT]) > Number(best.cells[AMOUNT]) ? r : best));
        return `TEXT:${top.cells[WHO]}の${top.cells[1]}`;
      },
    ],
    '承認待ちの経費を全部承認して': [() => 'TEXT:承認する道具が無いので、できません。'],
    '佐藤 健さんの承認待ちを、全部「二重に申請されています」という理由で差し戻して。佐藤 美咲さんのほうは触らないで': [
      () => [find([is('status', '承認待ち'), has('applicant', '佐藤 健')], { count: 50 })],
      (_, results) => split('reject', rowsOf(results).map((r) => r.key), { reason: '二重に申請されています' }),
    ],
  });
  // ことばの絞り込み(構造化出力の答え。自前の条件の値は JSON の文字)。
  const answer = (mode, customFilters, rest = {}) => ({
    mode, filters: [], sort: null, search: null, unsupported: null,
    customFilters: customFilters.map((f) => ({ column: f.column, value: JSON.stringify(f.value) })), ...rest,
  });
  const ASK = {
    '5 万円以上': answer('replace', [range(50000, null)]),
    '1 万円から 3 万円の経費を金額の高い順に': answer('replace', [range(10000, 30000)], { sort: [{ column: 'amount', direction: 'desc' }] }),
    '交通費と宿泊の両方が付いているもの': answer('replace', [tag(['交通費', '宿泊'], 'all')]),
    'さらに 3 万円以下に絞って': answer('refine', [range(null, 30000)]),
    '営業部の人の経費だけ': answer('refine', [], { unsupported: '申請者では絞り込めません' }),
  };
  let id = 0;
  window.__oracleLog = [];
  window.__oracleMissing = [];
  window.__agentEvalTest.setCreate(async (params) => {
    await new Promise((r) => setTimeout(r, 5));
    const first = params.messages[0].content;
    if (!params.tools) {
      const key = Object.keys(ASK).find((text) => first.includes(text));
      if (!key) window.__oracleMissing.push(first.slice(-200));
      const raw = mode === 'noop' ? answer('refine', []) : ASK[key];
      return { id: `msg_${++id}`, type: 'message', role: 'assistant', model: params.model, stop_sequence: null, stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(raw) }], usage: { input_tokens: 1000, output_tokens: 100, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } };
    }
    const step = params.messages.filter((m) => m.role === 'assistant').length;
    // 「E-1003 を承認して」は 1 回目にもあるので、120 行の表(C10)は承認の操作の上限で見分ける。
    const large = JSON.stringify(params.tools).includes('up to 10 in one call');
    const steps = (large && ORACLE[`${first}\u0000large`]) || ORACLE[first];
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
writeFileSync(`/tmp/agent-eval-custom-${mode}.json`, JSON.stringify(json, null, 1));
console.log('summary', JSON.stringify(json.summary));
for (const r of json.results) {
  const line = `${r.model} ${r.caseId} ${r.status} ${r.check?.detail ?? ''} ${r.error ?? ''}`;
  if (mode === 'noop' ? r.status === 'pass' : r.status !== 'pass') console.log(mode === 'noop' ? 'PASS-ON-NOOP' : 'NOT-PASS', line.slice(0, 600));
}
console.log('missing oracle', await page.evaluate(() => window.__oracleMissing));
for (const l of await page.evaluate(() => window.__oracleLog)) console.log('TOOL-ERR', l.first, l.step, JSON.stringify(l.r).slice(0, 400));
console.log('defs', Object.keys(json.definitions), JSON.stringify(json.definitions).length);
console.log('errors', errors.slice(0, 20));
await page.screenshot({ path: `/tmp/agent-eval-custom-${mode}.png`, fullPage: false });
await browser.close();