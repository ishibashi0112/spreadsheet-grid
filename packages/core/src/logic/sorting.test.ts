// V-1: sortOrder の B-1 等価性テスト(旧 adhoc ハーネスの恒久化)。
//   sortOrder は内部で「全列数値 → Float64 fast path / それ以外 → unknown[] fallback」を
//   自動選択します。両経路の正解は同一の compareSortValues 意味論(空値は方向によらず末尾・数値 < 文字列・
//   数値は差・文字列は STRING_COLLATOR、source index タイブレーク。監査 L-07 / L-08)なので、compareSortValues を
//   常用する参照実装と sortOrder の出力がバイト等価であることを検査します。
//   - all-numeric / numeric-string → fast path を踏む。
//   - 非有限混在 / 文字列二次キー → fallback を踏む。
//   どちらのデータでも参照と一致すれば、fast path ≡ fallback ≡ 旧実装が担保されます。
import { describe, it, expect } from 'vitest';
import { compareSortValues, compareUnknownValues, createRowSortComparator, sortOrder } from './sorting';
import { buildGroupTree } from './groupTreeBuild';
import { createSortedOrderResolver } from '../engine/rowPipeline';
import { createSourceOrder, type RowOrder } from './filtering';
import { getCellValue } from '../utils/permissions';
import type { GridColumn, GridSortState } from '../model/gridTypes.unbound';

type Row = Record<string, unknown>;

const col = (key: string): GridColumn<Row> => ({ key, width: 100 });

// 参照実装: 比較は常に compareSortValues。sortOrder の規約(列解決・優先順位・
//   未解決スキップ・有効キー 0 件は同一参照・source index タイブレーク)を素朴に再現します。
const referenceSortOrder = (
  rows: Row[],
  order: RowOrder,
  columns: GridColumn<Row>[],
  sort: GridSortState,
): RowOrder => {
  if (sort.length === 0) {
    return order;
  }
  const resolved = sort
    .map((entry) => {
      const column = columns.find((item) => item.key === entry.columnKey);
      return column
        ? { column, multiplier: entry.direction === 'asc' ? 1 : -1 }
        : null;
    })
    .filter(
      (item): item is { column: GridColumn<Row>; multiplier: number } =>
        item !== null,
    );
  if (resolved.length === 0) {
    return order;
  }
  const length = order.length;
  const keyColumns = resolved.map(({ column }) => {
    const keys = new Array<unknown>(length);
    for (let pos = 0; pos < length; pos += 1) {
      keys[pos] = getCellValue(rows[order[pos]], column);
    }
    return keys;
  });
  const positions = Array.from({ length }, (_, i) => i);
  positions.sort((a, b) => {
    for (let c = 0; c < resolved.length; c += 1) {
      const compared = compareSortValues(keyColumns[c][a], keyColumns[c][b], resolved[c].multiplier);
      if (compared !== 0) {
        return compared;
      }
    }
    return order[a] - order[b];
  });
  const result = new Int32Array(length);
  for (let i = 0; i < length; i += 1) {
    result[i] = order[positions[i]];
  }
  return result;
};

const asArray = (order: RowOrder): number[] => Array.from(order);

type Dataset = {
  name: string;
  rows: Row[];
  columns: GridColumn<Row>[];
  sort: GridSortState;
  // fast path(全列数値)を踏むはずか(到達経路を明示するための注記・assert 用)。
  expectFastPath: boolean;
};

const seededRows = (count: number, mod: number): Row[] =>
  Array.from({ length: count }, (_, i) => ({
    n: ((i * 7919) % mod) - Math.floor(mod / 2),
    s: String.fromCharCode(97 + ((i * 13) % 26)) + ((i * 31) % 100),
  }));

