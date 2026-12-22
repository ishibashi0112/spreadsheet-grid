// 追加(2.4.0 / ポップアップの差し替え口の 2 回目): 右クリックのメニューの項目を口の形(GridMenuItem)へそろえる処理を固定します。
import { describe, expect, it, vi } from 'vitest';
import { resolveContextMenuItemName, toContextMenuSlotAction, toContextMenuSlotItems } from './contextMenuSlot';
import type { GridContextMenuItem, GridMenuActionItem } from '../model/gridTypes.unbound';

describe('toContextMenuSlotItems', () => {
  it('種類ごとの形・標準の項目の名前・id の無い項目の id', () => {
    const close = vi.fn();
    const render = vi.fn(({ close: closeMenu }: { close: () => void }) => ({ drawn: closeMenu }));
    const items: GridContextMenuItem[] = [
      { id: 'ssg-copy', label: 'コピー', shortcut: 'Ctrl+C', onSelect: vi.fn() },
      { kind: 'separator' },
      { kind: 'label', label: '見出し' },
      { label: '自分の項目', icon: '★', danger: true, onSelect: vi.fn() },
      { kind: 'custom', id: 'mine', render },
    ];
    const slot = toContextMenuSlotItems(items, close);
    expect(slot.map((item) => [item.kind, item.id])).toEqual([
      ['action', 'ssg-copy'],
      ['separator', 'item-1'],
      ['label', 'item-2'],
      ['action', 'item-3'],
      ['custom', 'mine'],
    ]);
    const copy = slot[0] as GridMenuActionItem;
    expect(copy).toMatchObject({ name: 'copy', label: 'コピー', shortcut: 'Ctrl+C', disabled: false, danger: false });
    const mine = slot[3] as GridMenuActionItem;
    expect(mine.name).toBeUndefined();
    expect(mine).toMatchObject({ icon: '★', danger: true });
    // custom の中身は読んだときに作る(口が使わないときに利用側の render を呼ばない。2.4.0 の見直し)。
    expect(render).not.toHaveBeenCalled();
    const custom = slot[4] as { kind: 'custom'; content: unknown };
    expect(custom.content).toEqual({ drawn: close });
    expect(render).toHaveBeenCalledTimes(1);
    expect(render).toHaveBeenCalledWith({ close });
  });

  it('select は onSelect の後に閉じる。押せない項目は何もしない。invoke で包める', () => {
    const close = vi.fn();
    const onSelect = vi.fn();
    const order: string[] = [];
    const invoke = vi.fn((fn: () => void) => {
      order.push('invoke');
      fn();
    });
    const item = toContextMenuSlotAction({ label: 'A', onSelect: () => { onSelect(); order.push('select'); } }, 0, () => {
      close();
      order.push('close');
    }, invoke);
    item.select();
    expect(order).toEqual(['invoke', 'select', 'close']);
    const disabled = toContextMenuSlotAction({ label: 'B', disabled: true, onSelect }, 1, close);
    disabled.select();
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('標準の項目の名前(取り消しの 3 つは revertChanges)', () => {
    expect(resolveContextMenuItemName('ssg-revert-row')).toBe('revertChanges');
    expect(resolveContextMenuItemName('ssg-note-delete')).toBe('noteDelete');
    expect(resolveContextMenuItemName('other')).toBeUndefined();
    expect(resolveContextMenuItemName(undefined)).toBeUndefined();
  });
});