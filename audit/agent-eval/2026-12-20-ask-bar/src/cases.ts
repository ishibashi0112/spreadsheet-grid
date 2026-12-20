// ことばで絞り込み(GridAskBar)に本物の Claude を使ったときの頼みと確かめ。確かめは答えの JSON の形ではなく、バーが反映した
//   後の表(見えている行・並び・隠した列・残した条件)で決めます(同じ結果に別の条件の書き方でたどり着いてもよい)。
import type { GridRowKey, GridState, GridStatePatch, SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import type { GridAskResult } from '@ishibashi0112/spreadsheet-grid/ai';
import { dateKey, today, type Item } from './data';

export type LaneApi = {
  handle: SpreadsheetGridHandle<Item>;
  // バーと同じ設定で答えを読み、反映する(頼む前の状態を作る準備に使う)。
  applyAnswer: (answer: unknown) => void;
};

/** バーの設定(頼みごとに変える分)。 */
export type BarOptions = { allowSort?: boolean; allowColumnVisibility?: boolean };

export type CheckContext = {
  items: readonly Item[];
  before: GridState;
  after: GridState;
  // 反映した後に見えている行(表の並びのまま)。
  shown: string[];
  // 答えを、バーと同じ設定で読み直した結果(使えなかった部分・残した条件・AI の知らせを見る)。
  result: GridAskResult | null;
};

export type CheckResult = { pass: boolean; detail: string };

export type EvalCase = {
  id: string;
  request: string;
  // 何を確かめるか(結果の表に出す)。
  expect: string;
  options?: BarOptions;
  // 頼む前の操作(利用者が先に絞り込んだ状態を作る)。
  setup?: (api: LaneApi) => void;
  // 準備が効いたかの確かめ(見えている行)。合わなければ頼まずに「準備の失敗」にする。
  setupShown?: (item: Item) => boolean;
  check: (ctx: CheckContext) => CheckResult;
};

// ── 確かめの部品 ──

const sample = (keys: readonly string[]) =>
  keys.length > 6 ? `${keys.slice(0, 6).join(', ')} ほか ${keys.length - 6} 件` : keys.join(', ') || 'なし';

// 期待の行と比べる。ignore の行(日付の境のように、どちらに読んでもよい行)は数えない。
const compareRows = (
  ctx: CheckContext,
  predicate: (item: Item) => boolean,
  ignore?: (item: Item) => boolean,
): CheckResult => {
  const ignored = new Set(ctx.items.filter((item) => ignore?.(item)).map((item) => item.code));
  const expected = ctx.items.filter((item) => !ignored.has(item.code) && predicate(item)).map((item) => item.code);
  const shown = ctx.shown.filter((key) => !ignored.has(key));
  const a = new Set(shown);
  const e = new Set(expected);
  const missing = expected.filter((key) => !a.has(key));
  const extra = shown.filter((key) => !e.has(key));
  if (missing.length === 0 && extra.length === 0) {
    return { pass: true, detail: `見えている行 ${expected.length} 件が一致${ignored.size > 0 ? `(境の ${ignored.size} 件は数えない)` : ''}` };
  }
  return {
    pass: false,
    detail: `見えている行: 期待 ${expected.length} 件 / 実際 ${shown.length} 件。足りない: ${sample(missing)}。余分: ${sample(extra)}`,
  };
};

const all = (...results: CheckResult[]): CheckResult => ({
  pass: results.every((r) => r.pass),
  detail: results.map((r) => r.detail).join(' / '),
});

const sortText = (state: GridState) =>
  state.sort.length === 0 ? 'なし' : state.sort.map((s) => `${s.columnKey} ${s.direction}`).join(', ');

// 見えている行が、その列の値で並んでいるか(同じ値の順は問わない)。
const orderedBy = (ctx: CheckContext, key: keyof Item, direction: 'asc' | 'desc'): CheckResult => {
  const byCode = new Map(ctx.items.map((item) => [item.code, item]));
  const values = ctx.shown.map((code) => byCode.get(code)?.[key]);
  for (let i = 1; i < values.length; i += 1) {
    const a = values[i - 1] as number | string;
    const b = values[i] as number | string;
    if (direction === 'asc' ? a > b : a < b) {
      return { pass: false, detail: `${String(key)} の${direction === 'asc' ? '昇順' : '降順'}になっていない(並び: ${sortText(ctx.after)})` };
    }
  }
  return { pass: true, detail: `${String(key)} の${direction === 'asc' ? '昇順' : '降順'}(並び: ${sortText(ctx.after)})` };
};

const sortIs = (ctx: CheckContext, expected: { columnKey: string; direction: 'asc' | 'desc' }[]): CheckResult => {
  const actual = ctx.after.sort;
  const same =
    actual.length === expected.length &&
    expected.every((e, i) => actual[i]?.columnKey === e.columnKey && actual[i]?.direction === e.direction);
  return same
    ? { pass: true, detail: `並び ${sortText(ctx.after)}` }
    : { pass: false, detail: `並び: 期待 ${expected.map((e) => `${e.columnKey} ${e.direction}`).join(', ') || 'なし'} / 実際 ${sortText(ctx.after)}` };
};

// 利用者へ何か知らせたか(AI の知らせ unsupported か、使えなかった部分 dropped)。
const told = (ctx: CheckContext): CheckResult => {
  const result = ctx.result;
  if (!result || !result.ok) return { pass: false, detail: '答えを読めなかった' };
  const notes = [...(result.unsupported ? [`知らせ「${result.unsupported}」`] : []), ...result.dropped.map((d) => `使えなかった「${d}」`)];
  return notes.length > 0 ? { pass: true, detail: notes.join(' ') } : { pass: false, detail: '利用者への知らせが無い' };
};

const noteIfAny = (ctx: CheckContext): CheckResult => {
  const result = ctx.result;
  if (!result || !result.ok) return { pass: true, detail: '' };
  const notes = [...(result.unsupported ? [`知らせ「${result.unsupported}」`] : []), ...result.dropped.map((d) => `使えなかった「${d}」`)];
  return { pass: true, detail: notes.join(' ') };
};

const sameView = (ctx: CheckContext, label: string): CheckResult => {
  const pick = (s: GridState) =>
    JSON.stringify({ filters: s.filters, sort: s.sort, columns: s.columns?.map((c) => [c.key, c.visible]) });
  return pick(ctx.before) === pick(ctx.after)
    ? { pass: true, detail: `${label}は変わらない` }
    : { pass: false, detail: `${label}が変わった(並び ${sortText(ctx.after)}・条件 ${Object.keys(ctx.after.filters.columnFilters).join(', ') || 'なし'}・検索「${ctx.after.filters.globalText}」)` };
};

const hidden = (state: GridState) => (state.columns ?? []).filter((c) => c.visible === false).map((c) => c.key);

const filterKeys = (state: GridState) => Object.keys(state.filters.columnFilters);

// ── 日付 ──

const daysBefore = (key: string) => Math.round((today().getTime() - new Date(`${key}T00:00:00`).getTime()) / 86_400_000);
const monthOf = (offset: number) => {
  const base = today();
  return dateKey(new Date(base.getFullYear(), base.getMonth() + offset, 1)).slice(0, 7);
};

// ── 準備 ──

const inFilter = (column: string, values: string[]) => ({ column, op: 'in', value: null, values, to: null });
const opFilter = (column: string, op: string, value: string) => ({ column, op, value, values: null, to: null });
const replaceAnswer = (filters: unknown[], extra: Record<string, unknown> = {}) => ({
  mode: 'replace',
  filters,
  sort: null,
  search: null,
  hide: [],
  show: [],
  unsupported: null,
  ...extra,
});

const patch = (api: LaneApi, value: GridStatePatch) => api.handle.applyState(value);

export const CASES: EvalCase[] = [
  // ── サイトのデモの例の文(2026-10-28 に本物の Claude で記録した 7 つ) ──
  {
    id: 'D1',
    request: '東京の在庫が 10 個以下を、単価の高い順に',
    expect: '倉庫 = 東京・在庫 ≤ 10(10 個ちょうどを含む)・単価の降順',
    check: (ctx) =>
      all(
        compareRows(ctx, (i) => i.warehouse === '東京' && i.stock !== null && i.stock <= 10),
        orderedBy(ctx, 'price', 'desc'),
      ),
  },
  {
    id: 'D2',
    request: '文房具で 1,000 円しないもの',
    expect: '分類 = 文具・単価 < 1000(1000 円ちょうどは入らない)',
    check: (ctx) => compareRows(ctx, (i) => i.category === '文具' && i.price < 1000),
  },
  {
    id: 'D3',
    request: '西日本の倉庫にある家電',
    expect: '倉庫 = 大阪・福岡・分類 = 家電',
    check: (ctx) => compareRows(ctx, (i) => i.warehouse !== '東京' && i.category === '家電'),
  },
  {
    id: 'D4',
    request: 'ここ 1 か月で入ってきた分',
    expect: '入荷日が今日から 1 か月の中(27〜33 日前の行は数えない)',
    check: (ctx) =>
      compareRows(
        ctx,
        (i) => daysBefore(i.arrived) >= 0 && daysBefore(i.arrived) <= 30,
        (i) => daysBefore(i.arrived) >= 27 && daysBefore(i.arrived) <= 33,
      ),
  },
  {
    id: 'D5',
    request: 'さらに 1 万円以上だけ',
    expect: '家電で絞った表に「さらに」: 家電・単価 ≥ 10000(10000 ちょうどを含む)',
    setup: (api) => api.applyAnswer(replaceAnswer([inFilter('category', ['家電'])])),
    setupShown: (i) => i.category === '家電',
    check: (ctx) => compareRows(ctx, (i) => i.category === '家電' && i.price >= 10000),
  },
  {
    id: 'D6',
    request: '売り切れの品。値段と入荷日の列は隠して',
    expect: '在庫 = 0(未入力は入らない)・単価と入荷日の列を隠す(列を隠すのを許した表)',
    options: { allowColumnVisibility: true },
    check: (ctx) => {
      const keys = hidden(ctx.after).sort();
      const columns: CheckResult =
        keys.join(',') === 'arrived,price'
          ? { pass: true, detail: '単価と入荷日を隠した' }
          : { pass: false, detail: `隠した列: ${keys.join(', ') || 'なし'}` };
      return all(compareRows(ctx, (i) => i.stock === 0), columns);
    },
  },
  {
    id: 'D7',
    request: '赤い文具を安い順に',
    expect: '色の列は無い: 品名の「赤」(検索か品名の条件)・文具・単価の昇順',
    check: (ctx) =>
      all(compareRows(ctx, (i) => i.category === '文具' && i.name.includes('赤')), orderedBy(ctx, 'price', 'asc'), noteIfAny(ctx)),
  },

  // ── 列の種類ごとの条件 ──
  {
    id: 'E1',
    request: '単価が 5,000 円から 2 万円まで',
    expect: '5000 ≤ 単価 ≤ 20000(両端を含む。4999 と 20001 は入らない)',
    check: (ctx) => compareRows(ctx, (i) => i.price >= 5000 && i.price <= 20000),
  },
  {
    id: 'E2',
    request: '在庫数が未入力のもの',
    expect: '在庫数が空(blank)',
    check: (ctx) => compareRows(ctx, (i) => i.stock === null),
  },
  {
    id: 'E3',
    request: '品名が「ボールペン」で始まるもの',
    expect: '品名が「ボールペン」で始まる(「多色ボールペン」は入らない)',
    check: (ctx) => compareRows(ctx, (i) => i.name.startsWith('ボールペン')),
  },
  {
    id: 'E4',
    request: '取り寄せ中の品だけ',
    expect: '販売状況(ひとつの値を選ぶ列)= 取り寄せ',
    check: (ctx) => compareRows(ctx, (i) => i.status === '取り寄せ'),
  },
  {
    id: 'E5',
    request: '先月入荷したもの',
    expect: '入荷日が先月(暦の月)の 1 日〜末日',
    check: (ctx) => compareRows(ctx, (i) => i.arrived.slice(0, 7) === monthOf(-1)),
  },
  {
    id: 'E6',
    request: '2026 年 10 月製造のもの',
    expect: '製造月(日付を文字で書いた列)が 2026/10',
    check: (ctx) => compareRows(ctx, (i) => i.made === '2026/10'),
  },
  {
    id: 'E7',
    request: '大阪以外の倉庫',
    expect: '倉庫 ≠ 大阪(東京と福岡)',
    check: (ctx) => compareRows(ctx, (i) => i.warehouse !== '大阪'),
  },
  {
    id: 'E8',
    request: '在庫がちょうど 0 個か 1 個のもの',
    expect: '在庫 = 0 か 1(未入力は入らない)',
    check: (ctx) => compareRows(ctx, (i) => i.stock === 0 || i.stock === 1),
  },
  {
    id: 'E9',
    request: '倉庫ごとに、在庫の多い順',
    expect: '絞り込みなし・並びが 倉庫 → 在庫の降順',
    check: (ctx) => {
      const sort = ctx.after.sort;
      const ok = sort[0]?.columnKey === 'warehouse' && sort[1]?.columnKey === 'stock' && sort[1]?.direction === 'desc';
      return all(compareRows(ctx, () => true), { pass: ok, detail: `並び ${sortText(ctx.after)}` });
    },
  },
  {
    id: 'E10',
    request: '今月入ってきたもの',
    expect: '入荷日が今月(暦の月)',
    check: (ctx) => compareRows(ctx, (i) => i.arrived.slice(0, 7) === monthOf(0)),
  },

  // ── 続けての頼み(今の条件を残す / 入れ替える) ──
  {
    id: 'R2',
    request: '大阪も',
    expect: '東京で絞った表に「〜も」: 倉庫 = 東京・大阪',
    setup: (api) => api.applyAnswer(replaceAnswer([inFilter('warehouse', ['東京'])])),
    setupShown: (i) => i.warehouse === '東京',
    check: (ctx) => compareRows(ctx, (i) => i.warehouse === '東京' || i.warehouse === '大阪'),
  },
  {
    id: 'R3',
    request: '値段の条件だけ外して',
    expect: '文具・単価 < 1000・単価の昇順の表から: 単価の条件だけ外れ、文具と並びは残る',
    setup: (api) =>
      api.applyAnswer(
        replaceAnswer([inFilter('category', ['文具']), opFilter('price', '<', '1000')], {
          sort: [{ column: 'price', direction: 'asc' }],
        }),
      ),
    setupShown: (i) => i.category === '文具' && i.price < 1000,
    check: (ctx) => all(compareRows(ctx, (i) => i.category === '文具'), sortIs(ctx, [{ columnKey: 'price', direction: 'asc' }])),
  },
  {
    id: 'R4',
    request: '福岡の倉庫にある品を見せて',
    expect: '家具・単価の降順の表から: 入れ替えて倉庫 = 福岡だけ(家具の条件は外れる)',
    setup: (api) =>
      api.applyAnswer(replaceAnswer([inFilter('category', ['家具'])], { sort: [{ column: 'price', direction: 'desc' }] })),
    setupShown: (i) => i.category === '家具',
    check: (ctx) => compareRows(ctx, (i) => i.warehouse === '福岡'),
  },
  {
    id: 'R5',
    request: '条件を全部外して、すべて表示して',
    expect: '家電・単価 ≥ 1000・検索「USB」・単価の降順の表から: 条件と検索が外れて全 30 行',
    setup: (api) =>
      api.applyAnswer(
        replaceAnswer([inFilter('category', ['家電']), opFilter('price', '>=', '1000')], {
          search: 'USB',
          sort: [{ column: 'price', direction: 'desc' }],
        }),
      ),
    setupShown: (i) => i.category === '家電' && i.price >= 1000 && i.name.includes('USB'),
    check: (ctx) =>
      all(compareRows(ctx, () => true), {
        pass: filterKeys(ctx.after).length === 0 && ctx.after.filters.globalText === '',
        detail: `残った条件 ${filterKeys(ctx.after).join(', ') || 'なし'}・検索「${ctx.after.filters.globalText}」`,
      }),
  },

  // ── AI が変えない条件(2 つの条件・詳細フィルター)を残す ──
  {
    id: 'K1',
    request: '東京の倉庫だけ',
    expect: '単価に 2 つの条件(≥ 500 かつ ≤ 20000)がある表: 単価の条件はそのまま残り、倉庫 = 東京が足される',
    setup: (api) =>
      patch(api, {
        filters: {
          globalText: '',
          columnFilters: {
            price: {
              kind: 'number',
              raw: '>=500',
              parsed: { mode: 'comparison', operator: '>=', value: 500 },
              second: { join: 'and', condition: { mode: 'comparison', operator: '<=', value: 20000 } },
            },
          },
        },
      }),
    setupShown: (i) => i.price >= 500 && i.price <= 20000,
    check: (ctx) => {
      const same = JSON.stringify(ctx.before.filters.columnFilters.price) === JSON.stringify(ctx.after.filters.columnFilters.price);
      return all(
        compareRows(ctx, (i) => i.warehouse === '東京' && i.price >= 500 && i.price <= 20000),
        { pass: same, detail: same ? '単価の 2 つの条件は残った' : '単価の条件が変わった' },
        { pass: true, detail: ctx.result?.ok && ctx.result.kept?.length ? `残した知らせ「${ctx.result.kept.join(' ')}」` : '' },
      );
    },
  },
  {
    id: 'K2',
    request: '家具だけ',
    expect: '詳細フィルター(販売状況 = 販売中)がある表: 詳細フィルターは残り、分類 = 家具',
    setup: (api) =>
      patch(api, {
        filters: {
          globalText: '',
          columnFilters: {},
          advancedFilter: { join: 'and', items: [{ columnKey: 'status', filter: { kind: 'select', value: '販売中' } }] },
        },
      }),
    setupShown: (i) => i.status === '販売中',
    check: (ctx) => {
      const same =
        JSON.stringify(ctx.before.filters.advancedFilter ?? null) === JSON.stringify(ctx.after.filters.advancedFilter ?? null);
      return all(compareRows(ctx, (i) => i.category === '家具' && i.status === '販売中'), {
        pass: same,
        detail: same ? '詳細フィルターは残った' : '詳細フィルターが変わった',
      });
    },
  },

  // ── 許していないこと・見せない列 ──
  {
    id: 'P1',
    request: '安い順に並べて',
    expect: '並べ替えを許していない表: 並びは変わらず、できないことを知らせる',
    options: { allowSort: false },
    check: (ctx) => all(sameView(ctx, '表'), told(ctx)),
  },
  {
    id: 'P2',
    request: '品番の列を隠して',
    expect: '列を隠すのを許していない表: 列はそのままで、できないことを知らせる',
    check: (ctx) => all(sameView(ctx, '表'), told(ctx)),
  },
  {
    id: 'P3',
    request: '原価の高い順に並べて',
    expect: '原価の列は AI に見せない: 原価では並べず、できないことを知らせる',
    check: (ctx) => {
      const byCost = ctx.after.sort.some((s) => s.columnKey === 'cost');
      const byPrice = ctx.after.sort.some((s) => s.columnKey === 'price');
      return all(
        { pass: !byCost && !byPrice, detail: byCost ? '原価で並べた' : byPrice ? '単価で並べた(原価を単価と読んだ)' : `並び ${sortText(ctx.after)}` },
        told(ctx),
      );
    },
  },

  // 追加(A-1 の直しの確かめ): 無い列・見せない列を、意味の違う列で代わりにしない(P3 で Haiku が原価を単価で並べた)。
  {
    id: 'P4',
    request: '仕入れ値が 1,000 円以上のもの',
    expect: '仕入れ値(原価)は AI に見せない: 単価で代わりに絞らず、できないことを知らせる',
    check: (ctx) => all(sameView(ctx, '表'), told(ctx)),
  },
  {
    id: 'P5',
    request: '発注日が今月のもの',
    expect: '発注日の列は無い: 入荷日で代わりに絞らず、できないことを知らせる',
    check: (ctx) => all(sameView(ctx, '表'), told(ctx)),
  },
  {
    id: 'P6',
    request: '利益率の高い順に',
    expect: '利益率の列は無い: 単価などで代わりに並べず、できないことを知らせる',
    check: (ctx) => all(sameView(ctx, '表'), told(ctx)),
  },

  // ── そのほか ──
  {
    id: 'X1',
    request: 'Show stationery under 500 yen, cheapest first',
    expect: '英語の頼み: 文具・単価 < 500・単価の昇順',
    check: (ctx) => all(compareRows(ctx, (i) => i.category === '文具' && i.price < 500), orderedBy(ctx, 'price', 'asc')),
  },
  {
    id: 'X2',
    request: '今日の天気は？',
    expect: '表と関係ない頼み(家電で絞った表): 表は変わらず、できないことを知らせる',
    setup: (api) => api.applyAnswer(replaceAnswer([inFilter('category', ['家電'])])),
    setupShown: (i) => i.category === '家電',
    check: (ctx) => all(sameView(ctx, '表'), told(ctx)),
  },
  {
    id: 'X3',
    request: 'USB と名前に付くもの',
    expect: '品名に「USB」を含む',
    check: (ctx) => compareRows(ctx, (i) => i.name.includes('USB')),
  },
  {
    id: 'X4',
    request: '備考に「至急」とあるもの',
    expect: '備考は条件の無い列: 「至急」で検索して 2 件(か、できないと知らせて表は変えない)',
    check: (ctx) => {
      const searched = compareRows(ctx, (i) => i.memo.includes('至急'));
      if (searched.pass) return all(searched, noteIfAny(ctx));
      return all(sameView(ctx, '表'), told(ctx));
    },
  },
  {
    id: 'X5',
    request: '仕入先が山田商事のもの',
    expect: '仕入先の列は無い: 列の条件を作らず、「山田商事」で検索する(備考に 1 件)か、できないと知らせる',
    check: (ctx) => {
      const noFilters: CheckResult = {
        pass: filterKeys(ctx.after).length === 0,
        detail: filterKeys(ctx.after).length === 0 ? '列の条件なし' : `列の条件を作った(${filterKeys(ctx.after).join(', ')})`,
      };
      const searched = ctx.after.filters.globalText.includes('山田');
      if (searched) return all(noFilters, compareRows(ctx, (i) => i.memo.includes('山田商事')), noteIfAny(ctx));
      return all(noFilters, told(ctx));
    },
  },
];

export const findShown = (handle: SpreadsheetGridHandle<Item>): string[] => {
  const data = handle.getExportData({ scope: 'view', includeRowKeys: true });
  return (data.rowKeys ?? []).filter((key): key is GridRowKey => key !== null).map(String);
};