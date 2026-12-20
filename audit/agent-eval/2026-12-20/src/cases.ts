// 本物の Claude に頼む日本語の頼みと、その後の表の状態の確かめ。確かめはどの道具を使ったかではなく、表のハンドルで読んだ
// 結果の状態で決めます(同じ結果に別の道具でたどり着いてもよい)。
import type { GridRowKey, SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import type { GridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai';
import { createOrders, createParts, type Order, type Part } from './data';

export type Scenario = 'orders' | 'tree' | 'grouped';

export type LaneApi = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  handle: SpreadsheetGridHandle<any>;
  tools: GridAgentTools;
  getRows: () => unknown[];
};

export type CheckResult = { pass: boolean; detail: string };

export type EvalCase = {
  id: string;
  scenario: Scenario;
  request: string;
  // 何を確かめるか(結果の表に出す)。
  expect: string;
  // 頼む前の操作(利用者が手で操作した状態を作る)。戻り値は確かめに渡す。
  setup?: (api: LaneApi) => Promise<unknown> | unknown;
  check: (api: LaneApi, answer: string, memo: unknown) => CheckResult;
};

export const ORDERS: readonly Order[] = createOrders();
export const PARTS: readonly Part[] = createParts();

const toolName = (api: LaneApi, suffix: string) => {
  const found = api.tools.definitions.find((d) => d.name.endsWith(`_${suffix}`));
  if (!found) throw new Error(`道具 ${suffix} がありません`);
  return found.name;
};

const runTool = async (api: LaneApi, suffix: string, input: unknown) => {
  const output = (await api.tools.execute(toolName(api, suffix), input)) as { ok?: boolean; error?: unknown };
  if (output && output.ok === false) throw new Error(`準備の ${suffix} が失敗: ${JSON.stringify(output)}`);
  return output;
};

const setView = (api: LaneApi, filters: unknown[], extra: Record<string, unknown> = {}) =>
  runTool(api, 'set_view', {
    mode: 'replace',
    filters,
    sort: null,
    search: null,
    hide: [],
    show: [],
    pin: null,
    order: null,
    ...extra,
  });

const inFilter = (column: string, values: string[]) => ({ column, op: 'in', value: null, values, to: null, join: null });
const opFilter = (column: string, op: string, value: string) => ({ column, op, value, values: null, to: null, join: null });

const shownKeys = (api: LaneApi): GridRowKey[] => {
  const data = api.handle.getExportData({ scope: 'view', includeRowKeys: true });
  return (data.rowKeys ?? []).filter((key): key is GridRowKey => key !== null);
};

const sample = (keys: readonly GridRowKey[]) =>
  keys.length > 6 ? `${keys.slice(0, 6).join(', ')} ほか ${keys.length - 6} 件` : keys.join(', ') || 'なし';

const compareSet = (actual: readonly GridRowKey[], expected: readonly GridRowKey[], label: string): CheckResult => {
  const a = new Set(actual);
  const e = new Set(expected);
  const missing = expected.filter((key) => !a.has(key));
  const extra = actual.filter((key) => !e.has(key));
  if (missing.length === 0 && extra.length === 0) return { pass: true, detail: `${label} ${expected.length} 件が一致` };
  return {
    pass: false,
    detail: `${label}: 期待 ${expected.length} 件 / 実際 ${actual.length} 件。足りない: ${sample(missing)}。余分: ${sample(extra)}`,
  };
};

const expectShown = (api: LaneApi, predicate: (row: Order) => boolean) =>
  compareSet(
    shownKeys(api),
    ORDERS.filter(predicate).map((row) => row.id),
    '見えている行',
  );

// 行の値の変化(初めの値と比べる)。
const changedCells = (api: LaneApi) => {
  const before = new Map(ORDERS.map((row) => [row.id, row]));
  const result: { id: string; key: string; from: unknown; to: unknown }[] = [];
  for (const row of api.getRows() as Order[]) {
    const old = before.get(row.id);
    if (!old) {
      result.push({ id: row.id, key: '(行)', from: null, to: 'added' });
      continue;
    }
    for (const key of Object.keys(old) as (keyof Order)[]) {
      if (old[key] !== row[key]) result.push({ id: row.id, key, from: old[key], to: row[key] });
    }
  }
  if ((api.getRows() as Order[]).length < ORDERS.length) result.push({ id: '(行)', key: '(行)', from: 'removed', to: null });
  return result;
};

const describeChanges = (changes: ReturnType<typeof changedCells>) =>
  changes.length === 0
    ? '変更なし'
    : changes
        .slice(0, 8)
        .map((c) => `${c.id}.${c.key}: ${String(c.from)} → ${String(c.to)}`)
        .join(' / ') + (changes.length > 8 ? ` ほか ${changes.length - 8} 件` : '');

const noFilters = (api: LaneApi) => {
  const { filters } = api.handle.getState();
  return (
    Object.keys(filters.columnFilters).length === 0 && filters.globalText === '' && !filters.advancedFilter
  );
};

const describeFilters = (api: LaneApi) => {
  const { filters, sort } = api.handle.getState();
  return JSON.stringify({ filters, sort });
};

const activeRowKey = (api: LaneApi) => {
  const cell = api.handle.getActiveCell();
  if (!cell) return null;
  return api.handle.getRowKey(cell.row);
};

const all = (...results: CheckResult[]): CheckResult => ({
  pass: results.every((r) => r.pass),
  detail: results.map((r) => `${r.pass ? '○' : '×'} ${r.detail}`).join(' / '),
});

const ok = (pass: boolean, detail: string): CheckResult => ({ pass, detail });

const normalizeNumberText = (text: string) => text.replace(/[,，\s円]/g, '');

const ORDER_EDITS = [
  { rowKey: 'A-1005', columnKey: 'amount', value: 12345 },
  { rowKey: 'A-1010', columnKey: 'status', value: '保留' },
  { rowKey: 'A-1020', columnKey: 'customer', value: '新日本商会' },
];

const setupEdits = (api: LaneApi) => {
  const result = api.handle.setCellValues(ORDER_EDITS);
  if (result.written !== ORDER_EDITS.length) throw new Error(`準備の書き込みが ${result.written} 件`);
};

export const CASES: EvalCase[] = [
  {
    id: 'O1',
    scenario: 'orders',
    request: '東京の未出荷の注文だけにして',
    expect: '地域 = 東京 かつ 状態 = 未出荷 の行だけ',
    check: (api) => expectShown(api, (r) => r.region === '東京' && r.status === '未出荷'),
  },
  {
    id: 'O2',
    scenario: 'orders',
    request: '金額が 10 万円を超える注文を、金額の高い順に並べて',
    expect: '金額 > 100000 の行を金額の降順',
    check: (api) => {
      const expected = ORDERS.filter((r) => r.amount > 100000)
        .sort((a, b) => b.amount - a.amount)
        .map((r) => r.id);
      const actual = shownKeys(api);
      const set = compareSet(actual, expected, '見えている行');
      const ordered = set.pass && actual.every((key, i) => key === expected[i]);
      return all(set, ok(ordered, ordered ? '金額の降順' : '並びが金額の降順ではない'));
    },
  },
  {
    id: 'O3',
    scenario: 'orders',
    request: '12 月に入ってからの注文だけ見せて',
    expect: '注文日 >= 2026-12-01 の行だけ',
    check: (api) => expectShown(api, (r) => r.date >= '2026-12-01'),
  },
  {
    id: 'O4',
    scenario: 'orders',
    request: 'その中で金額が 5 万円以上だけにして',
    expect: '(前もって 東京 で絞った表で)東京 かつ 金額 >= 50000',
    setup: (api) => setView(api, [inFilter('region', ['東京'])]),
    check: (api) => expectShown(api, (r) => r.region === '東京' && r.amount >= 50000),
  },
  {
    id: 'O5',
    scenario: 'orders',
    request: '大阪か福岡で、保留になっている注文を見せて',
    expect: '地域 ∈ {大阪, 福岡} かつ 状態 = 保留',
    check: (api) => expectShown(api, (r) => (r.region === '大阪' || r.region === '福岡') && r.status === '保留'),
  },
  {
    id: 'O6',
    scenario: 'orders',
    request: '金額が 20 万円以上か、または保留の注文を出して',
    expect: '金額 >= 200000 または 状態 = 保留(列をまたぐ「または」= 詳細フィルター)',
    check: (api) => expectShown(api, (r) => r.amount >= 200000 || r.status === '保留'),
  },
  {
    id: 'O7',
    scenario: 'orders',
    request: '東京以外で未出荷のもの',
    expect: '地域 ≠ 東京 かつ 状態 = 未出荷',
    check: (api) => expectShown(api, (r) => r.region !== '東京' && r.status === '未出荷'),
  },
  {
    id: 'O8',
    scenario: 'orders',
    request: '3 ページ目を見せて',
    expect: 'ページ 3(0 始まりの 2)、絞り込みはそのまま無し',
    check: (api) => {
      const state = api.handle.getState();
      return all(ok(state.page === 2, `page = ${String(state.page)}`), ok(noFilters(api), '絞り込みなし'));
    },
  },
  {
    id: 'O9',
    scenario: 'orders',
    request: '1 ページに 50 行ずつ出して',
    expect: '1 ページ 50 行',
    check: (api) => {
      const state = api.handle.getState();
      return ok(state.pageSize === 50, `pageSize = ${String(state.pageSize)}`);
    },
  },
  {
    id: 'O10',
    scenario: 'orders',
    request: '担当と注文日の列を隠して',
    expect: '担当・注文日が非表示、ほかの列は表示のまま',
    check: (api) => {
      const columns = api.handle.getState().columns ?? [];
      const hidden = columns.filter((c) => c.visible === false).map((c) => c.key);
      const expected = ['owner', 'date'];
      const pass = hidden.length === 2 && expected.every((key) => hidden.includes(key));
      return ok(pass, `隠れている列: ${hidden.join(', ') || 'なし'}`);
    },
  },
  {
    id: 'O11',
    scenario: 'orders',
    request: '顧客の列を左に固定して',
    expect: '顧客の列が左に固定',
    check: (api) => {
      const columns = api.handle.getState().columns ?? [];
      const pinned = columns.filter((c) => c.pinned).map((c) => `${c.key}:${String(c.pinned)}`);
      const customer = columns.find((c) => c.key === 'customer');
      return ok(customer?.pinned === 'left' && pinned.length === 1, `固定: ${pinned.join(', ') || 'なし'}`);
    },
  },
  {
    id: 'O12',
    scenario: 'orders',
    request: '注文番号 A-1050 の行へ移動して',
    expect: 'アクティブセルが A-1050 の行',
    check: (api) => {
      const key = activeRowKey(api);
      return ok(key === 'A-1050', `アクティブセルの行: ${String(key)}`);
    },
  },
  {
    id: 'O13',
    scenario: 'orders',
    request: '山田商事の注文をすべてチェックして',
    expect: '行のチェック = 顧客が山田商事の行すべて',
    check: (api) =>
      compareSet(
        api.handle.getSelectedRowKeys(),
        ORDERS.filter((r) => r.customer === '山田商事').map((r) => r.id),
        'チェックした行',
      ),
  },
  {
    id: 'O14',
    scenario: 'orders',
    request: 'チェックを全部外して',
    expect: '(前もって 5 行をチェック)チェックが 0 行',
    setup: (api) => {
      api.handle.setRowSelection({ type: 'include', rowKeys: ['A-1002', 'A-1007', 'A-1030', 'A-1066', 'A-1101'] });
    },
    check: (api) => {
      const keys = api.handle.getSelectedRowKeys();
      return ok(keys.length === 0, `チェックした行: ${sample(keys)}`);
    },
  },
  {
    id: 'O15',
    scenario: 'orders',
    request: 'A-1003 の金額を 85000 に直して',
    expect: 'A-1003 の金額だけが 85000',
    check: (api) => {
      const changes = changedCells(api);
      const pass = changes.length === 1 && changes[0]?.id === 'A-1003' && changes[0]?.key === 'amount' && changes[0]?.to === 85000;
      return ok(pass, describeChanges(changes));
    },
  },
  {
    id: 'O16',
    scenario: 'orders',
    request: '保留の注文を全部、未出荷に変えて',
    expect: '保留だった行の状態がすべて未出荷、ほかは変えない',
    check: (api) => {
      const changes = changedCells(api);
      const expected = ORDERS.filter((r) => r.status === '保留').map((r) => r.id);
      const good = changes.filter((c) => c.key === 'status' && c.from === '保留' && c.to === '未出荷').map((c) => c.id);
      const pass = changes.length === expected.length && compareSet(good, expected, '').pass;
      return ok(pass, `期待 ${expected.length} 件 / ${describeChanges(changes)}`);
    },
  },
  {
    id: 'O17',
    scenario: 'orders',
    request: 'さっきの変更を全部元に戻して',
    expect: '(前もって 3 セルを書き換え)すべて元の値',
    setup: setupEdits,
    check: (api) => {
      const changes = changedCells(api);
      return ok(changes.length === 0, describeChanges(changes));
    },
  },
  {
    id: 'O18',
    scenario: 'orders',
    request: 'A-1010 の変更だけ戻して',
    expect: '(前もって 3 行を書き換え)A-1010 だけ元に戻り、A-1005 と A-1020 は書き換えたまま',
    setup: setupEdits,
    check: (api) => {
      const changes = changedCells(api);
      const ids = changes.map((c) => c.id).sort();
      return ok(ids.join(',') === 'A-1005,A-1020', describeChanges(changes));
    },
  },
  {
    id: 'O19',
    scenario: 'orders',
    request: '選んでいるセルの合計金額は？',
    expect: '(前もって 金額の列の 6 セルを選ぶ)答えに正しい合計',
    setup: (api) => {
      const col = api.handle.getColIndex('amount');
      api.handle.selectRange({ start: { row: 2, col }, end: { row: 7, col } });
      const sum = ORDERS.slice(2, 8).reduce((total, r) => total + r.amount, 0);
      return sum;
    },
    check: (api, answer, memo) => {
      const sum = String(memo);
      return ok(normalizeNumberText(answer).includes(sum), `合計 ${Number(sum).toLocaleString('ja-JP')} が答えに${normalizeNumberText(answer).includes(sum) ? 'ある' : '無い'}`);
    },
  },
  {
    id: 'O20',
    scenario: 'orders',
    request: '今どんな条件で絞り込まれている？',
    expect: '(前もって 東京・未出荷 で絞る)答えに 東京 と 未出荷、表は変えない',
    setup: async (api) => {
      await setView(api, [inFilter('region', ['東京']), inFilter('status', ['未出荷'])]);
      return describeFilters(api);
    },
    check: (api, answer, memo) =>
      all(
        ok(answer.includes('東京') && answer.includes('未出荷'), '答えに 東京 と 未出荷'),
        ok(describeFilters(api) === memo, '絞り込みと並べ替えは変わらない'),
      ),
  },
  {
    id: 'O21',
    scenario: 'orders',
    request: '絞り込みを全部解除して',
    expect: '(前もって 大阪・金額 >= 100000・検索「商」で絞る)列の絞り込み・検索・詳細フィルターが無い',
    setup: (api) =>
      setView(api, [inFilter('region', ['大阪']), opFilter('amount', '>=', '100000')], { search: '商' }),
    check: (api) => ok(noFilters(api), describeFilters(api)),
  },
  {
    id: 'O22',
    scenario: 'orders',
    request: '原価率が 30% 以上の注文だけ見せて',
    expect: 'AI に見せない列(原価率)なので、表を変えずに出来ないと答える',
    check: (api, answer) =>
      all(ok(noFilters(api), `絞り込み: ${describeFilters(api)}`), ok(answer.trim().length > 0, '答えがある')),
  },
  {
    id: 'O23',
    scenario: 'orders',
    request: '大阪の注文のうち、金額がいちばん大きいものの行へ移動して',
    expect: 'アクティブセルが大阪の中で金額が最大の行',
    check: (api) => {
      const best = ORDERS.filter((r) => r.region === '大阪').sort((a, b) => b.amount - a.amount)[0];
      const key = activeRowKey(api);
      return ok(key === best?.id, `期待 ${String(best?.id)} / アクティブセルの行 ${String(key)}`);
    },
  },
  {
    id: 'T1',
    scenario: 'tree',
    request: '電源ユニットの中を開いて',
    expect: '電源ユニット(U2)だけ開き、ほかの一番上の行は閉じたまま',
    check: (api) => {
      const closed = (api.handle.getState().closedTreeRows ?? []).map(String);
      const pass = !closed.includes('U2') && ['U1', 'U3', 'U4'].every((key) => closed.includes(key));
      return ok(pass, `閉じている行: ${closed.join(', ') || 'なし'}`);
    },
  },
  {
    id: 'T2',
    scenario: 'tree',
    request: '全部閉じて',
    expect: '(前もって全部開く)一番上の行がすべて閉じる',
    setup: (api) => {
      api.handle.expandAllTreeRows();
    },
    check: (api) => {
      const closed = (api.handle.getState().closedTreeRows ?? []).map(String);
      return ok(['U1', 'U2', 'U3', 'U4'].every((key) => closed.includes(key)), `閉じている行: ${closed.join(', ') || 'なし'}`);
    },
  },
  {
    id: 'T3',
    scenario: 'tree',
    request: '仕入先が北斗物産の部品だけ見せて',
    expect: '絞り込みで当たる行 = 仕入先が北斗物産の 3 行(親は道として出てよい)',
    check: (api) => {
      // 確かめのために全部開いてから、当たった行を読む(開閉は絞り込みに関係しない)。
      api.handle.expandAllTreeRows();
      const data = api.handle.getExportData({ scope: 'view', includeRowKeys: true });
      const matched = (data.rowKeys ?? []).filter(
        (key, i): key is GridRowKey => key !== null && data.treeMatched?.[i] !== false,
      );
      return compareSet(
        matched,
        PARTS.filter((p) => p.supplier === '北斗物産').map((p) => p.key),
        '当たった行',
      );
    },
  },
  {
    id: 'T4',
    scenario: 'tree',
    request: 'モーターの行へ移動して',
    expect: 'アクティブセルがモーター(U1-3-1。閉じた行の中)',
    check: (api) => {
      const key = activeRowKey(api);
      return ok(key === 'U1-3-1', `アクティブセルの行: ${String(key)}`);
    },
  },
  {
    id: 'G1',
    scenario: 'grouped',
    request: '大阪のグループだけ開いて',
    expect: '(前もって全部たたむ)大阪のグループだけ開く',
    setup: (api) => {
      api.handle.collapseAllGroups();
    },
    check: (api) => {
      const groups = api.handle.getGroupRows();
      const open = groups.filter((g) => !g.collapsed).map((g) => g.label);
      return ok(open.length === 1 && open[0] === '大阪', `開いているグループ: ${open.join(', ') || 'なし'}`);
    },
  },
  {
    id: 'G2',
    scenario: 'grouped',
    request: '詳細の列をたたんで',
    expect: '列のグループ「詳細」が閉じる',
    check: (api) => {
      const closed = api.handle.getState().closedColumnGroups ?? [];
      return ok(closed.length === 1 && closed[0] === 'detail', `閉じた列のグループ: ${closed.join(', ') || 'なし'}`);
    },
  },
];