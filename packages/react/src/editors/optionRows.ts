// 追加(2.3.0 / ポップアップの差し替え口の 1 回目): 候補の行(select・検索つき・複数・時刻の一覧)の箱のクラスと高さです。行の高さは
//   表の props optionHeight(core logic/selectEditorState の resolveSelectOptionRowHeight)で、仮想化の位置と同じ値を CSS にも渡します。
//   renderOption で描いた行は中身を縦の真ん中にそろえる(--custom)。
import type { CSSProperties } from 'react';
import { cx } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/cx';

export const optionRowClassName = (highlighted: boolean, custom: boolean, checked = false): string =>
  cx(
    'ssg-select-editor-option',
    highlighted && 'ssg-select-editor-option--highlighted',
    checked && 'ssg-select-editor-option--checked',
    custom && 'ssg-select-editor-option--custom',
  );

// 変更(別視点の見直し R-低6): 高さを style で渡すのは renderOption か optionHeight を書いた表だけ。書かない表は今までどおり CSS の
//   28px / 44px(同じ値)に任せる(利用側の CSS で行の高さを上書きしている表を変えない)。
export const optionRowStyle = (
  rowHeight: number,
  top: number | undefined,
  custom: boolean,
  explicitHeight: boolean,
): CSSProperties | undefined =>
  custom || explicitHeight
    ? {
        ...(top !== undefined ? { top } : null),
        height: rowHeight,
        ...(custom ? null : { lineHeight: `${rowHeight}px` }),
      }
    : top !== undefined
      ? { top }
      : undefined;