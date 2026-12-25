// 総点検 PF-02: 変わった行の分だけを反映するグループの木(createGroupTreeBuilder)が、毎回最初から作った木(buildGroupTree)と
//   いつも同じ結果になることと、変わっていない所は前のオブジェクトのままなことを確かめます。
import { describe, expect, it } from 'vitest';
import type { GridColumn, GridSortState } from '../model/gridTypes.unbound';
import { createSourceOrder } from './filtering';
import { flattenGroupTree, type GroupTree, type GroupTreeNode } from './grouping';
import { buildGroupTree, createGroupTreeBuilder } from './groupTreeBuild';

type Row = { area: unknown; line: unknown; qty: unknown; price: unknown; memo: string };
const col = (key: keyof Row, extra?: Partial<GridColumn<Row>>): GridColumn<Row> => ({ key, width: 100, ...extra }) as GridColumn<Row>;
const GROUPS = [col('area', { rowGroup: true }), col('line', { rowGroup: true, groupLabel: ({ row, value }) => `${String(value)}/${(row as Row).memo}` })];
const AGGS = [col('qty', { aggFunc: 'sum' }), col('price', { aggFunc: 'avg' })];
const NONE = new Set<string>();

// 決まった種の乱数(失敗をもう一度出せるように)。
const createRandom = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
const plain = (nodes: GroupTreeNode[]): unknown =>
  nodes.map((node) => ({ row: node.groupRow, leaves: Array.from(node.leafSourceIndexes), children: plain(node.children) }));
const expectSame = (tree: GroupTree, rows: Row[], order: Int32Array, groups: GridColumn<Row>[], aggs: GridColumn<Row>[], sort: GridSortState) => {
  const fresh = buildGroupTree(rows, order, groups, aggs, sort);
  expect(tree.groupCount).toBe(fresh.groupCount);
  expect(plain(tree.roots)).toEqual(plain(fresh.roots));
};
const makeRows = (count: number, random: () => number): Row[] =>
  Array.from({ length: count }, (_, i) => ({
    area: ['東', '西', null, 3, '3'][Math.floor(random() * 5)],
    line: random() < 0.1 ? ['a', 'b'] : `L${Math.floor(random() * 4)}`,
    qty: random() < 0.1 ? '' : random() * 100,
    price: random() < 0.1 ? 'x' : Math.floor(random() * 50),
    memo: `m${i}`,
  }));

