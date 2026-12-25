// 追加(非依存化 ③-5): undo / redo 履歴のコントローラです(React 非依存。旧 hooks/useGridHistoryController の
//   本体を移設)。
//   - 履歴スタック本体は logic/history.ts(純関数)。本コントローラは「いつ積むか / 自己発行した rows の
//     識別 / UI スナップショットの復元 / 状態変化の通知抑止」を担います。
//   - update(args) はレンダー後に毎回呼ばれる前提です(hooks/useController)。最新の args を保持し、
//     rows の参照変化(自己発行でない = 外部からの差し替え)を検出したら履歴をリセットして通知します。
//     undo / redo / handleRowsChange は最新 args のスナップショット(rows / selection / activeCell)を使います。
//   - onUndoRedoStateChange は canUndo / canRedo のどちらかが変わったときだけ呼びます(初期状態
//     false / false は通知しない = 従来の契約)。
import { warnDuplicateRowKeys } from '../logic/usageWarnings';
import { notifySafely } from '../utils/notifySafely';
import { createUnadoptedChangeTimer } from '../logic/unadoptedChange';
import { gridActions, type GridUiAction } from '../model/gridActions';
import type {
  CellCoord,
  GridRowKey,
  GridSelection,
  GridUiState,
  RowModel,
  UndoRedoState,
} from '../model/gridTypes.unbound';
import { findViewRowIndexByKey } from '../logic/detailRow';
import { createEmittedRowsLedger, isAdoptedRows } from '../logic/emittedRows';
import { reapplyRowsChange, revertRowsChange } from '../logic/historyRebase';
import { createHistoryRowsStore, type HistoryRows } from '../logic/historyRows';
import {
  canRedoHistory,
  canUndoHistory,
  createHistoryStack,
  pushHistory,
  redoHistory,
  undoHistory,
  type HistoryStack,
} from '../logic/history';

// 型だけの宣言です(利用側のバンドラが process.env.NODE_ENV を文字列へ置き換える)。
declare const process: { env: { NODE_ENV?: string } };

export type GridHistoryEntry<T> = {
  // 変更の前の rows(元に戻すとこれに戻る)。
  // 変更(大量行の速さ / P3-03): 配列そのものではなく、いちばん新しい配列からの差分で持ちます(logic/historyRows)。
  rows: HistoryRows<T>;
  // 追加(1.1.0 / AP-14): 変更の後の rows。外からの更新(applyRows の undoable: false)を挟んだときは、元に戻すで
  //   「rows → after の変更だけ」を今の rows から取り消す(logic/historyRebase)。
  after: HistoryRows<T>;
  selection: GridSelection;
  activeCell: CellCoord | null;
  // 追加(1.19.0 / 複数の範囲): 足した範囲(最後の範囲 = selection より前。無ければ undefined)。元に戻す / やり直しで範囲も戻します。
  extraSelections?: readonly NonNullable<GridSelection>[] | undefined;
  // 追加(1.9.0 の点検 T1-03 / T4-01): アクティブセルと選択の行のキー(rowLocator があるときだけ)。元に戻す / やり直しの後、
  //   記録した表示の位置ではなく行のキーで今の並びへ付け替えます(閉じた親の中の行を直して閉じてから戻すと、閉じた後に
  //   その位置へ来た別の行へアクティブセルが飛んでいた)。
  rowKeys?: HistoryRowKeys | undefined;
  // 追加(2.0.2 / 総点検 P6-01): やり直すの後に選ぶ所(変更の後に表が選んだ範囲。貼り付けなら貼った範囲、フィルなら埋めた範囲)。
  //   変更の直後にグリッドが選んだ範囲が変更の前の選択を含むときだけ持ちます(Enter / Tab の確定で次のセルへ移ったときは持たない)。
  //   無ければ上の選択(変更の前)。元に戻すは今までどおり変更の前の選択です。
  redoUi?: HistoryUiSnapshot | undefined;
};

type HistoryUiSnapshot = {
  selection: GridSelection;
  activeCell: CellCoord | null;
  extraSelections: readonly NonNullable<GridSelection>[] | undefined;
  rowKeys: HistoryRowKeys | undefined;
};

type HistoryRowKeys = {
  active: GridRowKey | undefined;
  start: GridRowKey | undefined;
  end: GridRowKey | undefined;
};

// 追加(1.9.0 の点検 T1-03 / T4-01): 今の並びの行のキーと位置(シェルが描いた行モデルから作る)。
export type HistoryRowLocator = {
  getRowKey: (viewIndex: number) => GridRowKey | undefined;
  // 行のキーの今の位置(ツリーデータで閉じた親の中ならその親。見えなければ -1)。
  viewIndexOf: (rowKey: GridRowKey) => number;
};

// ツリーデータの段のうち、閉じた親をたどるのに使う部分(engine/treeStage の TreeStageResolution)。
export type HistoryTreeLookup = {
  structure: { keyToIndex: ReadonlyMap<GridRowKey, number>; parent: Int32Array };
  display: { viewIndexOf: Int32Array };
};