const datasets: Dataset[] = [
  {
    name: 'all-numeric asc (fast path / single column)',
    rows: [{ n: 3 }, { n: 1 }, { n: 2 }, { n: 1 }, { n: -5 }],
    columns: [col('n')],
    sort: [{ columnKey: 'n', direction: 'asc' }],
    expectFastPath: true,
  },
  {
    name: 'all-numeric desc (fast path / single column)',
    rows: [{ n: 3 }, { n: 1 }, { n: 2 }, { n: 1 }, { n: -5 }],
    columns: [col('n')],
    sort: [{ columnKey: 'n', direction: 'desc' }],
    expectFastPath: true,
  },
  {
    name: 'numeric strings (fast path / Number() finite)',
    rows: [{ n: '10' }, { n: '2' }, { n: '100' }, { n: '2' }, { n: '-1' }],
    columns: [col('n')],
    sort: [{ columnKey: 'n', direction: 'asc' }],
    expectFastPath: true,
  },
  {
    name: 'all-numeric multi-column (fast path / multi)',
    rows: [
      { a: 1, b: 2 },
      { a: 1, b: 1 },
      { a: 2, b: 5 },
      { a: 1, b: 1 },
      { a: 0, b: 9 },
    ],
    columns: [col('a'), col('b')],
    sort: [
      { columnKey: 'a', direction: 'asc' },
      { columnKey: 'b', direction: 'desc' },
    ],
    expectFastPath: true,
  },
  {
    name: 'mixed non-finite (fallback)',
    rows: [{ n: 3 }, { n: 'abc' }, { n: 2 }, { n: '' }, { n: 1 }],
    columns: [col('n')],
    sort: [{ columnKey: 'n', direction: 'asc' }],
    expectFastPath: false,
  },
  {
    name: 'string secondary key forces fallback (multi)',
    rows: [
      { a: 1, s: 'pear' },
      { a: 1, s: 'apple' },
      { a: 2, s: 'kiwi' },
      { a: 1, s: 'apple' },
    ],
    columns: [col('a'), col('s')],
    sort: [
      { columnKey: 'a', direction: 'asc' },
      { columnKey: 's', direction: 'asc' },
    ],
    expectFastPath: false,
  },
  {
    name: 'duplicates → stable by source index (fast path)',
    rows: Array.from({ length: 50 }, () => ({ n: 7 })),
    columns: [col('n')],
    sort: [{ columnKey: 'n', direction: 'desc' }],
    expectFastPath: true,
  },
  {
    name: 'large all-numeric (fast path / 5000 rows)',
    rows: seededRows(5000, 997),
    columns: [col('n')],
    sort: [{ columnKey: 'n', direction: 'asc' }],
    expectFastPath: true,
  },
  {
    name: 'large mixed (fallback / numeric + string cols, 5000 rows)',
    rows: seededRows(5000, 997),
    columns: [col('n'), col('s')],
    sort: [
      { columnKey: 'n', direction: 'desc' },
      { columnKey: 's', direction: 'asc' },
    ],
    expectFastPath: false,
  },
];

describe('sortOrder (B-1 equivalence with compareSortValues reference)', () => {
  it.each(datasets)('$name', ({ rows, columns, sort }) => {
    const order = createSourceOrder(rows.length);
    const actual = sortOrder(rows, order, columns, sort);
    const expected = referenceSortOrder(rows, order, columns, sort);
    expect(asArray(actual)).toEqual(asArray(expected));
  });

  it('returns the same reference when sort is empty', () => {
    const rows: Row[] = [{ n: 1 }, { n: 2 }];
    const order = createSourceOrder(rows.length);
    expect(sortOrder(rows, order, [col('n')], [])).toBe(order);
  });

  it('returns the same reference when no sort entry resolves to a column', () => {
    const rows: Row[] = [{ n: 1 }, { n: 2 }];
    const order = createSourceOrder(rows.length);
    const sort: GridSortState = [{ columnKey: 'missing', direction: 'asc' }];
    expect(sortOrder(rows, order, [col('n')], sort)).toBe(order);
  });

  it('sorts a pre-filtered order (non-identity input order) consistently', () => {
    const rows: Row[] = [{ n: 5 }, { n: 1 }, { n: 9 }, { n: 3 }, { n: 7 }];
    // 偶数 source index のみ残したビュー順(フィルター後相当)。
    const order = Int32Array.from([0, 2, 4]);
    const sort: GridSortState = [{ columnKey: 'n', direction: 'asc' }];
    const actual = sortOrder(rows, order, [col('n')], sort);
    const expected = referenceSortOrder(rows, order, [col('n')], sort);
    expect(asArray(actual)).toEqual(asArray(expected));
    // 念のため: 出力は入力 order の置換であり、source index 集合を保存する。
    expect([...actual].sort((x, y) => x - y)).toEqual([0, 2, 4]);
  });
});