describe('createGroupTreeBuilder', () => {
  it('文字の形を持たないオブジェクトの配列も、見出しの文字で分ける(2.9.0 の見直し)', () => {
    const rows = [['田中'], ['佐藤'], ['田中'], ['田中', '佐藤']].map(
      (names, i): Row => ({ area: names.map((name) => ({ name })), line: '', qty: 1, price: 1, memo: String(i) }),
    );
    const groups = [col('area', { rowGroup: true, groupLabel: ({ value }) => (value as { name: string }[]).map(({ name }) => name).join('、') })];
    const tree = buildGroupTree(rows, createSourceOrder(rows.length), groups, [], []);
    expect(tree.roots.map((node) => Array.from(node.leafSourceIndexes))).toEqual([[0, 2], [1], [3]]);
  });

  it.each([
    ['並べ替えなし', []],
    ['集計値の順', [{ columnKey: 'qty', direction: 'desc' }, { columnKey: 'price', direction: 'asc' }]],
  ] as [string, GridSortState][])('続けて変えても、最初から作った木と同じ(%s)', (_, sort) => {
    const random = createRandom(7);
    const builder = createGroupTreeBuilder<Row>();
    let rows = makeRows(3000, random);
    let order: Int32Array = createSourceOrder(rows.length);
    let display = flattenGroupTree(builder.build(rows, order, GROUPS, AGGS, sort), NONE);
    for (let step = 0; step < 60; step += 1) {
      const kind = step % 10;
      if (kind === 7) {
        // 行を足す / 消す
        rows = random() < 0.5 ? [...rows, ...makeRows(3, random)] : rows.slice(2);
        order = createSourceOrder(rows.length);
      } else if (kind === 8) {
        // 絞り込みと並びの変化
        order = createSourceOrder(rows.length).filter(() => random() < 0.8).reverse();
      } else {
        rows = rows.slice();
        for (let n = 0; n < 5; n += 1) {
          const i = Math.floor(random() * rows.length);
          rows[i] =
            kind === 9
              ? { ...rows[i], area: '東' }
              : kind === 6
                ? { ...rows[i], memo: `変${step}` }
                : { ...rows[i], qty: random() * 100, price: random() < 0.2 ? null : random() * 9 };
        }
      }
      const tree = builder.build(rows, order, GROUPS, AGGS, sort);
      expectSame(tree, rows, order, GROUPS, AGGS, sort);
      display = flattenGroupTree(tree, NONE, display);
      const fresh = flattenGroupTree(tree, NONE);
      expect(display.displayOrder).toEqual(fresh.displayOrder);
      expect(display.groups).toEqual(fresh.groups);
    }
  });

  const setup = () => {
    const rows: Row[] = [
      { area: '東', line: 'L1', qty: 1, price: 1, memo: 'a' },
      { area: '東', line: 'L2', qty: 2, price: 2, memo: 'b' },
      { area: '西', line: 'L1', qty: 3, price: 3, memo: 'c' },
      { area: '西', line: 'L1', qty: 4, price: 4, memo: 'd' },
    ];
    const order = createSourceOrder(rows.length);
    const builder = createGroupTreeBuilder<Row>();
    const build = (next: Row[], sort: GridSortState = NO_SORT) => builder.build(next, order, GROUPS, AGGS, sort);
    return { rows, build, tree: build(rows) };
  };
  const NO_SORT: GridSortState = [];
  const change = (rows: Row[], at: number, patch: Partial<Row>) => rows.map((row, i) => (i === at ? { ...row, ...patch } : row));

  it('集計値だけが変わったら、変わったグループと親だけを作り直し、表示の順は前の配列のまま', () => {
    const { rows, build, tree } = setup();
    const display = flattenGroupTree(tree, NONE);
    const next = build(change(rows, 3, { qty: 10 }));
    expect(next.roots[0]).toBe(tree.roots[0]);
    expect(next.roots[1].groupRow.aggregates.qty).toBe(13);
    // 前の木は書き換えません。
    expect(tree.roots[1].groupRow.aggregates.qty).toBe(7);
    expect(next.shape).toBe(tree.shape);
    const nextDisplay = flattenGroupTree(next, NONE, display);
    expect(nextDisplay.displayOrder).toBe(display.displayOrder);
    expect(nextDisplay.groups.map((group) => group.aggregates.qty)).toEqual([3, 1, 2, 13, 13]);
    // 開閉の状態が変われば並びも作り直します。
    expect(flattenGroupTree(next, new Set([next.roots[0].groupRow.groupKey]), nextDisplay).displayOrder).toHaveLength(5);
  });

  it('見出しにも集計にも出ない値の変更なら、前の木のまま', () => {
    const { rows, build, tree } = setup();
    expect(build(change(rows, 3, { memo: 'z' }))).toBe(tree);
  });

  it('見出しの元の行(グループの最初の行)が変わったら、見出しの文字を読み直す', () => {
    const { rows, build } = setup();
    expect(build(change(rows, 0, { memo: '新' })).roots[0].children[0].groupRow.label).toBe('L1/新');
  });

  it('集計値の順が入れ替わったら、並びの印も変わる', () => {
    const { rows, build } = setup();
    const sort: GridSortState = [{ columnKey: 'qty', direction: 'desc' }];
    const before = build(rows, sort);
    const after = build(change(rows, 0, { qty: 100 }), sort);
    expect(before.roots.map((node) => node.groupRow.label)).toEqual(['西', '東']);
    expect(after.roots.map((node) => node.groupRow.label)).toEqual(['東', '西']);
    expect(after.shape).not.toBe(before.shape);
  });

  it('行をその場で書き換えた新しい配列でも数え直す', () => {
    const { rows, build } = setup();
    rows[0].qty = 50;
    expect(build([...rows]).roots[0].groupRow.aggregates.qty).toBe(52);
  });

  it('自前の集計の関数には、毎回グループのすべての値と行を渡す', () => {
    const { rows } = setup();
    const aggs = [col('qty', { aggFunc: ({ values, rows: groupRows }) => `${values.join('+')}:${groupRows.length}` })];
    const builder = createGroupTreeBuilder<Row>();
    const order = createSourceOrder(rows.length);
    builder.build(rows, order, GROUPS, aggs);
    const next = change(rows, 2, { qty: 9 });
    expect(builder.build(next, order, GROUPS, aggs).roots[1].groupRow.aggregates.qty).toBe('9+4:2');
  });
});