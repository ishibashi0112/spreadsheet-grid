import { describe, expect, it } from 'vitest';
import type { GridColumn, GridColumnGroup } from '../model/gridTypes.unbound';
import {
  buildColumnGroupTree,
  resolveColumnDragItem,
  resolveColumnGroupDragItem,
  resolveColumnGroupDropPlacement,
} from './columnGroups';
import { resolveColumnStepMove, type ColumnStepDirection } from './columnStepMove';
import type { GridPaneLayout } from './geometry';

type Row = Record<string, unknown>;
const col = (key: string, extra: Partial<GridColumn<Row>> = {}): GridColumn<Row> => ({ key, title: key, width: 100, ...extra });

// 画面に出ている列(visible: false は出さない)の 3 つのペイン。leading = 中央の先頭の合成列。overflow = 中央へ回した固定列。
const layoutOf = (columns: GridColumn<Row>[], { leading = [] as string[], overflow = false } = {}): GridPaneLayout<Row> => {
  const visible = columns.filter((column) => column.visible !== false);
  const left = visible.filter((column) => column.pinned === 'left');
  const center = [...leading.map((key) => col(key)), ...visible.filter((column) => column.pinned === undefined)];
  const right = visible.filter((column) => column.pinned === 'right');
  const ordered = [...left, ...center, ...right];
  const pane = (list: GridColumn<Row>[]) => ({
    entries: list.map((column) => ({ column, logicalIndex: ordered.indexOf(column), paneLocalStart: 0, paneLocalSize: 100 })),
    totalWidth: list.length * 100,
  });
  return (overflow
    ? { left: pane([]), center: pane(ordered), right: pane([]) }
    : { left: pane(left), center: pane(center), right: pane(right) }) as unknown as GridPaneLayout<Row>;
};

const move = (
  columns: GridColumn<Row>[],
  key: string,
  direction: ColumnStepDirection,
  options: { definitions?: GridColumnGroup[]; groupKey?: string; leading?: string[]; overflow?: boolean } = {},
) => {
  const { definitions, groupKey, ...layout } = options;
  const columnGroups = definitions && {
    tree: buildColumnGroupTree(definitions)!,
    resolveColumnDragItem,
    resolveColumnGroupDragItem,
    resolveColumnGroupDropPlacement,
  };
  const result = resolveColumnStepMove({ columns, paneLayout: layoutOf(columns, layout), columnGroups }, key, direction, groupKey);
  return result === null ? null : `${result.keys.join(' ')} @${result.index}`;
};

describe('resolveColumnStepMove', () => {
  const abc = [col('a'), col('b'), col('c')];

  it('画面の隣の列と入れ替わる。端では動かない', () => {
    expect(move(abc, 'a', 'right')).toBe('b a c @1');
    expect(move(abc, 'b', 'right')).toBe('a c b @2');
    expect(move(abc, 'b', 'left')).toBe('b a c @0');
    expect(move(abc, 'c', 'right')).toBeNull();
    expect(move(abc, 'a', 'left')).toBeNull();
    expect(move(abc, 'x', 'left')).toBeNull();
  });

  it('隠した列は数えず、隠した列自身は動かない', () => {
    const columns = [col('a'), col('h', { visible: false }), col('b'), col('c')];
    expect(move(columns, 'a', 'right')).toBe('h b a c @1');
    expect(move(columns, 'c', 'left')).toBe('a h c b @1');
    expect(move(columns, 'h', 'right')).toBeNull();
  });

  it('固定の境は越えず、番号は画面の並び(先頭の合成列を含む)で数える', () => {
    const columns = [col('l', { pinned: 'left' }), col('a'), col('b'), col('r1', { pinned: 'right' }), col('r2', { pinned: 'right' })];
    expect(move(columns, 'l', 'right')).toBeNull();
    expect(move(columns, 'a', 'left')).toBeNull();
    expect(move(columns, 'b', 'right')).toBeNull();
    expect(move(columns, 'a', 'right', { leading: ['__ssg_row_drag__'] })).toBe('l b a r1 r2 @3');
    expect(move(columns, 'r2', 'left')).toBe('l a b r2 r1 @3');
  });

  it('固定列を中央へ回した狭い表でも、固定どうしで動く', () => {
    const columns = [col('l1', { pinned: 'left' }), col('l2', { pinned: 'left' }), col('a')];
    expect(move(columns, 'l1', 'right', { overflow: true })).toBe('l2 l1 a @1');
    expect(move(columns, 'l2', 'right', { overflow: true })).toBeNull();
  });

  it('columns の並びが固定の順でなくても、ほかの列の並びは変えない', () => {
    const columns = [col('a'), col('l', { pinned: 'left' }), col('b')];
    expect(move(columns, 'a', 'right')).toBe('l b a @2');
    expect(move(columns, 'b', 'left')).toBe('b a l @1');
  });

  describe('列のグループ', () => {
    const definitions: GridColumnGroup[] = [
      { key: 'x', title: 'X', children: ['x1', 'x2'] },
      { key: 'y', title: 'Y', children: ['y1', 'y2'] },
    ];
    const columns = [col('name'), col('x1'), col('x2'), col('y1'), col('y2'), col('note')];

    it('中の列はグループの中だけで動く', () => {
      expect(move(columns, 'x1', 'right', { definitions })).toBe('name x2 x1 y1 y2 note @2');
      expect(move(columns, 'x2', 'right', { definitions })).toBeNull();
      expect(move(columns, 'x1', 'left', { definitions })).toBeNull();
    });

    it('グループに入らない列は、隣のグループをまるごと飛び越える', () => {
      expect(move(columns, 'name', 'right', { definitions })).toBe('x1 x2 name y1 y2 note @2');
      expect(move(columns, 'note', 'left', { definitions })).toBe('name x1 x2 note y1 y2 @3');
    });

    it('グループごと動かす', () => {
      expect(move(columns, 'x1', 'right', { definitions, groupKey: 'x' })).toBe('name y1 y2 x1 x2 note @3');
      expect(move(columns, 'x2', 'left', { definitions, groupKey: 'x' })).toBe('x1 x2 name y1 y2 note @0');
      expect(move(columns, 'y1', 'right', { definitions, groupKey: 'y' })).toBe('name x1 x2 note y1 y2 @4');
    });
  });
});