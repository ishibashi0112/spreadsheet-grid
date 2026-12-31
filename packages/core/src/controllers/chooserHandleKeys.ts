// 追加(2.12.0 / アクセシビリティ): ツールパネルの「列の表示」のつまみ(⠿)を、引かずに ↑ / ↓ で動かします(React 版・Solid 版で共有。
//   「並び替え」のつまみ = controllers/sortLevelKeys と同じ作り)。つまみは role="button" なのにフォーカスを受けず、引く操作だけでした。
//   動く範囲は引いたときと同じで、区分(左に固定・固定なし・右に固定)と列のグループの中です。
import { formatLocaleText } from '../logic/localeText';
import type { GridLocaleText } from '../model/gridTypes.unbound';
import { announce } from './liveAnnouncer';

type Pane = 'left' | 'center' | 'right';
export type ChooserColumnRef = { key: string; pane: Pane };

const RESTORE_FOCUS_FRAMES = 30;

// 同じ区分の中で並べ替え、左 → 中央 → 右の順に全列のキーを並べて返します(動かないときは null = 正規化もしない)。
//   dropIndexInPane は、動かす列を除く前の並びでの差し込み先(0..その区分の件数)。引いて離したときと、つまみのキーの両方が使います。
export const computeSectionReorderedKeys = (
  items: readonly ChooserColumnRef[],
  fromKey: string,
  dropIndexInPane: number,
): string[] | null => {
  const from = items.find((item) => item.key === fromKey);
  if (!from) {
    return null;
  }
  const groups: Record<Pane, string[]> = { left: [], center: [], right: [] };
  for (const item of items) {
    groups[item.pane].push(item.key);
  }
  const source = groups[from.pane];
  const fromIndex = source.indexOf(fromKey);
  // 除くと fromIndex より後ろが 1 つ詰まるので、その分を引きます。
  const target = dropIndexInPane > fromIndex ? dropIndexInPane - 1 : dropIndexInPane;
  const to = Math.max(0, Math.min(target, source.length - 1));
  if (to === fromIndex) {
    return null;
  }
  source.splice(fromIndex, 1);
  source.splice(to, 0, fromKey);
  return [...groups.left, ...groups.center, ...groups.right];
};

export const handleChooserHandleKey = <P extends string>(
  event: Pick<
    KeyboardEvent,
    'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'preventDefault' | 'stopPropagation'
  >,
  {
    handle,
    items,
    item,
    canMove,
    clampDropIndex,
    movedText,
    onReorderColumns,
  }: {
    // キーを受けたつまみ([data-chooser-row] の行の中)。
    handle: HTMLElement;
    items: readonly (ChooserColumnRef & { pane: P })[];
    item: ChooserColumnRef & { pane: P; title: string };
    canMove: boolean;
    clampDropIndex?: ((key: string, pane: P, index: number) => number) | undefined;
    movedText: GridLocaleText['columnsMoved'];
    onReorderColumns: (orderedKeys: string[]) => void;
  },
): void => {
  if ((event.key !== 'ArrowUp' && event.key !== 'ArrowDown') || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  if (!canMove) {
    return;
  }
  const paneItems = items.filter(({ pane }) => pane === item.pane);
  const from = paneItems.findIndex(({ key }) => key === item.key);
  const up = event.key === 'ArrowUp';
  // 隣が列のグループなら、中へは入れないので飛び越えた先(動く所が見つかるまで 1 つずつ先を見る)。
  let next: string[] | null = null;
  for (let drop = up ? from - 1 : from + 2; next === null && drop >= 0 && drop <= paneItems.length; drop += up ? -1 : 1) {
    const clamped = clampDropIndex ? clampDropIndex(item.key, item.pane, drop) : drop;
    const moved = up ? clamped < from : clamped > from + 1;
    next = moved ? computeSectionReorderedKeys(items, item.key, clamped) : null;
  }
  if (next === null) {
    return;
  }
  const panel = handle.closest<HTMLElement>('[role="dialog"]');
  onReorderColumns(next);
  // 並びが変わって要素が動くとフォーカスが外れるので、描いた後に同じ列のつまみへ戻します。利用側が新しい columns を少し遅れて
  //   渡すこともあるので、しばらく(約 0.5 秒)見ます。その間に利用者がほかへ移ったらやめます。
  const { ownerDocument } = handle;
  let frames = RESTORE_FOCUS_FRAMES;
  const restoreFocus = () => {
    const active = ownerDocument.activeElement;
    if (active === null || active === ownerDocument.body) {
      Array.from(panel?.querySelectorAll<HTMLElement>('[data-chooser-row]') ?? [])
        .find((element) => element.getAttribute('data-chooser-row') === item.key)
        ?.querySelector<HTMLElement>('.ssg-chooser-handle')
        ?.focus();
      return;
    }
    frames -= 1;
    if (active === handle && frames > 0) {
      requestAnimationFrame(restoreFocus);
    }
  };
  requestAnimationFrame(restoreFocus);
  announce(panel, formatLocaleText(movedText, { column: item.title, position: next.indexOf(item.key) + 1 }));
};