export const createHistoryRowLocator = <T extends object,>(
  rowModel: RowModel<T>,
  tree?: HistoryTreeLookup | null | undefined,
): HistoryRowLocator => {
  const cache = new Map<GridRowKey, number>();
  return {
    // 範囲の外(絞り込みで行が減った直後の位置など)は undefined。
    getRowKey: (viewIndex) =>
      viewIndex >= 0 && viewIndex < rowModel.getRowCount() ? rowModel.getRowKey(viewIndex) : undefined,
    viewIndexOf: (rowKey) => {
      if (tree) {
        let index = tree.structure.keyToIndex.get(rowKey);
        while (index !== undefined && index >= 0) {
          const view = tree.display.viewIndexOf[index];
          if (view >= 0) {
            return view;
          }
          index = tree.structure.parent[index];
        }
        return -1;
      }
      return findViewRowIndexByKey(rowModel, rowKey, cache);
    },
  };
};

// 追加(1.15.0 / ページ送り): ページ送りのときの位置の引き方。locator は区切る前の行モデルで作ったもの(通し番号)。記録する位置は
//   ページの中の番号なので pageStart を足して行のキーを引き、戻すときはその行のページへ替えて(reveal)ページの中の番号を返します。
export const pageHistoryRowLocator = (
  locator: HistoryRowLocator,
  pageStart: number,
  reveal: (absRow: number) => number,
): HistoryRowLocator => ({
  getRowKey: (viewIndex) => (viewIndex < 0 ? undefined : locator.getRowKey(viewIndex + pageStart)),
  viewIndexOf: (rowKey) => {
    const absolute = locator.viewIndexOf(rowKey);
    return absolute < 0 ? -1 : reveal(absolute);
  },
});

// 追加(2.0.2 / 総点検 P6-01): 範囲の上下左右(start / end の向きによらない)。
const rangeBounds = (selection: Extract<GridSelection, { type: 'cell' }>) => {
  const { start, end } = selection.range;
  return {
    top: Math.min(start.row, end.row),
    bottom: Math.max(start.row, end.row),
    left: Math.min(start.col, end.col),
    right: Math.max(start.col, end.col),
  };
};

const sameRange = (
  a: Extract<GridSelection, { type: 'cell' }>,
  b: Extract<GridSelection, { type: 'cell' }>,
): boolean => {
  const x = rangeBounds(a);
  const y = rangeBounds(b);
  return x.top === y.top && x.bottom === y.bottom && x.left === y.left && x.right === y.right;
};

// 変更の後の範囲が、変更の前の選択(選択が無ければアクティブセル)を含むか。
const containsSelection = (
  after: Extract<GridSelection, { type: 'cell' }>,
  before: GridSelection,
  beforeActive: CellCoord | null,
): boolean => {
  const outer = rangeBounds(after);
  const inner =
    before?.type === 'cell'
      ? rangeBounds(before)
      : before === null && beforeActive !== null
        ? { top: beforeActive.row, bottom: beforeActive.row, left: beforeActive.col, right: beforeActive.col }
        : null;
  return (
    inner !== null &&
    outer.top <= inner.top &&
    outer.bottom >= inner.bottom &&
    outer.left <= inner.left &&
    outer.right >= inner.right
  );
};

// 追加(1.1.0 / AP-14): applyRows のオプション(公開の型は GridApplyRowsOptions)。
export type HistoryApplyRowsOptions = { undoable?: boolean | undefined };

export type HistoryControllerArgs<T> = {
  rows: T[];
  selection: GridSelection;
  activeCell: CellCoord | null;
  // 追加(1.19.0 / 複数の範囲): 足した範囲(GridUiState.extraSelections)。
  extraSelections?: readonly NonNullable<GridSelection>[] | undefined;
  // 追加(2.0.2 / 総点検 P6-01): 今の store の状態(変更の直後にグリッドが選んだ範囲を、やり直すの後に選ぶ所として読む)。
  //   省略すると、やり直すの後は変更の前の選択(2.0.1 と同じ)。
  getUiState?: (() => Pick<GridUiState, 'selection' | 'activeCell' | 'extraSelections'>) | undefined;
  onRowsChange?: (nextRows: T[]) => void;
  dispatch: (action: GridUiAction) => void;
  enabled: boolean;
  // 追加(後から読む入口 段 9 / D4-01): 元に戻す / やり直すを止めるが、グリッドが出す変更は積み続けます(読み込み中 = loading)。
  //   enabled を false にすると積まず、親が描き直した行を外からの差し替えとみなして履歴を消していた(読み込み中に開いていた
  //   エディタを確定すると、それまでの履歴が消えた。1.15.0 から)。
  paused?: boolean | undefined;
  limit: number;
  onUndoRedoStateChange?: (state: UndoRedoState) => void;
  onAfterRestore?: (activeCell: CellCoord | null) => void;
  // 追加(1.1.0 / AP-14): 外からの更新を挟んだ元に戻すで行を対応づけるキー(未指定なら位置)。
  rowKeyGetter?: ((row: T, index: number) => unknown) | undefined;
  // 追加(1.8.0 / 変更の追跡): グリッドが出す変更(編集・貼り付け・フィル・元に戻す / やり直す・applyRows)の前後の rows。
  //   onRowsChange の直前に呼びます。外からの更新(applyRows の undoable: false)では呼びません(controllers/changeTracker)。
  //   byUser = 人の操作(キー・マウス・貼り付け)の書き込みか(2.8.1。logic/emittedRows の note)。
  onGridRowsChange?: ((prevRows: T[], nextRows: T[], byUser?: boolean) => void) | undefined;
  // 追加(2.8.1 / 点検アプリの確かめ直し): 外からの更新(applyRows の undoable: false / asSaved)の前後の rows。onRowsChange の直前に
  //   呼びます(親が遅れて入れる間に人が編集しても、変更の追跡が自分の変更と分かるように)。
  onOutsideRowsChange?: ((prevRows: T[], nextRows: T[]) => void) | undefined;
  // 追加(1.9.0 の点検 T1-03 / T4-01): 今の並びの行のキーと位置(無ければ記録した表示の位置のまま戻す = これまでどおり)。
  rowLocator?: HistoryRowLocator | undefined;
  // 追加(1.9.0 の点検 T6-02): 元に戻したアクティブセルは行のキーで付け替える(上の rowLocator)ので、並びに付いていく仕組み
  //   (activeCellFollows: 'row' = controllers/activeRowFollowController の noteFollowMove)にそう教えます。教えないと、戻した
  //   描画で「アクティブセルと並びが同時に変わった」とみなし、前の並びでその位置にあった別の行へ付いていっていた(1.8.0 から)。
  noteFollowMove?: ((cell: CellCoord) => void) | undefined;
  // 追加(1.10.0 の別視点のレビュー RA-6): 元に戻す / やり直すの前に呼びます(入力行の下書きを行にする = engine/newRowController
  //   の commitDraft。下書きは履歴に積まないので、先に行にして、元に戻すでその行から消す)。
  //   変更(1.20.0 / 行単位の編集): false を返したら元に戻す / やり直すをしません(行の編集中は行の編集を取り消すだけ)。
  beforeRestore?: (() => void | boolean) | undefined;
};