// 追加(監査 L-07 / L-08): 空値の位置(方向によらず末尾)と、数値 / 非数値混在時の全順序を固定します。
describe('監査 L-07 / L-08: 空値は末尾・比較は全順序', () => {
  const sortValues = (values: unknown[], direction: 'asc' | 'desc') => {
    const rows: Row[] = values.map((n) => ({ n }));
    const order = sortOrder(rows, createSourceOrder(rows.length), [col('n')], [{ columnKey: 'n', direction }]);
    return Array.from(order, (i) => values[i]);
  };

  it('数値列の null / undefined / 空文字は昇順でも降順でも末尾(fast path)', () => {
    expect(sortValues([5, null, -3, '', 2, undefined], 'asc')).toEqual([-3, 2, 5, null, '', undefined]);
    expect(sortValues([5, null, -3, '', 2, undefined], 'desc')).toEqual([5, 2, -3, null, '', undefined]);
  });

  it('文字列混在でも空値は末尾、数値 < 文字列(fallback)', () => {
    expect(sortValues(['b', null, 3, '', 'a', 1], 'asc')).toEqual([1, 3, 'a', 'b', null, '']);
    expect(sortValues(['b', null, 3, '', 'a', 1], 'desc')).toEqual(['b', 'a', 3, 1, null, '']);
  });

  it('非数値が混ざっても数値どうしの順序は乱れない(推移律)', () => {
    expect(compareUnknownValues(1.25, 1.5)).toBeLessThan(0);
    expect(compareUnknownValues(1.5, '1.5x')).toBeLessThan(0);
    expect(compareUnknownValues(1.25, '1.5x')).toBeLessThan(0);
    expect(sortValues([1.5, '1.5x', 1.25, 10, '2a', 2], 'asc')).toEqual([1.25, 1.5, 2, 10, '1.5x', '2a']);
  });

  it('多列ソートで第 1 キーが両方空値なら第 2 キーで比較する', () => {
    const rows: Row[] = [
      { a: null, b: 2 },
      { a: 1, b: 9 },
      { a: '', b: 1 },
    ];
    const order = sortOrder(rows, createSourceOrder(rows.length), [col('a'), col('b')], [
      { columnKey: 'a', direction: 'desc' },
      { columnKey: 'b', direction: 'asc' },
    ]);
    expect(Array.from(order)).toEqual([1, 2, 0]);
  });
});

describe('複数選択の列は画面の名前で並べる(1.11.0 の実アプリの点検 ED3-09 / ED2-10)', () => {
  type Tagged = { id: number; tags: string[] };
  const tagsColumn: GridColumn<Tagged> = {
    key: 'tags',
    title: 'タグ',
    width: 120,
    editor: {
      type: 'select',
      multiple: true,
      options: [
        { value: 'z', label: 'あ' },
        { value: 'a', label: 'う' },
        { value: 'm', label: 'い' },
      ],
    },
  };
  const rows: Tagged[] = [
    { id: 0, tags: ['a'] },
    { id: 1, tags: [] },
    { id: 2, tags: ['m', 'a'] },
    { id: 3, tags: ['z'] },
  ];
  const ids = (direction: 'asc' | 'desc') =>
    Array.from(
      sortOrder(rows, createSourceOrder(rows.length), [tagsColumn], [{ columnKey: 'tags', direction }]),
      (index) => rows[index]?.id,
    );

  it('値のコードではなく候補の順に並べた名前をつないだ文字で比べ、空は末尾', () => {
    // 名前: 0 = 「う」、2 = 「う、い」(候補の順 = z, a, m)、3 = 「あ」、1 = 空。値のままだと「a」「m,a」「z」の順だった。
    expect(ids('asc')).toEqual([3, 0, 2, 1]);
    expect(ids('desc')).toEqual([2, 0, 3, 1]);
  });
});

describe('2^53 を超える整数(2.8.0 の総点検 V2-04)', () => {
  type Slip = { id: number; no: unknown };
  const column: GridColumn<Slip> = { key: 'no', title: '番号', width: 100 };
  const ids = (rows: Slip[], direction: 'asc' | 'desc' = 'asc') =>
    Array.from(
      sortOrder(rows, createSourceOrder(rows.length), [column], [{ columnKey: 'no', direction }]),
      (index) => rows[index]?.id,
    );

  it('Number にすると同じ数になる文字の番号も桁のまま並べる', () => {
    const rows: Slip[] = [
      { id: 0, no: '12345678901234567893' },
      { id: 1, no: '12345678901234567891' },
      { id: 2, no: '5' },
      { id: 3, no: '12345678901234567892' },
      { id: 4, no: null },
    ];
    expect(ids(rows)).toEqual([2, 1, 3, 0, 4]);
    expect(ids(rows, 'desc')).toEqual([0, 3, 1, 2, 4]);
  });

  it('BigInt と、文字・number が混ざる列も', () => {
    const rows: Slip[] = [
      { id: 0, no: 9007199254740995n },
      { id: 1, no: '9007199254740993' },
      { id: 2, no: 9007199254740992 },
      { id: 3, no: 1 },
    ];
    expect(ids(rows)).toEqual([3, 2, 1, 0]);
    expect(compareUnknownValues('9007199254740993', '9007199254740992')).toBeGreaterThan(0);
  });
});

