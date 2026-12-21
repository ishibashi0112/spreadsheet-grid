// 追加(2.3.0 / ポップアップの差し替え口の 1 回目): 候補の行(select・検索つき・複数・時刻の一覧)の箱のクラスと高さ、renderOption
//   で描く中身です(React 版の editors/optionRows.ts)。行の高さは表の props optionHeight(core logic/selectEditorState の
//   resolveSelectOptionRowHeight)で、仮想化の位置と同じ値を CSS にも渡します。renderOption で描いた行は中身を縦の真ん中に
//   そろえる(--custom)。
import { createMemo } from 'solid-js';
import type { JSX } from '@solidjs/web';
import type { GridOptionContext } from '@ishibashi0112/spreadsheet-grid-core';
import { OPTION_CONTEXT_KEYS } from '../context/popupSlots';
import { createLiveObject } from '../primitives/liveObject';
import { px } from '../primitives/style';

export const optionRowClass = (highlighted: boolean, custom: boolean, checked = false) => [
  'ssg-select-editor-option',
  {
    'ssg-select-editor-option--highlighted': highlighted,
    'ssg-select-editor-option--checked': checked,
    'ssg-select-editor-option--custom': custom,
  },
];

export const optionRowStyle = (rowHeight: number, top: number | undefined, custom: boolean): JSX.CSSProperties => ({
  top: top !== undefined ? px(top) : undefined,
  height: px(rowHeight),
  'line-height': custom ? undefined : px(rowHeight),
});

type OptionRowContentProps = {
  // 表の renderOption(memo で受けた関数)。外した直後に読み直されても描かない(本番の変換の <Show> の三項演算で、部品が
  //   片付く前に memo が読み直されることがある = primitives/heldValue の説明)。
  render: () => ((ctx: GridOptionContext) => JSX.Element) | undefined;
  context: () => GridOptionContext;
};

// renderOption の中身。ctx の値は読んだときに引く形(バーの renderTopBar・renderCell と同じ): JSX の中で読んだ値はその場で
//   追従し、関数の本体で読んだ値(引数の分割代入も)はそれが変わったときに関数を呼び直します。行は位置で使い回す(keyed={false})
//   ので、スクロールで行に入る候補が替わったときも同じ ctx の値が替わります。
export function OptionRowContent(props: OptionRowContentProps): JSX.Element {
  const live = createLiveObject(OPTION_CONTEXT_KEYS, () => props.context());
  const content = createMemo(() => {
    const render = props.render();
    return render ? render(live) : undefined;
  });
  return <>{content()}</>;
}