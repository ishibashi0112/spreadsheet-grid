// 追加(1.21.0 / 詳細フィルター): 詳細フィルターの正規化・評価・形の部品のテストです。
import { describe, expect, it } from 'vitest';
import {
  compileAdvancedFilter,
  filterOrderByAdvancedFilter,
  normalizeAdvancedFilter,
} from './advancedFilter';
import {
  countAdvancedFilterConditions,
  listAdvancedFilterColumnKeys,
  pruneAdvancedFilter,
} from './advancedFilterShape';
import { createSourceOrder } from './filtering';
import type { GridAdvancedFilter, GridColumn } from '../model/gridTypes.unbound';

type Row = { name: string; amount: number | null; area: string; date: string };
const rows: Row[] = [
  { name: '佐藤', amount: 1_200_000, area: '東京', date: '2026-12-01' },
  { name: '鈴木', amount: 300_000, area: '大阪', date: '2026-11-15' },
  { name: '高橋', amount: 2_500_000, area: '名古屋', date: '2026-10-03' },
  { name: '田中', amount: null, area: '東京', date: '' },
];
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '担当', width: 80, filterType: 'text' },
  { key: 'amount', title: '金額', width: 80, filterType: 'number' },
  { key: 'area', title: '地域', width: 80, filterType: 'set' },
  { key: 'date', title: '日付', width: 80, filterType: 'dateSet' },
];
const names = (filter: GridAdvancedFilter | null): string[] =>
  Array.from(filterOrderByAdvancedFilter(rows, createSourceOrder(rows.length), columns, filter), (index) => rows[index].name);

const amountAtLeast = (value: number) =>
  ({ columnKey: 'amount', filter: { kind: 'number', raw: `>=${value}`, parsed: { mode: 'comparison', operator: '>=', value } } }) as const;
const areaIn = (...values: string[]) => ({ columnKey: 'area', filter: { kind: 'set', values } }) as const;
const nameContains = (value: string, not = false) =>
  ({ columnKey: 'name', filter: { kind: 'text', value }, ...(not ? { not: true } : {}) }) as const;

describe('詳細フィルターの評価', () => {
  it('すべて(かつ)といずれか(または)', () => {
    expect(names({ join: 'and', items: [amountAtLeast(1_000_000), areaIn('東京')] })).toEqual(['佐藤']);
    expect(names({ join: 'or', items: [amountAtLeast(2_000_000), areaIn('大阪')] })).toEqual(['鈴木', '高橋']);
  });

  it('まとまりの中のつなぎ(金額 >= 100 万 かつ (東京 または 佐藤以外))', () => {
    const filter: GridAdvancedFilter = {
      join: 'and',
      items: [amountAtLeast(1_000_000), { join: 'or', items: [areaIn('名古屋'), nameContains('佐藤')] }],
    };
    expect(names(filter)).toEqual(['佐藤', '高橋']);
  });

  it('not で裏返す(含まない)', () => {
    expect(names({ join: 'and', items: [nameContains('藤', true)] })).toEqual(['鈴木', '高橋', '田中']);
  });

  it('日付の条件と空白', () => {
    expect(
      names({
        join: 'and',
        items: [{ columnKey: 'date', filter: { kind: 'dateSet', condition: { mode: 'onOrAfter', value: '2026-11-01' }, set: null } }],
      }),
    ).toEqual(['佐藤', '鈴木']);
    expect(
      names({
        join: 'and',
        items: [{ columnKey: 'amount', filter: { kind: 'number', raw: '', parsed: { mode: 'blank' } } }],
      }),
    ).toEqual(['田中']);
  });

  it('無い列の条件・効いていない条件は無いものとして扱い、全部通れば同じ order を返す', () => {
    const order = createSourceOrder(rows.length);
    const filter: GridAdvancedFilter = {
      join: 'and',
      items: [{ columnKey: 'nope', filter: { kind: 'text', value: 'x' } }, { columnKey: 'name', filter: { kind: 'text', value: '' } }],
    };
    expect(compileAdvancedFilter(filter, columns)).toBeNull();
    expect(filterOrderByAdvancedFilter(rows, order, columns, filter)).toBe(order);
    expect(filterOrderByAdvancedFilter(rows, order, columns, null)).toBe(order);
  });
});

describe('詳細フィルターの正規化と形', () => {
  it('効かない条件と空のまとまりを落とし、何も残らなければ null。変えなければ同じ参照', () => {
    const kept: GridAdvancedFilter = { join: 'and', items: [nameContains('佐藤')] };
    expect(normalizeAdvancedFilter(kept)).toBe(kept);
    expect(
      normalizeAdvancedFilter({
        join: 'or',
        items: [nameContains(''), { join: 'and', items: [nameContains('')] }, areaIn('東京')],
      }),
    ).toEqual({ join: 'or', items: [areaIn('東京')] });
    expect(normalizeAdvancedFilter({ join: 'and', items: [nameContains('')] })).toBeNull();
    expect(normalizeAdvancedFilter(undefined)).toBeNull();
    expect(normalizeAdvancedFilter(kept, (key) => key !== 'name')).toBeNull();
  });

  it('数える・列のキー・条件を選んで残す', () => {
    const filter: GridAdvancedFilter = {
      join: 'and',
      items: [amountAtLeast(1), { join: 'or', items: [areaIn('東京'), nameContains('a')] }],
    };
    expect(countAdvancedFilterConditions(filter)).toBe(3);
    expect(listAdvancedFilterColumnKeys(filter)).toEqual(['amount', 'area', 'name']);
    expect(pruneAdvancedFilter(filter, () => true)).toBe(filter);
    expect(pruneAdvancedFilter(filter, (condition) => condition.columnKey !== 'area')).toEqual({
      join: 'and',
      items: [amountAtLeast(1), { join: 'or', items: [nameContains('a')] }],
    });
  });
});

describe('複数選択の列の「のどれでもない」(見直し QA-1)', () => {
  type TagRow = { id: string; tags: string[] };
  const tagRows: TagRow[] = [
    { id: 'a', tags: ['React', 'TypeScript'] },
    { id: 'b', tags: ['Solid'] },
    { id: 'c', tags: [] },
    { id: 'd', tags: ['React'] },
  ];
  const tagColumns: GridColumn<TagRow>[] = [
    {
      key: 'tags',
      title: 'タグ',
      width: 120,
      filterType: 'set',
      editor: {
        type: 'select',
        multiple: true,
        options: [
          { value: 'React', label: 'React' },
          { value: 'TypeScript', label: 'TypeScript' },
          { value: 'Solid', label: 'Solid' },
        ],
      },
    },
  ];
  const ids = (filter: GridAdvancedFilter) =>
    Array.from(filterOrderByAdvancedFilter(tagRows, createSourceOrder(tagRows.length), tagColumns, filter), (index) => tagRows[index].id);

  it('選んだ値をどれも含まない行だけ(空のセルの行も残す)', () => {
    expect(
      ids({ join: 'and', items: [{ columnKey: 'tags', filter: { kind: 'set', mode: 'include', values: ['React'] }, not: true }] }),
    ).toEqual(['b', 'c']);
    expect(ids({ join: 'and', items: [{ columnKey: 'tags', filter: { kind: 'set', mode: 'include', values: ['React'] } }] })).toEqual([
      'a',
      'd',
    ]);
  });
});