// 追加(2.4.0 / ポップアップの差し替え口の 2 回目): 右クリックのメニューの中身を描く口(renderMenu / renderMenuItem)へ渡す項目を
//   作ります(React 非依存。React 版・Solid 版の CellContextMenuPopover が使う)。
//   - 項目は getContextMenuItems が返した項目(標準の項目の名前を広げた後)そのままの並びで、形だけ口の形(GridMenuItem)へそろえます。
//   - 標準の項目(id が 'ssg-copy' など)には名前(name)を付けます。足した項目には付けません(id で見分ける)。
//   - select() は内製のメニューで押したときと同じ(onSelect の後に閉じる)。押せない項目では何もしません(描く側が
//     aria-disabled にした項目を押しても動かない)。
//   - custom の項目は内製のメニューと同じく render({ close }) を呼んだ中身を content に入れます。
import type { GridContextMenuItem, GridMenuActionItem, GridMenuItem, GridMenuItemName } from '../model/gridTypes.unbound';

// 標準の項目の id → 名前(engine/standardContextMenu と logic/changeTracking の REVERT_ID)。
const STANDARD_ITEM_NAMES: Readonly<Record<string, GridMenuItemName>> = {
  'ssg-cut': 'cut',
  'ssg-copy': 'copy',
  'ssg-paste': 'paste',
  'ssg-insert-row-above': 'insertRowAbove',
  'ssg-insert-row-below': 'insertRowBelow',
  'ssg-delete-rows': 'deleteRows',
  'ssg-clear-contents': 'clearContents',
  'ssg-note': 'note',
  'ssg-note-delete': 'noteDelete',
  'ssg-filter-by-value': 'filterByValue',
  'ssg-sort-ascending': 'sortAscending',
  'ssg-sort-descending': 'sortDescending',
  'ssg-revert-cell': 'revertChanges',
  'ssg-revert-row': 'revertChanges',
  'ssg-revert-selection': 'revertChanges',
};

export const resolveContextMenuItemName = (id: string | undefined): GridMenuItemName | undefined =>
  id === undefined ? undefined : STANDARD_ITEM_NAMES[id];

// 利用者の関数を呼ぶ包み(Solid 版は自分のフレームで呼ぶ = primitives/userCallback の callInOwnFrame)。
export type InvokeUserCallback = (fn: () => void) => void;
const invokeDirectly: InvokeUserCallback = (fn) => {
  fn();
};

// 押せる項目 1 つを口の形へ(renderMenuItem だけを書いた表は、custom の項目の render を呼ばないようにこちらだけを使う)。
export const toContextMenuSlotAction = (
  item: Extract<GridContextMenuItem, { onSelect: unknown }>,
  index: number,
  close: () => void,
  invoke: InvokeUserCallback = invokeDirectly,
): GridMenuActionItem => {
  const disabled = item.disabled ?? false;
  const name = resolveContextMenuItemName(item.id);
  return {
    kind: 'action',
    id: item.id ?? `item-${index}`,
    ...(name !== undefined ? { name } : null),
    label: item.label,
    ...(item.icon !== undefined ? { icon: item.icon } : null),
    ...(item.shortcut !== undefined ? { shortcut: item.shortcut } : null),
    disabled,
    danger: item.danger ?? false,
    select: () => {
      if (disabled) {
        return;
      }
      invoke(item.onSelect);
      close();
    },
  };
};

export const toContextMenuSlotItems = (
  items: readonly GridContextMenuItem[],
  close: () => void,
  invoke: InvokeUserCallback = invokeDirectly,
): GridMenuItem[] =>
  items.map((item, index): GridMenuItem => {
    const id = item.id ?? `item-${index}`;
    if (item.kind === 'separator') {
      return { kind: 'separator', id };
    }
    if (item.kind === 'label') {
      return { kind: 'label', id, label: item.label };
    }
    if (item.kind === 'custom') {
      // 中身は読んだときに作ります(口が使わない項目や、口が undefined を返して内製の中身に戻るときに、利用側の render を
      //   余分に呼ばない。Solid 版では読んだ側の持ち主の下で作られ、一緒に片付く。2.4.0 の見直し)。
      const render = item.render;
      return {
        kind: 'custom',
        id,
        get content() {
          return render({ close });
        },
      };
    }
    return toContextMenuSlotAction(item, index, close, invoke);
  });