// 追加(2.0.0 / Solid の流儀 SI-2): 描くときの合わせ直し(元に戻した rows を描くときに、アクティブセルと選択を行のキーで今の並びへ
//   付け替える)の入力。dispatch は合わせ直している途中の値へ当たります(engine/gridStateAlignment の行の並びより前の段)。
export type HistoryAlignContext = {
  dispatch: (action: GridUiAction) => void;
};
export type HistoryAlignView<T> = {
  rows: T[];
  // 行のキーの今の位置(区切る前の行モデルの通し番号。ページ送りなら、ほかのページの行は途中の値のページを替えてページの中の番号)。
  rowLocator: HistoryRowLocator | undefined;
  noteFollowMove?: ((cell: CellCoord) => void) | undefined;
};

export type HistoryController<T> = {
  // 追加(2.0.0): 描くときの合わせ直し(元に戻した rows に付いていく)。
  align: (context: HistoryAlignContext, view: HistoryAlignView<T>) => void;
  update: (args: HistoryControllerArgs<T>) => void;
  // 行データ変更の履歴化ラッパ(有効時にスナップショットを積んでから onRowsChange へ委譲)。
  handleRowsChange: (nextRows: T[]) => void;
  // 追加(フィルハンドル 1A): 直前の handleRowsChange の結果を差し替えます(履歴は積まない = 元に戻す 1 回で
  //   変更前へ戻る)。埋めたあとのボタンで「連続データ / セルのコピー」を選び直すときに使います。
  amendRowsChange: (nextRows: T[]) => void;
  // 追加(1.1.0 / AP-14): 命令的 API の applyRows の本体。関数の形は最後に渡した rows(まだ描かれていなければそれ)を受け取る。
  //   undoable: false は履歴を消さず積みもしない(元に戻すは編集だけを今の rows から取り消す)。
  applyRows: (next: T[] | ((prev: T[]) => T[]), options?: HistoryApplyRowsOptions) => void;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
  clearHistory: () => void;
  // 追加(2.8.1): 表を外したとき。
  dispose: () => void;
};

// 追加(2.8.1 / 総点検 V4-03): 渡した rows が、何から作った変更か。base → rows が変更で、prev はその前に渡してまだ描かれていなかった
//   もの(base が prev.rows でなければ、重ねずに渡した = rows に prev の変更が無い)。trusted = prev が断られたと決まっていない(渡して
//   1 秒たっていない)。
type EmittedWrite<T> = {
  rows: T[];
  base: T[];
  prev: EmittedWrite<T> | null;
  trusted: boolean;
  adopted: boolean;
  // 外からの更新(applyRows の undoable: false / asSaved)か。未保存に数えません。
  outside: boolean;
  // この変更を積んだ履歴(渡し直すときに、重ねた rows で作り直す)。
  entry: GridHistoryEntry<T> | undefined;
  // 重ねずに渡した変更の後の元に戻す / やり直しが、何から何への変更か(渡した rows には無い変更も戻すので、base → rows では足りない)。
  restore?: { from: T[]; to: T[] } | undefined;
};