describe('列の並べ替え順(sortBy)', () => {
  type Task = { id: number; level: unknown };
  const sorted = (rows: Task[], sortBy: GridColumn<Task>['sortBy'], direction: 'asc' | 'desc' = 'asc') =>
    Array.from(
      sortOrder(rows, createSourceOrder(rows.length), [{ key: 'level', width: 100, sortBy }], [{ columnKey: 'level', direction }]),
      (index) => rows[index]?.level,
    );
  const rowsOf = (...levels: unknown[]): Task[] => levels.map((level, id) => ({ id, level }));

  it('配列は書いた順、降順はその逆。空白はどちらでも末尾', () => {
    const rows = rowsOf('高', null, '低', '中', '', '低');
    expect(sorted(rows, ['低', '中', '高'])).toEqual(['低', '低', '中', '高', null, '']);
    expect(sorted(rows, ['低', '中', '高'], 'desc')).toEqual(['高', '中', '低', '低', null, '']);
  });

  it('配列に無い値は後ろにいつもの順(負の数・文字も)。空の配列は今までどおり', () => {
    const rows = rowsOf('b', -500, 3, 'a', 10, 1);
    expect(sorted(rows, [3, 1])).toEqual([3, 1, -500, 10, 'a', 'b']);
    expect(sorted(rows, [])).toEqual(sorted(rows, undefined));
  });

  it('=== で比べる(数の 1 と文字の 1 は別)。同じ値を 2 回書いたら先の位置', () => {
    expect(sorted(rowsOf('1', 2, 1), [2, 1, 2])).toEqual([2, 1, '1']);
  });

  it('配列に空白を書けば、その位置に並ぶ', () => {
    expect(sorted(rowsOf('済', null, '未'), [null, '未', '済'])).toEqual([null, '未', '済']);
  });

  it('関数は返した値で比べる。空を返した行は末尾', () => {
    const rows = rowsOf('ccc', 'a', 'x', 'bb');
    const byLength = (value: string) => (value === 'x' ? null : value.length);
    expect(sorted(rows, byLength)).toEqual(['a', 'bb', 'ccc', 'x']);
    expect(sorted(rows, byLength, 'desc')).toEqual(['ccc', 'bb', 'a', 'x']);
  });

  it('削除の行を差し込む比較子(createRowSortComparator)も同じ順', () => {
    const rows = rowsOf('高', '低', null, '中');
    const compare = createRowSortComparator<Task>([{ key: 'level', width: 100, sortBy: ['低', '中', '高'] }], [{ columnKey: 'level', direction: 'desc' }]);
    expect(rows.slice().sort(compare!).map((row) => row.level)).toEqual(['高', '中', '低', null]);
  });

  it('1 行だけ変わったときの差分ソートも、全部を並べ直した結果と同じ', () => {
    const columns: GridColumn<Task>[] = [{ key: 'level', width: 100, sortBy: ['低', '中', '高'] }];
    const sort: GridSortState = [{ columnKey: 'level', direction: 'asc' }];
    const resolve = createSortedOrderResolver<Task>();
    const order = createSourceOrder(5);
    const before = rowsOf('高', '低', '中', '低', null);
    resolve(before, order, columns, sort);
    for (const level of ['低', 'その他', null]) {
      const after = before.map((row, i) => (i === 0 ? { ...row, level } : row));
      expect(Array.from(resolve(after, order, columns, sort))).toEqual(Array.from(sortOrder(after, order, columns, sort)));
    }
  });

  it('グループ: 集計値もグループ元の列も、列の並び順で並ぶ', () => {
    type Item = { team: string; level: string };
    const rows: Item[] = [
      { team: 'A', level: '高' },
      { team: 'B', level: '低' },
      { team: 'C', level: '中' },
    ];
    const team: GridColumn<Item> = { key: 'team', width: 100, rowGroup: true, sortBy: ['C', 'A', 'B'] };
    const level: GridColumn<Item> = { key: 'level', width: 100, sortBy: ['低', '中', '高'], aggFunc: ({ values }) => values[0] };
    const labels = (sort: GridSortState) =>
      buildGroupTree(rows, sortOrder(rows, createSourceOrder(3), [team, level], sort), [team], [level], sort).roots.map(
        (node) => node.groupRow.value,
      );
    expect(labels([{ columnKey: 'level', direction: 'asc' }])).toEqual(['B', 'C', 'A']);
    expect(labels([{ columnKey: 'level', direction: 'desc' }])).toEqual(['A', 'C', 'B']);
    expect(labels([{ columnKey: 'team', direction: 'asc' }])).toEqual(['C', 'A', 'B']);
  });
});