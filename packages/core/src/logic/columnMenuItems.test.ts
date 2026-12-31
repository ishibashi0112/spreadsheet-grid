// 追加(2.4.0 / ポップアップの差し替え口の 2 回目): 列メニューの項目(出す条件・並び・区切り・押せるか・選ばれているか・押したときの
//   動き)を固定します。React 版・Solid 版の内製の列メニューと renderMenu の ctx.items が同じ項目を使います。
import { describe, expect, it, vi } from 'vitest';
import { buildColumnMenuItems, type ColumnMenuItemsInput } from './columnMenuItems';
import { DEFAULT_GRID_LOCALE_TEXT } from './localeText';
import { DEFAULT_COLUMN_MENU_LOCALE_TEXT } from './localeTextFeatures';
import type { GridMenuActionItem, GridMenuItem, GridMenuSubmenuItem } from '../model/gridTypes.unbound';

const texts = { ...DEFAULT_GRID_LOCALE_TEXT, ...DEFAULT_COLUMN_MENU_LOCALE_TEXT } as ColumnMenuItemsInput['texts'];

const base = (overrides: Partial<ColumnMenuItemsInput> = {}): ColumnMenuItemsInput => ({
  texts,
  columnKey: 'qty',
  canFilter: false,
  onOpenFilter: vi.fn(),
  canSort: false,
  sortDirection: null,
  onSortChange: vi.fn(),
  canManageFilters: false,
  pinned: undefined,
  canChangePinned: true,
  onPinnedChange: vi.fn(),
  canResetColumns: true,
  onResetColumns: vi.fn(),
  ...overrides,
});

const ids = (items: GridMenuItem[]) => items.map((item) => item.id);
const action = (items: GridMenuItem[], id: string) => items.find((item) => item.id === id) as GridMenuActionItem;

