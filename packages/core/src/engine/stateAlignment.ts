// 追加(2.0.0 / Solid の流儀 SI-2・SI-4。記録は docs/audits/2026-12-15-solid-idioms/README.md): 表の状態(アクティブセル・選択・
//   編集しているセル・ページなど)を、今の行の並びに合わせ直した値として「導く」仕組みです(React 非依存)。
//
// これまでは、行の並び(rows・絞り込み・並べ替え・ページ)が変わると、描いた後の effect(React のレイアウト effect / effect、
//   Solid の effect)の中で「アクティブセルを行に付いていかせる」「はみ出した選択を詰める」などの action を store へ書き戻し、
//   もう 1 回描いていました。Solid 2.0 の公式の手引き(solid-js 同梱の skills/solid-2.0・reactivity-diagnostics)はこの形を
//   「effect が自分の読む値を書く」(EFFECT_WRITES_OWN_SOURCE / EFFECT_RELAY_TEAR)として、導く値(memo)にするか書くときに
//   整えるよう勧めます。React の手引き「You Might Not Need an Effect」も同じです。
//
// 作り:
//   - store は利用者の操作と命令の結果だけを持ちます(getRawState)。
//   - シェルは描くときに align(持っている値, 今の描画の入力) を呼び、今の行の並びに合わせ直した値で描きます。合わせ直しは
//     前に導いた値から続けて畳み込みます(前の並びと今の並びを比べて付いていく = 前の値を受け取る memo。Solid の書ける
//     派生 signal `createSignal(fn)` の「前の値から導き、書けば上書きする」と同じ形)。
//   - store の dispatch は導いた値(present)へ action を当てます(書くときに整える)。結果が導いた値と同じなら持っている値を
//     変えません。
//   - 合わせ直しの中身(steps)は、これまで effect から呼んでいたコントローラの処理そのものです。dispatch は store ではなく
//     導いている途中の値へ当て、書き戻しがあれば steps をもう 1 回まわします(これまでの「書き戻す → もう 1 回描く → effect が
//     もう 1 回走る」と同じ順で、同じ結果になるように。React 版の動きを 1.21 と変えないため)。
//   - steps は同じ入力では呼びません(前の結果を返す。React の StrictMode の 2 回の描画や、Solid の memo の読み直しで、
//     コントローラが前の値と比べる控えを二重に進めないため)。
//   - DOM を測る・利用者へ知らせる・利用者の rows を書く処理は、今までどおり描いた後の effect に残します(導く値に入れない)。
import type { GridUiAction } from '../model/gridActions';
import type { GridUiState } from '../model/gridTypes.unbound';

export type GridAlignmentContext<I> = {
  inputs: I;
  // 導いている途中の値。
  getUiState: () => GridUiState;
  // 導いている途中の値へ action を当てます(store へは書かない)。
  dispatch: (action: GridUiAction) => void;
};

// 1 つの合わせ直し。inputs と途中の値を読み、要れば dispatch します。
export type GridAlignmentStep<I> = (context: GridAlignmentContext<I>) => void;

export type GridStateAligner<I> = {
  // 持っている値(raw)を今の描画の入力で合わせ直した値。raw と入力が前と同じなら前の結果(同じ参照)を返します。
  align: (raw: GridUiState, inputs: I) => GridUiState;
  // 持っている値から今の状態を(最後に描いた入力で)。raw が最後に導いた元と同じなら導いた値、違えば raw のまま
  //   (描く前に dispatch が続いたとき。次の描画で合わせ直す = これまでの effect と同じ)。
  present: (raw: GridUiState) => GridUiState;
};

// 書き戻しが続いたときに steps をまわす回数の上限(これまでの「描き直しの effect の連鎖」が止まらない作りを防ぐ)。
const MAX_PASSES = 8;

// 入力は 1 段のオブジェクトで、項目ごとに Object.is で比べます(シェルは描くたびに新しいオブジェクトを渡す)。
export const isSameAlignmentInputs = <I extends object>(a: I, b: I): boolean => {
  if (a === b) {
    return true;
  }
  const keys = Object.keys(a) as (keyof I)[];
  if (keys.length !== Object.keys(b).length) {
    return false;
  }
  return keys.every((key) => Object.is(a[key], b[key]));
};

export const createStateAligner = <I extends object>(
  reduce: (state: GridUiState, action: GridUiAction) => GridUiState,
  steps: readonly GridAlignmentStep<I>[],
  // 追加(2.0.0 段 2b): 合わせ直しを 2 段に分けたとき(行の並びより前の段 = ページと元に戻した行 / 後の段)、前の段は持っている値が
  //   前と同じなら後の段まで導いた値から続けます(base が返す値。無ければ自分の前の結果)。
  base?: (raw: GridUiState) => GridUiState | null,
): GridStateAligner<I> => {
  let last: { raw: GridUiState; inputs: I; aligned: GridUiState } | null = null;

  const align = (raw: GridUiState, inputs: I): GridUiState => {
    // 渡された値が前に導いた値そのもの(2 段のときの前の段が何も変えなかった)で入力も同じなら、前の結果のまま。
    if (last !== null && (last.raw === raw || last.aligned === raw) && isSameAlignmentInputs(last.inputs, inputs)) {
      return last.aligned;
    }
    // 持っている値が前と同じ(入力だけが変わった)なら、前に導いた値から続けます。変わった(dispatch の後)なら、dispatch が
    //   導いた値へ当てた結果なので、それから始めます。
    let draft = base?.(raw) ?? (last !== null && last.raw === raw ? last.aligned : raw);
    const context: GridAlignmentContext<I> = {
      inputs,
      getUiState: () => draft,
      dispatch: (action) => {
        draft = reduce(draft, action);
      },
    };
    for (let pass = 0; pass < MAX_PASSES; pass += 1) {
      const before = draft;
      for (const step of steps) {
        step(context);
      }
      if (draft === before) {
        break;
      }
    }
    last = { raw, inputs, aligned: draft };
    return draft;
  };

  const present = (raw: GridUiState): GridUiState => (last !== null && last.raw === raw ? last.aligned : raw);

  return { align, present };
};