// 追加(2.12.0 / アクセシビリティ): ツールパネルの「並び替え」のつまみ(⠿)を、引かずに ↑ / ↓ で動かします(React 版・Solid 版で共有)。
//   つまみは今まで引く操作だけで、フォーカスも受けませんでした。動かした後は、同じ列のつまみにフォーカスを残し(並べ直しで要素が
//   動くとフォーカスが外れるため、描いた後に戻す)、新しい優先順位を読み上げます。
import { formatLocaleText } from '../logic/localeText';
import type { GridLocaleText } from '../model/gridTypes.unbound';
import { announce } from './liveAnnouncer';

type SortLevelKeyEvent = Pick<
  KeyboardEvent,
  'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'preventDefault' | 'stopPropagation'
>;

export const handleSortLevelKey = (
  event: SortLevelKeyEvent,
  {
    handle,
    index,
    count,
    canMove,
    column,
    movedText,
    onMove,
  }: {
    // キーを受けたつまみ(基準 1 行 [data-sort-level] の中)。
    handle: HTMLElement;
    index: number;
    count: number;
    canMove: boolean;
    // 読み上げる列の名前。
    column: string;
    movedText: GridLocaleText['sortPanelMoved'];
    onMove: (from: number, to: number) => void;
  },
): void => {
  if ((event.key !== 'ArrowUp' && event.key !== 'ArrowDown') || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  const to = event.key === 'ArrowUp' ? index - 1 : index + 1;
  if (!canMove || to < 0 || to >= count) {
    return;
  }
  const list = handle.closest<HTMLElement>('.ssg-sort-list');
  const panel = handle.closest<HTMLElement>('[role="dialog"]');
  onMove(index, to);
  requestAnimationFrame(() => {
    const active = handle.ownerDocument.activeElement;
    if (active === null || active === handle.ownerDocument.body || active === handle) {
      list?.querySelectorAll('[data-sort-level]')[to]?.querySelector<HTMLElement>('.ssg-sort-handle')?.focus();
    }
  });
  announce(panel, formatLocaleText(movedText, { column, priority: to + 1 }));
};