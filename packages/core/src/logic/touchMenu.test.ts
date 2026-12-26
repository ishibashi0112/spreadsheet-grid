// 追加(2.10.0 / タッチ操作 touch): 長押しのメニューの中身・見出し・置き場所(純ロジック)のテストです。
import { describe, expect, it } from 'vitest';
import type { GridColumn, GridContextMenuItem, GridContextMenuParams, GridSelection } from '../model/gridTypes.unbound';
import { createDataRowNumberer } from './gridBarSummary';
import { DEFAULT_TOUCH_LOCALE_TEXT } from './localeTextTouch';
import {
  buildTouchMenu,
  describeTouchTarget,
  getTouchBarActions,
  groupTouchMenuItems,
  hasMoreTouchActions,
  placeTouchBar,
  resolveTouchSheetShift,
  resolveTouchSheetSize,
  type TouchQuickAction,
} from './touchMenu';

type Row = { id: number; name: string; price: number };
const texts = DEFAULT_TOUCH_LOCALE_TEXT;
const noop = () => {};
const heading = { heading: 'A', detail: 'B' };
const quick = (name: TouchQuickAction['name'], disabled = false): TouchQuickAction => ({
  name,
  item: { id: `ssg-${name}`, label: name, disabled, onSelect: noop },
});

describe('buildTouchMenu', () => {
  it('quick と同じ操作は残りの項目から省き、区切りを詰める', () => {
    const items: GridContextMenuItem[] = [
      { id: 'ssg-copy', label: 'コピー', onSelect: noop },
      { id: 's1', kind: 'separator' },
      { id: 'own', label: '自分の項目', onSelect: noop },
      { label: 'id の無い項目', onSelect: noop },
      { id: 's2', kind: 'separator' },
    ];
    const menu = buildTouchMenu({ quick: [quick('copy')], items, history: null, heading, texts });
    expect(menu?.items.map((item) => item.id)).toEqual(['own', undefined]);
    expect(menu?.heading).toBe('A');
    expect(menu?.detail).toBe('B');
    expect(menu !== null && hasMoreTouchActions(menu)).toBe(true);
  });

  it('元に戻す / やり直すは、どちらかができるときだけ 2 つとも並べ、できないほうは押せない', () => {
    const history = { undo: noop, redo: noop, canUndo: true, canRedo: false };
    const menu = buildTouchMenu({ quick: [], items: [], history, heading, texts });
    expect(menu?.history.map((item) => [item.label, item.disabled])).toEqual([
      ['元に戻す', false],
      ['やり直す', true],
    ]);
    expect(buildTouchMenu({ quick: [], items: [], history: { ...history, canUndo: false }, heading, texts })).toBeNull();
  });

  it('出すものが無ければ null。quick だけなら「›」は出さない。バーには押せる操作だけ', () => {
    expect(buildTouchMenu({ quick: [], items: [], history: null, heading, texts })).toBeNull();
    const menu = buildTouchMenu({ quick: [quick('cut', true), quick('copy')], items: [], history: null, heading, texts })!;
    expect(hasMoreTouchActions(menu)).toBe(false);
    expect(getTouchBarActions(menu).map((action) => action.name)).toEqual(['copy']);
  });

  it('groupTouchMenuItems は区切りごとにまとめ、空のまとまりを作らない', () => {
    const sep = { kind: 'separator' as const };
    const a = { kind: 'action' as const };
    expect(groupTouchMenuItems([sep, a, a, sep, sep, a]).map((group) => group.length)).toEqual([2, 1]);
    expect(groupTouchMenuItems([])).toEqual([]);
  });
});

describe('describeTouchTarget', () => {
  const columns: GridColumn<Row>[] = [
    { key: '__ssg_detail_toggle__', title: '', width: 100 },
    { key: 'id', title: 'ID', width: 100 },
    { key: 'name', title: '商品名', width: 100 },
    { key: 'price', title: '単価', width: 100 },
  ];
  const cell = (r0: number, c0: number, r1 = r0, c1 = c0): NonNullable<GridSelection> => ({
    type: 'cell',
    range: { start: { row: r0, col: c0 }, end: { row: r1, col: c1 } },
  });
  const describeAt = (
    row: number,
    col: number,
    ranges: NonNullable<GridSelection>[],
    options: { text?: string; skip?: number[]; gutter?: boolean; selected?: boolean } = {},
  ) => {
    const target = options.gutter
      ? { type: 'rowHeader', rowIndex: row, rowKey: row, row: {} }
      : { type: 'cell', rowIndex: row, colIndex: col, rowKey: row, row: {}, column: columns[col], value: 1 };
    return describeTouchTarget({
      params: {
        target,
        selectionRanges: ranges,
        isTargetSelected: options.selected ?? true,
      } as unknown as GridContextMenuParams<Row>,
      orderedColumns: columns,
      rowNumberer: createDataRowNumberer(options.skip),
      rowCount: 100,
      columnName: (column) => column.title ?? column.key,
      cellText: options.text ?? '1,200',
      texts,
    });
  };

  it('1 つのセルは値と場所。空のセルは「空のセル」', () => {
    expect(describeAt(2, 3, [cell(2, 3)])).toEqual({ heading: '1,200', detail: '単価 ・ 3 行目' });
    expect(describeAt(2, 3, [cell(2, 3)], { text: '' }).heading).toBe('空のセル');
    // 範囲の外(編集中に開いたとき)は、押したセルだけ。
    expect(describeAt(2, 3, [cell(0, 1, 9, 3)], { selected: false }).heading).toBe('1,200');
  });

  it('いくつかのセルは数と場所。合成列とラベル行は数えない', () => {
    expect(describeAt(2, 2, [cell(1, 2, 4, 3)])).toEqual({ heading: '8 セルを選択中', detail: '商品名〜単価 ・ 2〜5 行目' });
    expect(describeAt(2, 1, [cell(2, 0, 3, 1)])).toEqual({ heading: '2 セルを選択中', detail: 'ID ・ 3〜4 行目' });
    // 2 行目(番号 1)がラベル行なら、数にも番号にも入れない。
    expect(describeAt(2, 2, [cell(0, 2, 2, 2)], { skip: [1] })).toEqual({
      heading: '2 セルを選択中',
      detail: '商品名 ・ 1〜2 行目',
    });
  });

  it('列の選択は全体の行の数、離れた範囲は重なりを除いた数だけ', () => {
    expect(describeAt(2, 2, [{ type: 'col', startCol: 2, endCol: 2 }])).toEqual({
      heading: '100 セルを選択中',
      detail: '商品名 ・ 1〜100 行目',
    });
    expect(describeAt(0, 1, [cell(0, 1, 1, 2), cell(1, 2, 2, 3)])).toEqual({ heading: '7 セルを選択中', detail: '' });
  });

  it('行番号からは行の番号', () => {
    expect(describeAt(4, 0, [], { gutter: true, selected: false })).toEqual({ heading: '5 行目', detail: '' });
    expect(
      describeAt(4, 0, [{ type: 'row', startRow: 3, endRow: 6 }], { gutter: true }),
    ).toEqual({ heading: '4〜7 行目', detail: '' });
  });
});

