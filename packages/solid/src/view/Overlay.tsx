// アクティブセルの枠 / 選択範囲の塗り。React 版の ActiveCellOverlay.tsx / SelectionOverlay.tsx と同じ DOM と class。
import { Show, createMemo } from 'solid-js';
import { sameFields } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/memo';
import type { GridResolvedSlot } from '../model/gridTypes';
import { createHeldValue } from '../primitives/heldValue';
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
  // 変更(2.0.0 段 4 / B1): 中では最後に出ていた矩形を読みます(primitives/heldValue)。行を props から直接読むようにした後、利用者の
  //   保存(action)の間にスクロールすると、矩形が null になった直後に片付く前の中の描き方が読み直され、<Show> の値の読み取りが
  //   例外になっていた(本番のビルドの lowerShow と同じ形)。
  const shown = createHeldValue(rect);
  return (
    <Show when={rect()}>
      <div
        class={[props.class, props.slot?.className]}
        style={{
          ...props.slot?.style,
          position: 'absolute',
          left: px(props.leadingWidth + shown().left),
          top: px(props.headerHeight + shown().top - props.baseOffset),
          width: px(shown().width),
          height: px(shown().height),
        }}
      />
    </Show>
  );
}