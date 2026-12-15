// アクティブセルの枠 / 選択範囲の塗り。React 版の ActiveCellOverlay.tsx / SelectionOverlay.tsx と同じ DOM と class。
import { Show, createMemo } from 'solid-js';
import { sameFields } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/memo';
import type { GridResolvedSlot } from '../model/gridTypes';
import { px } from '../primitives/style';

export type OverlayRect = { left: number; top: number; width: number; height: number };

type OverlayProps = {
  class: string;
  slot?: GridResolvedSlot | undefined;
  rect: OverlayRect | null;
  headerHeight: number;
  leadingWidth: number;
  baseOffset: number;
};

export function Overlay(props: OverlayProps) {
  // 変更(2.0.0 / Solid の流儀 段 3): 矩形は中身が同じなら前のオブジェクトのまま受けます(置き場所は描くたびに新しいオブジェクトで
  //   求まるので、そのまま <Show when> に渡すと条件の memo が毎回変わる = 開発時の UNSTABLE_MEMO_OUTPUT)。
  const rect = createMemo(() => props.rect, { equals: sameFields });
  return (
    <Show when={rect()}>
      {(rect) => (
        <div
          class={[props.class, props.slot?.className]}
          style={{
            ...props.slot?.style,
            position: 'absolute',
            left: px(props.leadingWidth + rect().left),
            top: px(props.headerHeight + rect().top - props.baseOffset),
            width: px(rect().width),
            height: px(rect().height),
          }}
        />
      )}
    </Show>
  );
}