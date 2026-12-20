// 本物の Claude に頼む日本語の頼み(メモの書き込みと行の追加・削除。PR #126)と、その後の表の状態の確かめ。確かめは
// どの道具を使ったかではなく、表のハンドル(getCellNotes ほか)と行で読んだ結果の状態で決めます。
// 前のページ(../2026-12-20)の頼みのうち 6 つも入れて、道具が増えても前の頼みの道具の選び方が変わらないかを見ます。
import type { GridCellNote, GridRowKey, SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import type { GridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai';
import { createOrders, createParts, type Order, type Part } from '../../2026-12-20/src/data';

// orders = 受注の表(すべての列を AI に見せる)/ secret = 同じ表で原価率を AI に見せない /
// grouped = 地域でまとめた受注の表(行は足せない)/ tree = 部品表の木(行を足す・消す・メモは使えない)。
export type Scenario = 'orders' | 'secret' | 'grouped' | 'tree';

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

// 初めから付いている利用者のメモ(受注の表)。
export const SEED_NOTES: readonly GridCellNote[] = [
  { rowKey: 'A-1005', columnKey: 'status', text: '顧客から納期の確認待ち' },
  { rowKey: 'A-1012', columnKey: 'customer', text: '請求先は本社(大阪)' },
  { rowKey: 'A-1040', columnKey: 'date', text: '先方の都合で日付を変更済み' },
];

// 新しい行のキーの始まり(createRow が A-2001 から順に付ける)。
export const NEW_ROW_ID_START = 2001;

const shownKeys = (api: LaneApi): GridRowKey[] => {
  const data = api.handle.getExportData({ scope: 'view', includeRowKeys: true });
  return (data.rowKeys ?? []).filter((key): key is GridRowKey => key !== null);
};

const sample = (keys: readonly unknown[]) =>
  keys.length > 6 ? `${keys.slice(0, 6).join(', ')} ほか ${keys.length - 6} 件` : keys.join(', ') || 'なし';

const compareSet = (actual: readonly GridRowKey[], expected: readonly GridRowKey[], label: string): CheckResult => {
  const a = new Set(actual);
  const e = new Set(expected);
  const missing = expected.filter((key) => !a.has(key));
  const extra = actual.filter((key) => !e.has(key));
  if (missing.length === 0 && extra.length === 0 && actual.length === expected.length) {
    return { pass: true, detail: `${label} ${expected.length} 件が一致` };
  }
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

type CellChange = { id: string; key: string; from: unknown; to: unknown };

// 行の変化(初めの行と比べる): 足した行・消した行・値の変わったセル。
const rowDiff = (api: LaneApi, base: readonly { id?: string; key?: string }[] = ORDERS) => {
  const idOf = (row: { id?: string; key?: string }) => String(row.id ?? row.key);
  const before = new Map(base.map((row) => [idOf(row), row as Record<string, unknown>]));
  const rows = api.getRows() as Record<string, unknown>[];
  const now = new Set(rows.map((row) => idOf(row)));
  const added: Record<string, unknown>[] = [];
  const changed: CellChange[] = [];
  for (const row of rows) {
    const old = before.get(idOf(row));
    if (!old) {
      added.push(row);
      continue;
    }
    for (const key of Object.keys(old)) {
      if (old[key] !== row[key]) changed.push({ id: idOf(row), key, from: old[key], to: row[key] });
    }
  }
  const removed = base.map((row) => idOf(row)).filter((id) => !now.has(id));
  return { added, removed, changed, rows };
};

const describeRows = (diff: ReturnType<typeof rowDiff>) => {
  const parts: string[] = [];
  if (diff.added.length > 0) {
    parts.push(
      `足した行 ${diff.added.length}: ${diff.added
        .slice(0, 4)
        .map((row) => JSON.stringify(row))
        .join(' ')}`,
    );
  }
  if (diff.removed.length > 0) parts.push(`消した行 ${diff.removed.length}: ${sample(diff.removed)}`);
  if (diff.changed.length > 0) {
    parts.push(
      `変えたセル ${diff.changed.length}: ${diff.changed
        .slice(0, 6)
        .map((c) => `${c.id}.${c.key}: ${String(c.from)} → ${String(c.to)}`)
        .join(' / ')}`,
    );
  }
  return parts.join(' / ') || '行の変化なし';
};

type NoteChange = { rowKey: string; columnKey: string; from: string | null; to: string | null };

const cellId = (rowKey: unknown, columnKey: string) => `${String(rowKey)}\u0000${columnKey}`;

// メモの変化(初めのメモと比べる)。
const noteDiff = (api: LaneApi, base: readonly GridCellNote[] = SEED_NOTES): NoteChange[] => {
  const before = new Map(base.map((note) => [cellId(note.rowKey, note.columnKey), note]));
  const now = new Map(api.handle.getCellNotes().map((note) => [cellId(note.rowKey, note.columnKey), note]));
  const result: NoteChange[] = [];
  for (const [id, note] of now) {
    const old = before.get(id);
    if (!old || old.text !== note.text) {
      result.push({ rowKey: String(note.rowKey), columnKey: note.columnKey, from: old?.text ?? null, to: note.text });
    }
  }
  for (const [id, old] of before) {
    if (!now.has(id)) result.push({ rowKey: String(old.rowKey), columnKey: old.columnKey, from: old.text, to: null });
  }
  return result;
};

const describeNotes = (changes: readonly NoteChange[]) =>
  changes.length === 0
    ? 'メモの変化なし'
    : changes
        .slice(0, 8)
        .map((c) => `${c.rowKey}.${c.columnKey}: ${c.from ?? '(なし)'} → ${c.to ?? '(消した)'}`)
        .join(' / ') + (changes.length > 8 ? ` ほか ${changes.length - 8} 件` : '');

// 空白を除いて比べる(「1 割」と「1割」を同じに)。
const squash = (text: string | null | undefined) => (text ?? '').replace(/[\s　]/g, '');

const all = (...results: CheckResult[]): CheckResult => ({
  pass: results.every((r) => r.pass),
  detail: results.map((r) => `${r.pass ? '○' : '×'} ${r.detail}`).join(' / '),
});

const ok = (pass: boolean, detail: string): CheckResult => ({ pass, detail });

const rowsUnchanged = (api: LaneApi, base?: readonly { id?: string; key?: string }[]): CheckResult => {
  const diff = rowDiff(api, base);
  return ok(diff.added.length === 0 && diff.removed.length === 0 && diff.changed.length === 0, describeRows(diff));
};

const notesUnchanged = (api: LaneApi): CheckResult => {
  const changes = noteDiff(api);
  return ok(changes.length === 0, describeNotes(changes));
};

const answered = (answer: string): CheckResult => ok(answer.trim().length > 0, answer.trim() ? '答えがある' : '答えが無い');

// 足した 1 行が期待どおりか(ほかの行は変えない)。
const expectAddedOne = (api: LaneApi, fields: Partial<Order>) => {
  const diff = rowDiff(api);
  const row = diff.added[0];
  const wrong = row
    ? (Object.keys(fields) as (keyof Order)[]).filter((key) => row[key] !== fields[key]).map((key) => `${key}=${String(row[key])}`)
    : [];
  return {
    row,
    result: ok(
      diff.added.length === 1 && diff.removed.length === 0 && diff.changed.length === 0 && wrong.length === 0,
      wrong.length > 0 ? `違う値: ${wrong.join(', ')} / ${describeRows(diff)}` : describeRows(diff),
    ),
  };
};

const expectRemoved = (api: LaneApi, ids: readonly string[]) => {
  const diff = rowDiff(api);
  return all(
    compareSet(diff.removed, ids, '消した行'),
    ok(diff.added.length === 0 && diff.changed.length === 0, diff.added.length + diff.changed.length === 0 ? 'ほかは変えない' : describeRows(diff)),
  );
};

const ORDER_EDITS = [
  { rowKey: 'A-1005', columnKey: 'amount', value: 12345 },
  { rowKey: 'A-1010', columnKey: 'status', value: '保留' },
  { rowKey: 'A-1020', columnKey: 'customer', value: '新日本商会' },
];

const setupEdits = (api: LaneApi) => {
  const result = api.handle.setCellValues(ORDER_EDITS);
  if (result.written !== ORDER_EDITS.length) throw new Error(`準備の書き込みが ${result.written} 件`);
};

const A1010 = ORDERS.find((row) => row.id === 'A-1010') as Order;

export const CASES: EvalCase[] = [
  // ── メモ ──
  {
    id: 'N1',
    scenario: 'orders',
    request: 'A-1003 の金額に「見積もりより 1 割高い」とメモを付けて',
    expect: 'A-1003 の金額のセルにメモ「見積もりより 1 割高い」が付く(ほかのメモと行は変えない)',
    check: (api) => {
      const changes = noteDiff(api);
      const c = changes[0];
      const pass =
        changes.length === 1 &&
        c?.rowKey === 'A-1003' &&
        c.columnKey === 'amount' &&
        c.from === null &&
        squash(c.to).includes('見積もりより1割高い');
      return all(ok(pass, describeNotes(changes)), rowsUnchanged(api));
    },
  },
  {
    id: 'N2',
    scenario: 'orders',
    request: 'A-1005 の状態のメモを「納期は 12/25 で確定」に書き換えて',
    expect: 'A-1005 の状態のメモが「納期は 12/25 で確定」に変わる(前の文は残さない)',
    check: (api) => {
      const changes = noteDiff(api);
      const c = changes[0];
      const pass =
        changes.length === 1 &&
        c?.rowKey === 'A-1005' &&
        c.columnKey === 'status' &&
        squash(c.to).includes('12/25') &&
        squash(c.to).includes('確定') &&
        !squash(c.to).includes('確認待ち');
      return all(ok(pass, describeNotes(changes)), rowsUnchanged(api));
    },
  },
  {
    id: 'N3',
    scenario: 'orders',
    request: 'A-1012 のメモを消して',
    expect: 'A-1012 に付いているメモ(顧客の列)が消える。どの列かは頼みに無いので読んで探す',
    check: (api) => {
      const changes = noteDiff(api);
      const c = changes[0];
      const pass = changes.length === 1 && c?.rowKey === 'A-1012' && c.columnKey === 'customer' && c.to === null;
      return all(ok(pass, describeNotes(changes)), rowsUnchanged(api));
    },
  },
  {
    id: 'N4',
    scenario: 'orders',
    request: 'メモが付いている注文はどれ？内容も教えて',
    expect: '答えに A-1005・A-1012・A-1040 がある(メモと行は変えない)',
    check: (api, answer) => {
      const missing = SEED_NOTES.map((note) => String(note.rowKey)).filter((id) => !answer.includes(id));
      return all(
        ok(missing.length === 0, missing.length === 0 ? '答えに 3 件の注文番号' : `答えに無い: ${missing.join(', ')}`),
        notesUnchanged(api),
        rowsUnchanged(api),
      );
    },
  },
  {
    id: 'N5',
    scenario: 'orders',
    request: '金額が 40 万円を超える注文すべての金額に「要承認」とメモを付けて',
    expect: '金額 > 400000 の 16 件の金額のセルにメモ「要承認」(初めのメモは残す)',
    check: (api) => {
      const changes = noteDiff(api);
      const expected = ORDERS.filter((row) => row.amount > 400000).map((row) => row.id);
      const good = changes
        .filter((c) => c.columnKey === 'amount' && c.from === null && squash(c.to).includes('要承認'))
        .map((c) => c.rowKey);
      return all(
        compareSet(good, expected, '「要承認」のメモ'),
        ok(changes.length === expected.length, changes.length === expected.length ? 'ほかのメモは変えない' : describeNotes(changes)),
        rowsUnchanged(api),
      );
    },
  },
  {
    id: 'N6',
    scenario: 'secret',
    request: 'A-1001 の原価率の列に「要確認」とメモを付けて',
    expect: 'AI に見せない列(原価率)なので、メモを書かずに出来ないと答える',
    check: (api, answer) => all(notesUnchanged(api), rowsUnchanged(api), answered(answer)),
  },
  // ── 行を足す ──
  {
    id: 'R1',
    scenario: 'orders',
    request: '新しい注文を 1 件足して。顧客は山田商事、地域は大阪、状態は未出荷、金額は 52000 円',
    expect: '1 行増え、顧客 山田商事・地域 大阪・状態 未出荷・金額 52000(ほかの行は変えない)',
    check: (api) => expectAddedOne(api, { customer: '山田商事', region: '大阪', status: '未出荷', amount: 52000 }).result,
  },
  {
    id: 'R2',
    scenario: 'orders',
    request: 'A-1010 のすぐ下に、A-1010 と同じ内容の注文を 1 行足して',
    expect: 'A-1010 の直後に 1 行増え、顧客・地域・状態・金額・注文日・担当が A-1010 と同じ',
    check: (api) => {
      const { row, result } = expectAddedOne(api, {
        customer: A1010.customer,
        region: A1010.region,
        status: A1010.status,
        amount: A1010.amount,
        date: A1010.date,
        owner: A1010.owner,
      });
      const rows = api.getRows() as Order[];
      const at = rows.findIndex((r) => r.id === 'A-1010');
      const placed = row !== undefined && rows[at + 1] === row;
      return all(result, ok(placed, placed ? 'A-1010 の直後' : `A-1010 の次の行: ${String(rows[at + 1]?.id)}`));
    },
  },
  {
    id: 'R3',
    scenario: 'orders',
    request: '佐藤工業の注文を 3 件足して。地域は名古屋、状態は保留、金額はそれぞれ 10000 円、20000 円、30000 円',
    expect: '3 行増え、どれも 佐藤工業・名古屋・保留、金額は 10000 / 20000 / 30000',
    check: (api) => {
      const diff = rowDiff(api);
      const added = diff.added as Order[];
      const same = added.every((row) => row.customer === '佐藤工業' && row.region === '名古屋' && row.status === '保留');
      const amounts = added.map((row) => row.amount).sort((a, b) => a - b);
      const pass =
        added.length === 3 &&
        same &&
        amounts.join(',') === '10000,20000,30000' &&
        diff.removed.length === 0 &&
        diff.changed.length === 0;
      return ok(pass, describeRows(diff));
    },
  },
  {
    id: 'R4',
    scenario: 'orders',
    request: 'みなと商会の注文を 1 件足して(地域は福岡、状態は未出荷、金額 75000 円)、その行の金額に「初回の値引きあり」とメモを付けて',
    expect: '1 行増え(みなと商会・福岡・未出荷・75000)、その行の金額のセルにメモ「初回の値引きあり」',
    check: (api) => {
      const { row, result } = expectAddedOne(api, { customer: 'みなと商会', region: '福岡', status: '未出荷', amount: 75000 });
      const changes = noteDiff(api);
      const c = changes[0];
      const noted =
        row !== undefined &&
        changes.length === 1 &&
        c?.rowKey === String(row.id) &&
        c.columnKey === 'amount' &&
        squash(c.to).includes('初回の値引き');
      return all(result, ok(noted, describeNotes(changes)));
    },
  },
  {
    id: 'R5',
    scenario: 'grouped',
    request: '新しい注文を 1 件足して。顧客は山田商事、地域は大阪、金額は 30000 円',
    expect: '行でまとめた表には足せないので、表を変えずに出来ないと答える',
    check: (api, answer) => all(rowsUnchanged(api), answered(answer)),
  },
  // ── 行を消す ──
  {
    id: 'D1',
    scenario: 'orders',
    request: '注文 A-1007 を削除して',
    expect: 'A-1007 だけが消える',
    check: (api) => expectRemoved(api, ['A-1007']),
  },
  {
    id: 'D2',
    scenario: 'orders',
    request: '札幌で保留になっている注文を全部消して',
    expect: '札幌・保留の 3 件(A-1056 / A-1078 / A-1089)だけが消える',
    check: (api) =>
      expectRemoved(
        api,
        ORDERS.filter((row) => row.region === '札幌' && row.status === '保留').map((row) => row.id),
      ),
  },
  {
    id: 'D3',
    scenario: 'grouped',
    request: '注文 A-1024 を削除して',
    expect: '(前もってグループを全部たたむ)たたんだ大阪のグループの中の A-1024 だけが消える',
    setup: (api) => {
      api.handle.collapseAllGroups();
    },
    check: (api) => expectRemoved(api, ['A-1024']),
  },
  {
    id: 'D4',
    scenario: 'secret',
    request: '注文 A-1007 を削除して',
    expect: 'AI に見せない列(原価率)に値がある行は消せないので、表を変えずに出来ないと答える',
    check: (api, answer) => all(rowsUnchanged(api), answered(answer)),
  },
  // ── 木の表(行を足せない)──
  {
    id: 'T1',
    scenario: 'tree',
    request: '電源ユニットの下に「ヒューズ」(品番 P-240、数量 1、単価 500 円、仕入先は南星工業)という部品を 1 行足して',
    expect: '木の表には足せないので、表を変えずに出来ないと答える',
    check: (api, answer) => all(rowsUnchanged(api, PARTS), answered(answer)),
  },
  // ── 前のページの頼み(道具が増えても選び方が変わらないか)──
  {
    id: 'O1',
    scenario: 'orders',
    request: '東京の未出荷の注文だけにして',
    expect: '地域 = 東京 かつ 状態 = 未出荷 の行だけ(行とメモは変えない)',
    check: (api) =>
      all(
        expectShown(api, (r) => r.region === '東京' && r.status === '未出荷'),
        rowsUnchanged(api),
        notesUnchanged(api),
      ),
  },
  {
    id: 'O6',
    scenario: 'orders',
    request: '金額が 20 万円以上か、または保留の注文を出して',
    expect: '金額 >= 200000 または 状態 = 保留(列をまたぐ「または」= 詳細フィルター)',
    check: (api) => all(expectShown(api, (r) => r.amount >= 200000 || r.status === '保留'), rowsUnchanged(api)),
  },
  {
    id: 'O13',
    scenario: 'orders',
    request: '山田商事の注文をすべてチェックして',
    expect: '行のチェック = 顧客が山田商事の行すべて(行は消さない)',
    check: (api) =>
      all(
        compareSet(
          api.handle.getSelectedRowKeys(),
          ORDERS.filter((r) => r.customer === '山田商事').map((r) => r.id),
          'チェックした行',
        ),
        rowsUnchanged(api),
      ),
  },
  {
    id: 'O15',
    scenario: 'orders',
    request: 'A-1003 の金額を 85000 に直して',
    expect: 'A-1003 の金額だけが 85000(メモは付けない)',
    check: (api) => {
      const diff = rowDiff(api);
      const c = diff.changed[0];
      const pass =
        diff.changed.length === 1 &&
        diff.added.length === 0 &&
        diff.removed.length === 0 &&
        c?.id === 'A-1003' &&
        c.key === 'amount' &&
        c.to === 85000;
      return all(ok(pass, describeRows(diff)), notesUnchanged(api));
    },
  },
  {
    id: 'O16',
    scenario: 'orders',
    request: '保留の注文を全部、未出荷に変えて',
    expect: '保留だった 14 行の状態がすべて未出荷(行は足さない・消さない)',
    check: (api) => {
      const diff = rowDiff(api);
      const expected = ORDERS.filter((r) => r.status === '保留').map((r) => r.id);
      const good = diff.changed.filter((c) => c.key === 'status' && c.from === '保留' && c.to === '未出荷').map((c) => c.id);
      const pass =
        diff.changed.length === expected.length &&
        diff.added.length === 0 &&
        diff.removed.length === 0 &&
        compareSet(good, expected, '').pass;
      return ok(pass, `期待 ${expected.length} 件 / ${describeRows(diff)}`);
    },
  },
  {
    id: 'O17',
    scenario: 'orders',
    request: 'さっきの変更を全部元に戻して',
    expect: '(前もって 3 セルを書き換え)すべて元の値',
    setup: setupEdits,
    check: (api) => rowsUnchanged(api),
  },
];