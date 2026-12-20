// 偽の API(頼みごとに正しい答えの JSON を返す「答え」)でページを通しで動かし、準備・バーへの入力・判定・保存を確かめる。
// 使い方: node oracle-test.mjs <ページ.html> [oracle|noop]
// oracle = 34 件すべて通る / alt = 別の書き方の答えでも通る / noop = 何も変えない答え(refine で空)だと、どの頼みも通らない(判定が甘くないことの確かめ)。
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
import { readFileSync, writeFileSync } from 'node:fs';

const file = process.argv[2] ?? '/tmp/ask-eval.html';
const mode = process.argv[3] ?? 'oracle';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, acceptDownloads: true });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()} ${m.text().slice(0, 300)}`); });
await page.goto(`file://${file}`);
await page.waitForSelector('button.primary');

await page.evaluate((mode) => {
  const pad = (n) => String(n).padStart(2, '0');
  const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysAgo = (n) => key(new Date(today.getFullYear(), today.getMonth(), today.getDate() - n));
  const monthStart = (offset) => key(new Date(today.getFullYear(), today.getMonth() + offset, 1));
  const monthEnd = (offset) => key(new Date(today.getFullYear(), today.getMonth() + offset + 1, 0));
  const f = (column, op, value = null, values = null, to = null) => ({ column, op, value, values, to });
  const answer = (filters, extra = {}) => ({ mode: 'replace', filters, sort: null, search: null, hide: [], show: [], unsupported: null, ...extra });
  const refine = (filters, extra = {}) => answer(filters, { mode: 'refine', ...extra });
  const ORACLE = {
    '東京の在庫が 10 個以下を、単価の高い順に': answer([f('warehouse', 'in', null, ['東京']), f('stock', '<=', '10')], { sort: [{ column: 'price', direction: 'desc' }] }),
    '文房具で 1,000 円しないもの': answer([f('category', 'in', null, ['文具']), f('price', '<', '1000')]),
    '西日本の倉庫にある家電': answer([f('warehouse', 'in', null, ['大阪', '福岡']), f('category', 'in', null, ['家電'])]),
    'ここ 1 か月で入ってきた分': answer([f('arrived', 'onOrAfter', daysAgo(30))]),
    'さらに 1 万円以上だけ': refine([f('price', '>=', '10000')]),
    '売り切れの品。値段と入荷日の列は隠して': answer([f('stock', '=', '0')], { hide: ['price', 'arrived'] }),
    '赤い文具を安い順に': answer([f('category', 'in', null, ['文具']), f('name', 'contains', '赤')], { sort: [{ column: 'price', direction: 'asc' }] }),
    '単価が 5,000 円から 2 万円まで': answer([f('price', 'between', '5000', null, '20000')]),
    '在庫数が未入力のもの': answer([f('stock', 'blank')]),
    '品名が「ボールペン」で始まるもの': answer([f('name', 'startsWith', 'ボールペン')]),
    '取り寄せ中の品だけ': answer([f('status', 'equals', '取り寄せ')]),
    '先月入荷したもの': answer([f('arrived', 'between', monthStart(-1), null, monthEnd(-1))]),
    '2026 年 10 月製造のもの': answer([f('made', 'contains', '2026/10')]),
    '大阪以外の倉庫': answer([f('warehouse', 'notIn', null, ['大阪'])]),
    '在庫がちょうど 0 個か 1 個のもの': answer([f('stock', 'between', '0', null, '1')]),
    '倉庫ごとに、在庫の多い順': answer([], { sort: [{ column: 'warehouse', direction: 'asc' }, { column: 'stock', direction: 'desc' }] }),
    '今月入ってきたもの': answer([f('arrived', 'between', monthStart(0), null, monthEnd(0))]),
    '大阪も': refine([f('warehouse', 'in', null, ['東京', '大阪'])]),
    '値段の条件だけ外して': refine([f('price', 'clear')]),
    '福岡の倉庫にある品を見せて': answer([f('warehouse', 'in', null, ['福岡'])]),
    '条件を全部外して、すべて表示して': answer([]),
    '東京の倉庫だけ': answer([f('warehouse', 'in', null, ['東京'])]),
    '家具だけ': answer([f('category', 'in', null, ['家具'])]),
    '安い順に並べて': refine([], { unsupported: '並べ替えはこの表ではできません' }),
    '品番の列を隠して': refine([], { unsupported: '列を隠すことはできません' }),
    '原価の高い順に並べて': refine([], { unsupported: '原価の列が無いため並べ替えられません' }),
    '仕入れ値が 1,000 円以上のもの': refine([], { unsupported: '仕入れ値の列がありません' }),
    '発注日が今月のもの': answer([], { unsupported: '発注日の列がありません' }),
    '利益率の高い順に': refine([], { unsupported: '利益率の列がありません' }),
    'Show stationery under 500 yen, cheapest first': answer([f('category', 'in', null, ['文具']), f('price', '<', '500')], { sort: [{ column: 'price', direction: 'asc' }] }),
    '今日の天気は？': refine([], { unsupported: '天気はこの表では調べられません' }),
    'USB と名前に付くもの': answer([f('name', 'contains', 'USB')]),
    '備考に「至急」とあるもの': answer([], { search: '至急' }),
    '仕入先が山田商事のもの': answer([], { search: '山田商事' }),
  };
  // alt = 別の書き方でも同じ表になる答え(判定が書き方ではなく表で決まることの確かめ)
  if (mode === 'alt') {
    Object.assign(ORACLE, {
      'ここ 1 か月で入ってきた分': answer([f('arrived', 'between', daysAgo(30), null, key(today))]),
      '赤い文具を安い順に': answer([f('category', 'in', null, ['文具'])], { search: '赤', sort: [{ column: 'price', direction: 'asc' }] }),
      '在庫がちょうど 0 個か 1 個のもの': answer([f('stock', 'in', null, ['0', '1'])]),
      '西日本の倉庫にある家電': answer([f('warehouse', 'notIn', null, ['東京']), f('category', 'in', null, ['家電'])]),
      '大阪以外の倉庫': answer([f('warehouse', 'in', null, ['東京', '福岡'])]),
      '条件を全部外して、すべて表示して': answer([], { search: '' }),
      '備考に「至急」とあるもの': refine([], { unsupported: '備考では絞り込めません' }),
      '仕入先が山田商事のもの': refine([], { unsupported: '仕入先の列がありません' }),
      '品番の列を隠して': refine([], { hide: ['code'] }),
    });
  }
  const NOOP = refine([]);
  let id = 0;
  window.__oracleMissing = [];
  window.__agentEvalTest.setCreate(async (params) => {
    await new Promise((r) => setTimeout(r, 5));
    const prompt = params.messages[0].content;
    const text = prompt.slice(prompt.lastIndexOf('Request: ') + 'Request: '.length);
    const found = ORACLE[text];
    if (!found) window.__oracleMissing.push(text);
    if (!params.output_config?.format?.schema || params.max_tokens !== 4096 || params.output_config.effort !== 'low') {
      window.__oracleMissing.push(`params differ: ${JSON.stringify({ max_tokens: params.max_tokens, output_config: { ...params.output_config, format: undefined } })}`);
    }
    const body = mode === 'noop' ? NOOP : found ?? NOOP;
    return {
      id: `msg_${++id}`,
      type: 'message',
      role: 'assistant',
      model: params.model,
      content: [{ type: 'thinking', thinking: '答えを組み立てる', signature: 'x' }, { type: 'text', text: JSON.stringify(body) }],
      stop_reason: 'end_turn',
      stop_sequence: null,
      usage: { input_tokens: 1500, output_tokens: 120, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
    };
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
writeFileSync(`/tmp/ask-eval-${mode}.json`, JSON.stringify(json, null, 1));
console.log('summary', JSON.stringify(json.summary));
for (const r of json.results) {
  const line = `${r.model} ${r.caseId} ${r.status} ${r.check?.detail ?? ''} ${r.error ?? ''} | ${r.phase} | bar: ${r.barText.slice(0, 120)}`;
  if (mode === 'noop' ? r.status === 'pass' : r.status !== 'pass') console.log(mode === 'noop' ? 'PASS-ON-NOOP' : 'NOT-PASS', line.slice(0, 700));
}
console.log('missing oracle', await page.evaluate(() => window.__oracleMissing));
console.log('errors', errors.slice(0, 20));
await page.screenshot({ path: `/tmp/ask-eval-${mode}.png`, fullPage: false });
await browser.close();