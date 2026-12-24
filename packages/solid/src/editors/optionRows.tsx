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

// 変更(別視点の見直し R-低6): 高さを style で渡すのは renderOption か optionHeight を書いた表だけ。書かない表は今までどおり CSS の
//   28px / 44px(同じ値)に任せる(利用側の CSS で行の高さを上書きしている表を変えない)。React 版と同じ。
export const optionRowStyle = (
  rowHeight: number,
  top: number | undefined,
  custom: boolean,
  explicitHeight: boolean,
): JSX.CSSProperties => ({
  top: top !== undefined ? px(top) : undefined,
  height: custom || explicitHeight ? px(rowHeight) : undefined,
  'line-height': !custom && explicitHeight ? px(rowHeight) : undefined,
});

// renderOption の中身。ctx の値は読んだときに引く形(バーの renderTopBar・renderCell と同じ): JSX の中で読んだ値はその場で
//   追従し、関数の本体で読んだ値(引数の分割代入も)はそれが変わったときに関数を呼び直します。行は位置で使い回す(keyed={false})
//   ので、スクロールで行に入る候補が替わったときも同じ ctx の値が替わります。
type OptionRange = readonly [number, number] | undefined;
const sameRange = (a: OptionRange, b: OptionRange): boolean =>
  a === b || (a !== undefined && b !== undefined && a[0] === b[0] && a[1] === b[1]);
const sameMatch = (a: GridOptionContext['match'], b: GridOptionContext['match']): boolean =>
  a === b || (a !== null && b !== null && sameRange(a.label, b.label) && sameRange(a.description, b.description));
// 候補は渡した候補そのものなので同じ参照のことが多い。時刻の一覧は毎回 { value, label } を作るので中身(1 段)で比べる。
const sameOption = (a: GridOptionContext['option'], b: GridOptionContext['option']): boolean => {
  if (a === b) {
    return true;
  }
  const keys = Object.keys(a) as (keyof typeof a)[];
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
};

// 変更(2.8.0): 部品から、行ごとに作る memo に変えました。undefined のとき(renderOption が無い・undefined を返した)は、呼ぶ側が標準の
//   中身と標準の行のクラスで描きます。renderOption の無い表では ctx を作りません。
export function createOptionContent(
  render: () => ((ctx: GridOptionContext) => JSX.Element) | undefined,
  readContext: () => GridOptionContext,
): () => JSX.Element {
  const live = createMemo(() => (render() ? createLiveOption(readContext) : null));
  return createMemo(() => {
    const draw = render();
    const ctx = live();
    return draw && ctx ? draw(ctx) : undefined;
  });
}

const createLiveOption = (readContext: () => GridOptionContext): GridOptionContext => {
  // 変更(別視点の見直し S-低2): 行の ctx を作り直すたび(↑ ↓ でハイライトが動く)に match と時刻の一覧の option が新しい
  //   オブジェクトになり、ctx.match / ctx.option を読んだ中身まで描き直していた。中身が同じなら前のものを使い回します。
  const context = createMemo<GridOptionContext>((previous) => {
    const next = readContext();
    if (previous === undefined) {
      return next;
    }
    const option = sameOption(previous.option, next.option) ? previous.option : next.option;
    const match = sameMatch(previous.match, next.match) ? previous.match : next.match;
    return option === next.option && match === next.match ? next : { ...next, option, match };
  });
  return createLiveObject(OPTION_CONTEXT_KEYS, context);
};