describe('置き場所', () => {
  const screen = { left: 0, top: 0, right: 390, bottom: 700 };
  const bar = { width: 200, height: 46 };

  it('バーは選んだセルの上、入らなければ下、どちらも入らなければ見えている上端に重ねる', () => {
    expect(placeTouchBar({ left: 100, top: 300, right: 200, bottom: 340 }, bar, screen)).toEqual({
      left: 50,
      top: 300 - 14 - 46,
      tip: 100,
      below: false,
    });
    expect(placeTouchBar({ left: 100, top: 40, right: 200, bottom: 80 }, bar, screen)).toMatchObject({ top: 102, below: true });
    expect(placeTouchBar({ left: 100, top: 10, right: 200, bottom: 690 }, bar, screen)).toMatchObject({ top: 18, below: false });
  });

  it('画面の端では中へ寄せ、画面より広いバーは左端から', () => {
    const left = placeTouchBar({ left: 0, top: 300, right: 40, bottom: 340 }, bar, screen);
    expect(left).toMatchObject({ left: 8, tip: 18 });
    const right = placeTouchBar({ left: 360, top: 300, right: 600, bottom: 340 }, bar, screen);
    expect(right).toMatchObject({ left: 390 - 8 - 200, tip: 182 });
    expect(placeTouchBar({ left: 0, top: 300, right: 40, bottom: 340 }, { width: 500, height: 46 }, screen).left).toBe(8);
  });

  it('シートの大きさ: 高さは 44%(最大 380px)、低い画面では 200px まで、幅は 520px まで', () => {
    const sizeOf = (right: number, bottom: number) => resolveTouchSheetSize({ left: 0, top: 0, right, bottom }, null);
    expect(resolveTouchSheetSize(screen, null)).toEqual({ left: 0, width: 390, maxHeight: 308, beside: false });
    expect(sizeOf(1000, 1200)).toEqual({ left: 240, width: 520, maxHeight: 380, beside: false });
    // 縦向きで画面のキーボードが出ているとき。
    expect(sizeOf(390, 360).maxHeight).toBe(200);
    expect(sizeOf(390, 150).maxHeight).toBe(142);
  });

  it('横向きのスマホでは、選んだセルに重ならない側の端に置き、高さは画面いっぱいまで', () => {
    const landscape = { left: 0, top: 0, right: 844, bottom: 390 };
    const at = (left: number, right: number) => resolveTouchSheetSize(landscape, { left, top: 100, right, bottom: 140 });
    expect(at(100, 200)).toEqual({ left: 844 - 8 - 360, width: 360, maxHeight: 382, beside: true });
    expect(at(600, 700).left).toBe(8);
    // 両方に重なる・どちらにも重ならないときは、重なりの少ない側(同じなら右)。
    expect(at(300, 700).left).toBe(8);
    expect(at(0, 844).left).toBe(476);
    expect(at(400, 440).left).toBe(476);
    expect(resolveTouchSheetSize(landscape, null).left).toBe(476);
    // 小さい画面では幅を 46% に。
    expect(resolveTouchSheetSize({ left: 0, top: 0, right: 600, bottom: 320 }, null)).toMatchObject({ width: 276, left: 316 });
  });

  it('シートに隠れるセルの分だけ表を上へずらし、画面の上へは出さない', () => {
    // 隠れないならずらさない。
    expect(resolveTouchSheetShift({ left: 0, top: 100, right: 50, bottom: 140 }, 400, 60, screen)).toEqual({ shift: 0, clip: 0 });
    // 下のセルは、シートの 20px 上まで。表の元の枠の上で切る。
    expect(resolveTouchSheetShift({ left: 0, top: 500, right: 50, bottom: 540 }, 400, 60, screen)).toEqual({ shift: 160, clip: 160 });
    // 高い範囲は、上端が画面から出ない所まで。
    expect(resolveTouchSheetShift({ left: 0, top: 100, right: 50, bottom: 690 }, 400, 60, screen)).toEqual({ shift: 92, clip: 36 });
  });
});