describe('buildColumnMenuItems', () => {
  it('いちばん少ない形は 列の固定 と 列のリセット だけ', () => {
    expect(ids(buildColumnMenuItems(base()))).toEqual(['pin', 'resetColumns']);
  });

  it('全部ある形の並びと区切り(内製の列メニューと同じ)', () => {
    const items = buildColumnMenuItems(
      base({
        columnGroupToggles: [{ key: 'q1', label: '「Q1」を閉じる', open: true }],
        onToggleColumnGroup: vi.fn(),
        canFilter: true,
        canSort: true,
        onOpenSortManager: vi.fn(),
        canManageFilters: true,
        onOpenFilterManager: vi.fn(),
        onGroupByColumn: vi.fn(),
        onUngroup: vi.fn(),
        onAutosizeColumn: vi.fn(),
        onAutosizeAllColumns: vi.fn(),
        onOpenColumnChooser: vi.fn(),
      }),
    );
    expect(ids(items)).toEqual([
      'columnGroup:q1',
      'separator-columnGroup',
      'filter',
      'separator-filter',
      'sortAscending',
      'sortDescending',
      'manageSort',
      'manageFilters',
      'separator-sort',
      'groupBy',
      'ungroup',
      'separator-grouping',
      'pin',
      'autosize',
      'autosizeAll',
      'columns',
      'resetColumns',
    ]);
    expect(items.flatMap((item) => (item.kind === 'action' ? [item.label] : []))).toContain('フィルター…');
  });

  it('区切り: 並べ替えが無くてもフィルターを管理…があれば区切り、どちらも無ければ無し', () => {
    expect(ids(buildColumnMenuItems(base({ canManageFilters: true, onOpenFilterManager: vi.fn() })))).toEqual([
      'manageFilters',
      'separator-sort',
      'pin',
      'resetColumns',
    ]);
    // フィルターを管理…はツールパネル(onOpenFilterManager)が無ければ出さない。
    expect(ids(buildColumnMenuItems(base({ canManageFilters: true })))).toEqual(['pin', 'resetColumns']);
    // 並び替えを管理…は並べ替えができるときだけ。
    expect(ids(buildColumnMenuItems(base({ onOpenSortManager: vi.fn() })))).toEqual(['pin', 'resetColumns']);
  });

  it('幅の自動調整は 2 つの処理がそろったときだけ', () => {
    expect(ids(buildColumnMenuItems(base({ onAutosizeColumn: vi.fn() })))).toEqual(['pin', 'resetColumns']);
  });

  it('列のグループの開閉は onToggleColumnGroup があり、開閉できるグループがあるときだけ', () => {
    expect(ids(buildColumnMenuItems(base({ columnGroupToggles: [{ key: 'q1', label: 'x', open: true }] })))).toEqual([
      'pin',
      'resetColumns',
    ]);
    expect(ids(buildColumnMenuItems(base({ columnGroupToggles: [], onToggleColumnGroup: vi.fn() })))).toEqual([
      'pin',
      'resetColumns',
    ]);
  });

  it('押したときの動き(select)は渡した処理を呼ぶ', () => {
    const input = base({
      canFilter: true,
      canSort: true,
      columnGroupToggles: [{ key: 'q1', label: 'x', open: true }],
      onToggleColumnGroup: vi.fn(),
      onAutosizeColumn: vi.fn(),
      onAutosizeAllColumns: vi.fn(),
    });
    const items = buildColumnMenuItems(input);
    action(items, 'filter').select();
    expect(input.onOpenFilter).toHaveBeenCalledTimes(1);
    action(items, 'sortDescending').select();
    expect(input.onSortChange).toHaveBeenCalledWith('desc');
    action(items, 'columnGroup:q1').select();
    expect(input.onToggleColumnGroup).toHaveBeenCalledWith('q1', false);
    action(items, 'autosize').select();
    expect(input.onAutosizeColumn).toHaveBeenCalledWith('qty');
    action(items, 'resetColumns').select();
    expect(input.onResetColumns).toHaveBeenCalledTimes(1);
  });

  it('昇順 / 降順は今の向きに checked', () => {
    const items = buildColumnMenuItems(base({ canSort: true, sortDirection: 'asc' }));
    expect(action(items, 'sortAscending').checked).toBe(true);
    expect(action(items, 'sortDescending').checked).toBe(false);
    expect(action(items, 'sortAscending').name).toBe('sortAscending');
  });

  it('列の固定の小メニュー: 今の固定に checked、固定を変えられない表は押せない形と理由', () => {
    const input = base({ pinned: 'left' });
    const pin = buildColumnMenuItems(input).find((item) => item.kind === 'submenu') as GridMenuSubmenuItem;
    expect(pin.name).toBe('pin');
    expect(pin.label).toBe('列の固定');
    expect(pin.hint).toBeUndefined();
    expect(pin.items.map((item) => [item.id, (item as GridMenuActionItem).checked])).toEqual([
      ['pinNone', false],
      ['pinLeft', true],
      ['pinRight', false],
    ]);
    (pin.items[2] as GridMenuActionItem).select();
    expect(input.onPinnedChange).toHaveBeenCalledWith('qty', 'right');
    (pin.items[0] as GridMenuActionItem).select();
    expect(input.onPinnedChange).toHaveBeenLastCalledWith('qty', undefined);

    const locked = base({ canChangePinned: false });
    const lockedPin = buildColumnMenuItems(locked).find((item) => item.kind === 'submenu') as GridMenuSubmenuItem;
    expect(lockedPin.hint).toBe('この表では列の固定を変えられません');
    for (const item of lockedPin.items as GridMenuActionItem[]) {
      expect(item.disabled).toBe(true);
      expect(item.hint).toBe('この表では列の固定を変えられません');
      item.select();
    }
    expect(locked.onPinnedChange).not.toHaveBeenCalled();
  });

  it('左へ移動 / 右へ移動: 渡したときだけ。端では押せない形で、グループごとの項目は動かせるものだけ(2.12.0)', () => {
    const onMoveColumn = vi.fn();
    const columnMoves = [
      { canMoveLeft: false, canMoveRight: true },
      { groupKey: 'y', groupTitle: '年度', canMoveLeft: false, canMoveRight: false },
      { groupKey: 'q1', groupTitle: 'Q1', canMoveLeft: true, canMoveRight: false },
    ];
    expect(ids(buildColumnMenuItems(base({ columnMoves })))).toEqual(['pin', 'resetColumns']);
    const items = buildColumnMenuItems(base({ columnMoves, onMoveColumn }));
    expect(ids(items)).toEqual(['pin', 'moveLeft', 'moveRight', 'moveLeft:q1', 'moveRight:q1', 'resetColumns']);
    expect(action(items, 'moveLeft')).toMatchObject({ label: '左へ移動', shortcut: 'Alt+Shift+←', disabled: true, name: 'moveLeft' });
    expect(action(items, 'moveRight')).toMatchObject({ label: '右へ移動', shortcut: 'Alt+Shift+→', disabled: false });
    expect(action(items, 'moveLeft:q1')).toMatchObject({ label: 'Q1 を左へ移動', disabled: false, name: 'moveGroupLeft' });
    expect(action(items, 'moveLeft:q1').shortcut).toBeUndefined();
    action(items, 'moveLeft').select();
    expect(onMoveColumn).not.toHaveBeenCalled();
    action(items, 'moveRight').select();
    action(items, 'moveLeft:q1').select();
    expect(onMoveColumn.mock.calls).toEqual([
      ['right', undefined],
      ['left', 'q1'],
    ]);
    const mac = buildColumnMenuItems(base({ columnMoves, onMoveColumn, isMac: true }));
    expect(action(mac, 'moveRight').shortcut).toBe('⌥⇧→');
  });

  it('列の幅… は渡したときだけ。列の固定・移動の後、自動調整の前(2.12.0)', () => {
    const onOpenColumnWidth = vi.fn();
    const items = buildColumnMenuItems(
      base({
        onOpenColumnWidth,
        onMoveColumn: vi.fn(),
        columnMoves: [{ canMoveLeft: true, canMoveRight: true }],
        onAutosizeColumn: vi.fn(),
        onAutosizeAllColumns: vi.fn(),
      }),
    );
    const order = ids(items);
    expect(order.slice(0, order.indexOf('columnWidth') + 2)).toEqual(['pin', 'moveLeft', 'moveRight', 'columnWidth', 'autosize']);
    action(items, 'columnWidth').select();
    expect(onOpenColumnWidth).toHaveBeenCalledTimes(1);
  });

  it('列のリセットは onColumnsChange が無い表では押せない形(理由は hint)', () => {
    const input = base({ canResetColumns: false });
    const reset = action(buildColumnMenuItems(input), 'resetColumns');
    expect(reset.disabled).toBe(true);
    expect(reset.hint).toBe('この表では列をリセットできません');
    reset.select();
    expect(input.onResetColumns).not.toHaveBeenCalled();
    expect(action(buildColumnMenuItems(base()), 'resetColumns').hint).toBe(DEFAULT_GRID_LOCALE_TEXT.resetColumnsHint);
  });
});