export const createHistoryController = <T,>(): HistoryController<T> => {
  let args: HistoryControllerArgs<T> | null = null;
  let stack: HistoryStack<GridHistoryEntry<T>> = createHistoryStack();
  // 追加(大量行の速さ / P3-03): 履歴が持つ rows の配列(いちばん新しい配列だけをそのまま持ち、前のものは差分)。
  const snapshots = createHistoryRowsStore<T>();
  // グリッドが onRowsChange へ渡して、まだ描かれていない rows(親が描いたら外れる。ここにある rows が描かれても履歴を消さない)。
  //   変更(2.8.1 / 総点検 V4-03・A3-01): 最後の 1 つを参照で覚える形(selfEmittedRows / pendingRows)から、logic/emittedRows へ。
  const emitted = createEmittedRowsLedger<T, EmittedWrite<T>>();
  let lastNotified: UndoRedoState = { canUndo: false, canRedo: false };
  const pendingTimer = createUnadoptedChangeTimer();
  // 渡した rows を控えます。base は、この変更を作った元の rows。
  const notePending = (rows: T[], base: T[], byUser = false, entry?: GridHistoryEntry<T>, outside = false) => {
    const last = emitted.last()?.data ?? null;
    // いつもその場で入れる親が入れていないものは、断った変更なのでつなぎません。
    const linked = last !== null && (base === last.rows || emitted.isLate() !== false);
    emitted.note(
      rows,
      {
        rows,
        base,
        prev: linked ? last : null,
        trusted: linked && (base === last.rows || !pendingTimer.isExpired()),
        adopted: false,
        entry,
        outside,
      },
      byUser,
    );
    // 控えから外れたものを、つながりで抱え続けません。
    const oldest = emitted.entries()[0];
    if (oldest) {
      oldest.data.prev = null;
    }
    pendingTimer.start();
  };
  // 最後に渡した rows(applyRows の関数の形の prev。まだ描かれていなければそれ)。
  const latestRows = (rendered: T[]): T[] =>
    pendingTimer.isExpired() ? rendered : ((emitted.last()?.rows as T[] | undefined) ?? rendered);
  // 変更(2.7.1 / 総点検 R1-01): 渡してから時間が過ぎても親が描かない rows は、親が断ったものとして土台にしません(遅れて描かれた
  //   ときに自分の変更と分かるように控えは残します)。
  // 追加(2.8.1 / 総点検 V4-03): 人の操作の書き込み(描いてある行から作る)を重ねる rows。親が rows を遅れて入れる(保存を待つ・
  //   startTransition)間に続けて編集すると、前の編集の無い rows から作った変更が前の編集を消していました。
  //   重ねるのは、親が遅れて入れると分かっているときと、同じ処理の中で続けて渡したときだけです。それ以外でまだ描かれていないものは
  //   断った(確かめて入れない)変更かもしれず、重ねると断った値が次の編集と一緒に入ります。遅れて入れる親だったと後で分かったら、
  //   抜けた変更を足して渡し直します(下の healSkippedWrites)。
  const writeBase = (rendered: T[]): T[] =>
    emitted.isFresh() || emitted.isLate() === true ? latestRows(rendered) : rendered;
  // 最後の人の操作の書き込みが見ていた行と、重ねた先(フィルの選び直しが同じように重ねる)。
  let lastWrite: { base: T[]; onto: T[] } | null = null;
  const rebaseOnto = (base: T[], nextRows: T[], onto: T[]): T[] =>
    onto === base ? nextRows : reapplyRowsChange(base, nextRows, onto, args?.rowKeyGetter);
  // 重ねずに渡した変更に、その前の変更を重ねた rows(前の変更が入ったと分かったか、断られたと決まっていないときだけ)。
  //   rewrite のときは、履歴の前後の rows も重ねたものにします(同じセルを続けて直したときに、1 つずつ前の値へ戻るように)。
  const layeredRows = (write: EmittedWrite<T>, rewrite = false): T[] => {
    const { prev } = write;
    if (prev === null || (!prev.adopted && !write.trusted)) {
      return write.rows;
    }
    const onto = layeredRows(prev, rewrite);
    if (onto === write.base) {
      return write.rows;
    }
    const { restore } = write;
    const merged = restore ? rebaseOnto(restore.from, restore.to, onto) : rebaseOnto(write.base, write.rows, onto);
    if (rewrite && write.entry) {
      write.entry.rows = snapshots.capture(onto);
      write.entry.after = snapshots.capture(merged);
    }
    return merged;
  };
  // 重ねずに渡した変更(write)の rows に、その前の変更のうち外からの更新だけを重ねた rows(渡し直すときに、変更の追跡が外の値を
  //   未保存に数えないように分ける。下の healSkippedWrites)。
  const layeredOutside = (write: EmittedWrite<T>, rows: T[]): T[] => {
    const { prev } = write;
    if (prev === null || (!prev.adopted && !write.trusted)) {
      return rows;
    }
    const under = layeredOutside(prev, rows);
    return prev.outside ? rebaseOnto(prev.base, prev.rows, under) : under;
  };
  // 追加(1.1.0 / AP-14): 履歴を消さずに外からの更新(undoable: false)を入れたか。入れていない間の元に戻す / やり直しは
  //   これまでどおり履歴の rows をそのまま戻す(1.0 と同じ)。
  let rebaseNeeded = false;
  // 親が遅れて入れた rows(healSkippedWrites が、待つ間に替わっていないかを見る)。
  let adoptedRows: T[] | null = null;
  // 追加(1.9.0 の点検 T1-03 / T4-01): 元に戻した rows が描かれたら、アクティブセルと選択を行のキーで付け替える。
  let pendingFollow: { rows: T[]; entry: GridHistoryEntry<T> } | null = null;
  // 追加(2.0.0): align が最後に見た rows と、付け替えた後のアクティブセル(描いた後の update で見える所へ = onAfterRestore)。
  let alignRows: T[] | null = null;
  let followed: { activeCell: CellCoord | null } | null = null;

  const isActive = () =>
    args !== null && args.enabled && args.paused !== true && args.onRowsChange != null;

  const canUndo = () => isActive() && canUndoHistory(stack);
  const canRedo = () => isActive() && canRedoHistory(stack);

  const notifyUndoRedoState = () => {
    const next: UndoRedoState = { canUndo: canUndo(), canRedo: canRedo() };
    if (
      next.canUndo === lastNotified.canUndo &&
      next.canRedo === lastNotified.canRedo
    ) {
      return;
    }
    lastNotified = next;
    notifySafely(args?.onUndoRedoStateChange, next);
  };

  // 追加(2.8.1 / 総点検 V4-03 の見直し): 親が遅れて入れたとき、最後に渡した rows に前の変更が抜けていれば、重ねた rows を 1 回だけ
  //   渡し直します(そのままだと、次に最後の rows が描かれて前の編集が消える)。newest は最後に渡したもの。
  const healSkippedWrites = (newest: EmittedWrite<T>) => {
    if (layeredRows(newest) === newest.rows) {
      return;
    }
    queueMicrotask(() => {
      // 待つ間にほかの変更を渡したか、親が別の rows を入れたなら、ここでは渡しません。
      const last = emitted.last()?.data;
      if (args === null || !args.onRowsChange || (last === undefined ? args.rows !== adoptedRows : last !== newest)) {
        return;
      }
      const merged = layeredRows(newest, true);
      const underOutside = layeredOutside(newest, newest.rows);
      // 最後に渡したものも外からの更新なら、その値を上に(前の外からの更新の値へ戻さない)。
      const withOutside = newest.outside ? rebaseOnto(newest.base, newest.rows, underOutside) : underOutside;
      rebaseNeeded = true;
      notePending(merged, newest.rows);
      const healed = emitted.last();
      if (healed) {
        healed.data.prev = null;
      }
      if (withOutside !== newest.rows) {
        args.onOutsideRowsChange?.(newest.rows, withOutside);
      }
      args.onGridRowsChange?.(withOutside, merged);
      args.onRowsChange(merged);
    });
  };

  let checkedRows: readonly T[] | null = null;
  const update = (next: HistoryControllerArgs<T>) => {
    args = next;
    // 変更(1.1.0 / AP-14 の見直し): 渡した行の控えは、親が新しい rows を描いたときだけ外します。rows の変わらない描き直し
    //   (スクロールなどでグリッドだけが先に描かれる)で外すと、続く関数の形の prev / 元に戻すが古い rows を見て、渡したばかりの
    //   更新を上書きしていました。
    // 追加(2.9.0 / A1-04): 行のキーの重なりを、rows が変わったときに開発時だけ調べます。
    if (process.env.NODE_ENV !== 'production' && next.rows !== checkedRows) {
      checkedRows = next.rows;
      warnDuplicateRowKeys(next.rows, next.rowKeyGetter);
    }
    const follow = emitted.follow(next.rows);
    if (follow.kind === 'adopted' && !emitted.isFresh()) {
      follow.data.adopted = true;
      adoptedRows = next.rows;
      healSkippedWrites(emitted.last()?.data ?? follow.data);
    }
    if (follow.kind === 'external') {
      // 外部からの差し替え → 履歴をリセット(初回は空のまま)。
      stack = createHistoryStack();
      snapshots.reset();
      rebaseNeeded = false;
      lastWrite = null;
      adoptedRows = null;
    }
    // enabled / onRowsChange / onUndoRedoStateChange の変化やリセットを反映(変化時のみ通知)。
    notifyUndoRedoState();
    // 変更(2.0.0): 付け替えは描くときの align。描いた後は付け替えた先を見える所へ。
    const restored = followed;
    followed = null;
    if (restored !== null) {
      next.onAfterRestore?.(restored.activeCell);
    }
  };

  // 追加(1.9.0 の点検 T1-03 / T4-01): 元に戻した rows が描かれたら行のキーで付け替えます(見える所へは描いた後の update)。親が
  //   別の rows を渡したら(元に戻した rows を採らなかった)やめます。前の rows のままの描き直し(親が描く前)は待ちます。
  // 変更(2.0.0 / Solid の流儀 SI-2): これまでは描いた後の update から store へ書き戻していました。描くときの合わせ直しへ移し、
  //   dispatch は途中の値へ当たります。
  const align = (context: HistoryAlignContext, view: HistoryAlignView<T>) => {
    const previousRows = alignRows;
    const rowsChanged = previousRows !== null && view.rows !== previousRows;
    alignRows = view.rows;
    const follow = pendingFollow;
    if (follow === null) {
      return;
    }
    // 変更(2.8.1 / 総点検 A3-01): 行を写して入れる親でも付け替えます。
    if (view.rows === follow.rows || (rowsChanged && isAdoptedRows(view.rows, follow.rows, previousRows))) {
      pendingFollow = null;
      followed = { activeCell: followRestoredRows(follow.entry, view, context.dispatch) };
    } else if (rowsChanged && !emitted.entries().some((entry) => entry.rows === view.rows)) {
      pendingFollow = null;
    }
  };

  // 今のアクティブセルと選択の行のキー(rowLocator が無ければ undefined)。
  const captureRowKeys = (
    selection: GridSelection,
    activeCell: CellCoord | null,
  ): HistoryRowKeys | undefined => {
    const locator = args?.rowLocator;
    return locator ? captureRowKeysWith(locator, selection, activeCell) : undefined;
  };
  const captureRowKeysWith = (
    locator: HistoryRowLocator,
    selection: GridSelection,
    activeCell: CellCoord | null,
  ): HistoryRowKeys => {
    const keyAt = (row: number | undefined) => (row === undefined || row < 0 ? undefined : locator.getRowKey(row));
    const range =
      selection?.type === 'cell'
        ? [selection.range.start.row, selection.range.end.row]
        : selection?.type === 'row'
          ? [selection.startRow, selection.endRow]
          : [undefined, undefined];
    return { active: keyAt(activeCell?.row), start: keyAt(range[0]), end: keyAt(range[1]) };
  };

  // 元に戻した rows を描いた後: 記録した行のキーの今の位置へアクティブセルと選択を付け替えます(キーで見つからない行 = 絞り込みで
  //   外れた行などは記録した位置のまま)。位置が記録と同じでも入れ直します(同じ描画でほかの仕組みが動かしていても、ここが最後)。
  const followRestoredRows = (
    entry: GridHistoryEntry<T>,
    view: HistoryAlignView<T>,
    dispatch: (action: GridUiAction) => void,
  ): CellCoord | null => {
    const locator = view.rowLocator;
    const keys = entry.rowKeys;
    if (!locator || !keys) {
      return entry.activeCell;
    }
    const viewOf = (key: GridRowKey | undefined) => (key === undefined ? -1 : locator.viewIndexOf(key));
    let active = entry.activeCell;
    const activeRow = viewOf(keys.active);
    if (active && activeRow >= 0 && activeRow !== active.row) {
      active = { row: activeRow, col: active.col };
    }
    const selection = entry.selection;
    const start = viewOf(keys.start);
    const end = viewOf(keys.end);
    // 追加(1.19.0 / 複数の範囲): 足した範囲があり、最後の範囲が記録の位置のままなら入れ直さない(入れ直すと足した範囲が外れる)。
    //   動いていたら最後の範囲だけを付け替える(足した範囲は外れる = 並びが変わったときと同じ)。
    const unmoved =
      selection?.type === 'cell'
        ? start === selection.range.start.row && end === selection.range.end.row
        : selection?.type === 'row' && start === selection.startRow && end === selection.endRow;
    if (entry.extraSelections !== undefined && unmoved) {
      // 何もしない。
    } else if (selection?.type === 'cell' && start >= 0 && end >= 0) {
      dispatch(gridActions.startSelection({ row: start, col: selection.range.start.col }));
      dispatch(gridActions.updateSelection({ row: end, col: selection.range.end.col }));
      dispatch(gridActions.endSelection());
    } else if (selection?.type === 'row' && start >= 0 && end >= 0) {
      dispatch(gridActions.startRowSelection(start));
      dispatch(gridActions.updateRowSelection(end));
      dispatch(gridActions.endSelection());
    }
    if (active !== null) {
      view.noteFollowMove?.(active);
    }
    dispatch(gridActions.activateCell(active));
    return active;
  };

  const restoreUiSnapshot = (entry: GridHistoryEntry<T>) => {
    if (args === null) {
      return;
    }
    const { dispatch } = args;
    const entrySelection = entry.selection;
    if (entrySelection?.type === 'cell') {
      dispatch(gridActions.startSelection(entrySelection.range.start));
      dispatch(gridActions.updateSelection(entrySelection.range.end));
      dispatch(gridActions.endSelection());
    } else if (entrySelection?.type === 'row') {
      dispatch(gridActions.startRowSelection(entrySelection.startRow));
      dispatch(gridActions.updateRowSelection(entrySelection.endRow));
      dispatch(gridActions.endSelection());
    } else if (entrySelection?.type === 'col') {
      dispatch(gridActions.startColumnSelection(entrySelection.startCol));
      dispatch(gridActions.updateColumnSelection(entrySelection.endCol));
      dispatch(gridActions.endSelection());
    } else {
      dispatch(gridActions.clearSelection());
    }
    // 追加(1.19.0 / 複数の範囲): 足した範囲も戻します(最後の範囲は上で入れたもの)。
    if (entry.extraSelections !== undefined && entrySelection) {
      dispatch(gridActions.setSelectionRanges([...entry.extraSelections, entrySelection], entry.activeCell));
    }
    dispatch(gridActions.activateCell(entry.activeCell));
  };

  // 追加(2.0.2 / 総点検 P6-01): 変更の直後にグリッドが選んだ範囲(貼り付けの後の貼った範囲など)を、やり直すの後に選ぶ所として
  //   控えます。書き込みの後に同じ処理の中で選び直すので、マイクロタスクで store を読みます。変更の前の選択を含む範囲のときだけ
  //   (Enter / Tab の確定の後に次のセルへ移ったのは、変更の範囲ではない)。行のキーは変更の時点の並びで引きます。
  const noteRedoUi = (entry: GridHistoryEntry<T>) => {
    const read = args?.getUiState;
    const locator = args?.rowLocator;
    if (read === undefined) {
      return;
    }
    queueMicrotask(() => {
      if (!stack.past.includes(entry)) {
        return;
      }
      const live = read();
      const after = live.selection;
      const before = entry.selection;
      if (after?.type !== 'cell' || after === before || !containsSelection(after, before, entry.activeCell)) {
        return;
      }
      if (before?.type === 'cell' && sameRange(after, before)) {
        return;
      }
      const extra = live.extraSelections?.length ? live.extraSelections : undefined;
      entry.redoUi = {
        selection: after,
        activeCell: live.activeCell,
        extraSelections: extra,
        rowKeys: locator === undefined ? undefined : captureRowKeysWith(locator, after, live.activeCell),
      };
    });
  };

  const pushAndEmit = (prevRows: T[], nextRows: T[], byUser = false) => {
    if (args === null || !args.onRowsChange) {
      return;
    }
    let entry: GridHistoryEntry<T> | undefined;
    if (args.enabled) {
      entry = {
        rows: snapshots.capture(prevRows),
        after: snapshots.capture(nextRows),
        selection: args.selection,
        activeCell: args.activeCell,
        extraSelections: args.extraSelections?.length ? args.extraSelections : undefined,
        rowKeys: captureRowKeys(args.selection, args.activeCell),
      };
      stack = pushHistory(stack, entry, args.limit);
      notifyUndoRedoState();
      noteRedoUi(entry);
    } else {
      // 積まない間(readOnly など)の変更は、外からの更新と同じく、元に戻すで巻き戻しません(2.8.1 / 総点検 V3-05)。
      rebaseNeeded = true;
    }
    notePending(nextRows, prevRows, byUser, entry);
    args.onGridRowsChange?.(prevRows, nextRows, byUser);
    args.onRowsChange(nextRows);
  };

  const handleRowsChange = (nextRows: T[]) => {
    if (args === null || !args.onRowsChange) {
      return;
    }
    const base = args.rows;
    const onto = writeBase(base);
    lastWrite = { base, onto };
    pushAndEmit(onto, rebaseOnto(base, nextRows, onto), true);
  };

  const amendRowsChange = (amendedNext: T[]) => {
    if (args === null || !args.onRowsChange) {
      return;
    }
    const nextRows = lastWrite === null ? amendedNext : rebaseOnto(lastWrite.base, amendedNext, lastWrite.onto);
    if (args.enabled) {
      const top = stack.past[stack.past.length - 1];
      if (top) {
        stack = { ...stack, past: [...stack.past.slice(0, -1), { ...top, after: snapshots.capture(nextRows) }] };
      }
    }
    const amendedRows = latestRows(args.rows);
    notePending(nextRows, amendedRows, true);
    args.onGridRowsChange?.(amendedRows, nextRows, true);
    args.onRowsChange(nextRows);
  };

  const applyRows = (next: T[] | ((prev: T[]) => T[]), options?: HistoryApplyRowsOptions) => {
    if (args === null || !args.onRowsChange) {
      return;
    }
    const prevRows = latestRows(args.rows);
    const nextRows = Array.isArray(next) ? next : next(prevRows);
    if (options?.undoable !== false) {
      // 修正(1.14.0): 関数の形で同じ配列を返したとき(何も変えなかった)は、履歴に空の変更を積まず、onRowsChange も呼びません
      //   (元に戻すを押しても何も起きない 1 回ができていた。命令的 API の setCellValues もこれで「書かなかった」を表す)。
      if (!Array.isArray(next) && nextRows === prevRows) {
        return;
      }
      pushAndEmit(prevRows, nextRows);
      return;
    }
    // 変更(2.8.1 / 総点検 V3-05): readOnly の間でも履歴を消しません(前は外からの差し替えと読んで、すべて消えていた)。
    rebaseNeeded = true;
    notePending(nextRows, prevRows, false, undefined, true);
    args.onOutsideRowsChange?.(prevRows, nextRows);
    args.onRowsChange(nextRows);
  };

  // 戻す先の rows。外からの更新(undoable: false)を挟んでいれば、その変更だけを今の rows から取り消す。
  // 変更(大量行の速さ / P3-03): 戻す先が履歴の rows そのもの(same)なら、その配列を head にします(前の head は差分になる)。
  const resolveTarget = (entry: GridHistoryEntry<T> | undefined, current: T[]): { rows: T[]; same: boolean } | null => {
    if (!entry) {
      return null;
    }
    if (!rebaseNeeded || snapshots.is(entry.after, current)) {
      return { rows: snapshots.read(entry.rows), same: true };
    }
    const rowKeyGetter = args?.rowKeyGetter;
    // 変更(1.1.0 / AP-14 の見直し): 行キーが無い表(位置で対応づける)で行の数が変わっていると、位置がずれて値が別の行へ
    //   移るので、1.0 と同じく編集の前の rows をそのまま戻します(外からの更新も戻る。ドキュメントに記載)。
    if (!rowKeyGetter && (entry.rows.length !== entry.after.length || entry.after.length !== current.length)) {
      return { rows: snapshots.read(entry.rows), same: true };
    }
    return {
      rows: revertRowsChange(
        snapshots.read(entry.rows),
        snapshots.read(entry.after),
        current,
        rowKeyGetter ?? ((_row: T, index: number) => index),
      ),
      same: false,
    };
  };

  const applyRestore = (
    result: { stack: HistoryStack<GridHistoryEntry<T>>; snapshot: GridHistoryEntry<T>; rows: T[] } | null,
    restore?: { from: T[]; to: T[] },
  ) => {
    if (result === null || args === null || !args.onRowsChange) {
      return;
    }
    stack = result.stack;
    const restoredRows = result.rows;
    const currentRows = latestRows(args.rows);
    notePending(restoredRows, currentRows);
    const noted = emitted.last();
    if (noted && restore) {
      noted.data.restore = restore;
    }
    args.onGridRowsChange?.(currentRows, restoredRows);
    args.onRowsChange(restoredRows);
    if (result.snapshot.rowKeys && args.rowLocator && result.snapshot.activeCell !== null) {
      args.noteFollowMove?.(result.snapshot.activeCell);
    }
    restoreUiSnapshot(result.snapshot);
    if (result.snapshot.rowKeys && args.rowLocator) {
      // 描いた後に行のキーで付け替えてから見える所へ(update)。
      pendingFollow = { rows: restoredRows, entry: result.snapshot };
    } else {
      args.onAfterRestore?.(result.snapshot.activeCell);
    }
    notifyUndoRedoState();
  };

  // 今の状態(やり直し / 元に戻すの反対側へ積む)。after は戻した後の rows。
  //   変更(1.1.0 / AP-14 の見直し): 今の rows は最後に渡した行(描き直しの前でも、渡したばかりの外からの更新を含む)。
  //   変更(2.0.0 / UR-1): 選択は、今の選択(元に戻す / やり直すを押した所)ではなく、戻した変更の選択(entry の選択・アクティブ
  //   セル・足した範囲・行のキー)を積みます。やり直すの後は直したセルを選び、やり直した後の元に戻すも直したセルへ戻ります
  //   (Excel と同じ)。1.x は押した所を積んでいたので、見えない所で値が戻ったり、ページ送りではほかのページへ替わったりした。
  const currentSnapshot = (
    current: HistoryRows<T>,
    after: HistoryRows<T>,
    entry: GridHistoryEntry<T>,
  ): GridHistoryEntry<T> | null =>
    args === null
      ? null
      : {
          rows: current,
          after,
          selection: entry.selection,
          activeCell: entry.activeCell,
          extraSelections: entry.extraSelections,
          rowKeys: entry.rowKeys,
          redoUi: entry.redoUi,
        };

  const restoreWith = (
    entry: GridHistoryEntry<T> | undefined,
    redoing: boolean,
    move: (
      stack: HistoryStack<GridHistoryEntry<T>>,
      current: GridHistoryEntry<T>,
    ) => { stack: HistoryStack<GridHistoryEntry<T>>; snapshot: GridHistoryEntry<T> } | null,
  ) => {
    if (!isActive() || args === null) {
      return;
    }
    // 変更(1.1.0 / AP-14 の見直し): 外からの更新の直後(親が描き直す前)の元に戻すで、その更新を消さないよう
    //   最後に渡した行から戻します。
    const current = latestRows(args.rows);
    // 追加(2.8.1): 最後に渡した rows に前の変更が抜けている(遅れて入れる親と分かる前に続けて編集した)なら、戻すのはその変更だけに
    //   します。履歴の rows ごと戻すと、抜けていた変更を戻したことが残らず、後で重ねて渡し直すときに戻したはずの値が入りました。
    const last = emitted.last()?.data;
    const skipped = last !== undefined && last.rows === current && layeredRows(last) !== current;
    if (skipped) {
      rebaseNeeded = true;
      // 同じセルを続けて直していたら、1 つ前の値へ戻るように、履歴の前後の rows も重ねたものにします。
      layeredRows(last, true);
    }
    const change = skipped && entry ? { from: snapshots.read(entry.after), to: snapshots.read(entry.rows) } : undefined;
    // 今の rows を覚えてから(外からの更新を挟んでいれば、前の head はこの rows との差分になる)戻す先を読みます。
    const currentRows = entry === undefined ? null : snapshots.capture(current);
    const target = resolveTarget(entry, current);
    if (target === null || entry === undefined || currentRows === null) {
      return;
    }
    // 戻す先を head にします(履歴の rows そのものならその snapshot、外の更新を挟んで作り直したものは新しく覚える)。
    const targetRows = target.same ? entry.rows : snapshots.capture(target.rows);
    if (target.same) {
      snapshots.adopt(entry.rows, target.rows);
    }
    const snapshot = change
      ? currentSnapshot(entry.after, entry.rows, entry)
      : currentSnapshot(currentRows, targetRows, entry);
    if (snapshot === null) {
      return;
    }
    const result = move(stack, snapshot);
    // 追加(2.0.2 / 総点検 P6-01): やり直すは、変更の後に選んだ範囲(redoUi)があればそこを選びます(積む側は変えない)。
    const redoUi = redoing ? result?.snapshot.redoUi : undefined;
    applyRestore(
      result === null
        ? null
        : {
            stack: result.stack,
            snapshot: { ...result.snapshot, rows: targetRows, ...(redoUi ?? {}) },
            rows: target.rows,
          },
      change,
    );
  };

  const undo = () => {
    if (isActive() && args?.beforeRestore?.() === false) {
      return;
    }
    restoreWith(stack.past[stack.past.length - 1], false, undoHistory);
  };

  const redo = () => {
    if (isActive() && args?.beforeRestore?.() === false) {
      return;
    }
    restoreWith(stack.future[stack.future.length - 1], true, redoHistory);
  };

  const clearHistory = () => {
    stack = createHistoryStack();
    snapshots.reset();
    rebaseNeeded = false;
    notifyUndoRedoState();
  };

  return { align, update, handleRowsChange, amendRowsChange, applyRows, undo, redo, canUndo, canRedo, clearHistory, dispose: pendingTimer.dispose };
};