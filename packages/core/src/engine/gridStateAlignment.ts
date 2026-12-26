// 追加(2.0.0 / Solid の流儀 SI-2・SI-4): 表の状態を今の行の並びに合わせ直す中身(engine/stateAlignment.ts の steps)です。
//   これまで描いた後の effect から呼んで store へ書き戻していた処理を、描くときに導く値へ移しました。並べる順は、これまでの
//   React 版のレイアウト effect の順(展開行のキー → 削除の行 → 結合 → 足した範囲 → 行選択 → 行に付いていく → 入力行 → 編集の
//   付け替え)と、最後に passive の effect だった「はみ出しの詰め」です(同じ順で畳み込み、React 版の結果を 1.21 と変えない)。
import { gridActions } from '../model/gridActions';
import type { GridColumn, GridRowKey, GridUiState, RowModel, RowSelectionModel } from '../model/gridTypes.unbound';
import type { GridUiAction } from '../model/gridActions';
import type { CellSpanIndex } from '../logic/cellSpans';
import { resolveRowOffRemovedRow } from '../logic/changeNavigation';
import type { ActiveRowFollowController } from '../controllers/activeRowFollowController';
import type { EditController } from '../controllers/editController';
import {
  createHistoryRowLocator,
  type HistoryController,
  type HistoryRowLocator,
  type HistoryTreeLookup,
} from '../controllers/historyController';
import type { ResolvedPaginationOptions } from '../logic/paginationFeatureParts';
import type { PageAlignInputs, PaginationController } from './paginationController';
import type { DetailKeysPruner } from '../logic/detailRow';
import type { NewRowController } from './newRowController';
import type { RowSelectionCommands } from './rowSelectionCommands';
import type { CellSpanController } from './cellSpanController';
import type { MultiRangeSelectionController } from './multiRangeSelection';
import { createStateAligner, type GridAlignmentStep } from './stateAlignment';

// 追加(2.0.0 段 2b): 行の並びより前の段(ページと元に戻した行)の入力。この段の結果のページで、シェルは今のページ(PageWindow)と
//   行モデルを決め、後の段(GridAlignInputs)へ渡します。項目ごとに Object.is で比べます。
export type GridPageAlignInputs<T extends object> = {
  // 利用者の rows(元に戻した rows が描かれたかを見る)。
  rows: T[];
  // 区切る前の行モデル(ページ・入力行・行の編集の下書きを重ねる前。元に戻した行の今の位置 = 通し番号を引く)。
  baseRowModel: RowModel<T>;
  // ツリーデータの段(閉じた親の中の行はその親。無ければ null)。
  historyTree: HistoryTreeLookup | null;
  // ページ送り(engine/paginationController の resolveWindow と同じ入力。ページと 1 ページの行の数は途中の値から)。
  paginationActive: boolean;
  paginationOptions: ResolvedPaginationOptions | null;
  rowCount: number;
  autoPageSize: number | null;
  // 入力行を出しているか(読み込み中で行が無い間は false)。
  hasNewRow: boolean;
};

// シェルが描くたびに渡す入力(項目ごとに Object.is で比べる。同じなら前の結果を返す)。
export type GridAlignInputs<T extends object> = {
  // 描く行モデル(ページ・入力行・行の編集の下書きを重ねた後)。
  rowModel: RowModel<T>;
  // 追加(2.0.0): 利用者の rows と行のキー(消えた行を展開行・行選択から外す。serverSide では見ない)。
  rows: readonly T[];
  rowKeyGetter: (row: T, index: number) => GridRowKey;
  serverSide: boolean;
  // 追加(2.0.0): 展開行(detailRow)が効いているか。
  detailRows: boolean;
  // 追加(2.0.0): controlled の行選択(rowSelectionModel の prop。undefined = uncontrolled)。
  controlledRowSelection: RowSelectionModel | undefined;
  // 追加(2.0.0): 編集の付け替え(表の並びの列と、確定 / 取消の後処理の間の再入抑止)。
  visibleColumns: readonly GridColumn<T>[];
  editorActionGuardRef: { current: boolean };
  // 追加(カード表示): セルを描いていない見せ方(view="cards")か(開いていた編集を終える)。
  cellsHidden?: boolean | undefined;
  // 表示の行の数と列の数(はみ出した選択を詰める)。
  viewRowCount: number;
  viewColCount: number;
  // 表の並びの列のキー(合成列を含む。足した範囲の列の並びの変化を見る)。同じ並びの間は同じ参照を渡す。
  columnKeys: readonly string[];
  // activeCellFollows: 'row' が効いているか(serverSide では、読み込んだ行の中で追う行を探す。2.9.0)。
  followActiveRow: boolean;
  // 差分の表示で削除の行を見せているか(アクティブセルを削除の行から外す。1.13.0 のレビュー DB-2)。
  showsRemovedRows: boolean;
  // 足した範囲を使える表か(multiRangeSelection の prop と機能)。
  multiRange: boolean;
  // 結合の表(機能 cellSpan が無い・効いていなければ代役の表)。
  cellSpanIndex: CellSpanIndex;
};

export type GridStateAlignment<T extends object, I = GridAlignInputs<T>> = {
  // 持っている値(store.getRawState())を今の描画の入力で合わせ直した値。シェルはこの値で描きます。
  align: (raw: GridUiState, inputs: I) => GridUiState;
  // store の今の状態(createGridStore の present)。
  present: (raw: GridUiState) => GridUiState;
};

const sameDeps = (a: readonly unknown[], b: readonly unknown[]): boolean =>
  a.length === b.length && a.every((value, index) => Object.is(value, b[index]));

// deps が前に走らせたときと変わったときだけ走らせます(これまでの useEffect / createEffect の依存と同じ。毎回の描画で走って
//   いなかった処理を、毎回の合わせ直しで走らせないため)。最初は必ず走らせます(マウントの effect と同じ)。
const onChange = <I extends object>(
  deps: (inputs: I) => readonly unknown[],
  step: GridAlignmentStep<I>,
): GridAlignmentStep<I> => {
  let last: readonly unknown[] | null = null;
  return (context) => {
    const next = deps(context.inputs);
    if (last !== null && sameDeps(last, next)) {
      return;
    }
    last = next;
    step(context);
  };
};

export const createGridStateAlignment = <T extends object>(parts: {
  reduce: (state: GridUiState, action: GridUiAction) => GridUiState;
  activeRowFollow: ActiveRowFollowController<T>;
  cellSpan: CellSpanController<T>;
  multiRange: MultiRangeSelectionController<T>;
  detailKeysPruner: DetailKeysPruner<T>;
  rowSelection: RowSelectionCommands<T>;
  newRow: NewRowController<T>;
  edit: EditController<T>;
}): GridStateAlignment<T> => {
  type I = GridAlignInputs<T>;
  // 段階 2 DF-25: 展開中の行が rows から消えたら、そのキーを展開中から外します(知らせは描いた後の detailKeysNotifier)。
  //   serverSide は rows がすべての行ではないので見ません。
  const pruneDetailKeys: GridAlignmentStep<I> = ({ inputs, getUiState, dispatch }) => {
    parts.detailKeysPruner.update({
      enabled: inputs.detailRows && !inputs.serverSide,
      rows: inputs.rows,
      expandedKeys: getUiState().expandedDetailRowKeys,
      keyOf: inputs.rowKeyGetter,
      setExpandedKeys: (keys) => dispatch(gridActions.setExpandedDetailRowKeys(keys)),
    });
  };
  // 1.13.0 のレビュー DB-2: 差分の表示で、アクティブセルの行が削除の行になったら(アクティブセルの行を消した・削除の行を見せ
  //   始めた)、すぐ下(無ければ上)のデータの行へ移します。
  const moveOffRemovedRow: GridAlignmentStep<I> = onChange(
    (inputs) => [inputs.showsRemovedRows, inputs.rowModel, inputs.viewRowCount],
    ({ inputs, getUiState, dispatch }) => {
      if (!inputs.showsRemovedRows) {
        return;
      }
      const activeCell = getUiState().activeCell;
      const row = activeCell === null ? null : resolveRowOffRemovedRow(inputs.rowModel, activeCell.row);
      if (row !== null) {
        dispatch(gridActions.followActiveRow(row, inputs.viewRowCount));
      }
    },
  );
  // 1.16.0 の実アプリの点検 CS6-01: 結合の表が替わったら、アクティブセルと選択を寄せ直します(cellSpan/follow)。
  const followCellSpans: GridAlignmentStep<I> = ({ inputs, dispatch }) => {
    parts.cellSpan.update({ index: inputs.cellSpanIndex, dispatch });
  };
  // 1.19.0: 行の差し替えで足した範囲の端の行のキーが変わった・列の並びや隠し方が変わった・prop を外したら、足した範囲を外します。
  const watchExtraRanges: GridAlignmentStep<I> = ({ inputs, getUiState, dispatch }) => {
    parts.multiRange.update({
      enabled: inputs.multiRange,
      extraSelections: getUiState().extraSelections,
      rowModel: inputs.rowModel,
      columnKeys: inputs.columnKeys,
      getUiState,
      dispatch,
    });
  };
  // E-4c / 1.3.0 S4-09: controlled の行選択を同期し、選んだ行が rows から消えたら選択から外します(知らせは描いた後の update)。
  const alignRowSelection: GridAlignmentStep<I> = (context) => {
    const { inputs } = context;
    parts.rowSelection.align(context, {
      controlledRowSelectionModel: inputs.controlledRowSelection,
      sourceRows: inputs.serverSide ? undefined : { rows: inputs.rows, rowKeyGetter: inputs.rowKeyGetter },
    });
  };
  // 1.2.0 / B-04: activeCellFollows: 'row' のとき、並びが変わったらアクティブセルを行の新しい位置へ動かします。
  const followActiveRow: GridAlignmentStep<I> = ({ inputs, getUiState, dispatch }) => {
    const state = getUiState();
    parts.activeRowFollow.update({
      enabled: inputs.followActiveRow,
      activeCell: state.activeCell,
      selection: state.selection,
      rowModel: inputs.rowModel,
      // セル / 行の選択のドラッグだけ(列幅のドラッグ中などは付いていく。1.2.0 の見直し QG-4)。
      dragging: state.dragState?.type === 'selection' && state.dragState.selectionKind !== 'col',
      // 変更(2.0.1 / SS-6 の見直し): 確定の途中(再入抑止が立っている = すぐ後に編集を終える)は編集していないものとして
      //   付いていきます。Solid 版は確定で書いた行をエディタを閉じる前に反映するので、ここで付いていかないと、方向の無い確定
      //   (外へのフォーカス・候補を押す)で行が動いたとき、後の描画で行モデルが変わらず付いていけず、確定の後処理が動いた行へ
      //   ふつうの移動をして(通知とスクロール)いました。React 版は書いた行と編集の終わりを 1 回で描くので、ここは編集していない。
      editing: state.editingCell !== null && !inputs.editorActionGuardRef.current,
      dispatch,
    });
  };
  // 1.10.0: 入力行の番号が変わったら、編集していない入力行にいたアクティブセルを新しい入力行へ。
  const followNewRow: GridAlignmentStep<I> = (context) => {
    parts.newRow.align(context, context.inputs.rowModel.newRow?.index ?? -1);
  };
  // 監査 RD-1 / RD-3 / 1.11.0 EB-7: 編集していた行が動いたら編集しているセルを付け替え、消えた / エディタの種類が替わったら終えます。
  const alignEdit: GridAlignmentStep<I> = (context) => {
    const { inputs } = context;
    parts.edit.align(context, {
      rowModel: inputs.rowModel,
      visibleColumns: inputs.visibleColumns,
      editorActionGuardRef: inputs.editorActionGuardRef,
      cellsHidden: inputs.cellsHidden,
    });
  };
  // 監査 B-05 補足 / 1.0.2 C-02: 表示の行の数か列の数が減ったら、はみ出したアクティブセルと選択を範囲の中へ詰めます。
  const clampOnSizeChange: GridAlignmentStep<I> = onChange(
    (inputs) => [inputs.viewRowCount, inputs.viewColCount],
    ({ inputs, dispatch }) => {
      dispatch(gridActions.clampSelectionToRowCount(inputs.viewRowCount, inputs.viewColCount));
    },
  );
  const clampToViewSize: GridAlignmentStep<I> = (context) => {
    const { inputs, getUiState, dispatch } = context;
    clampOnSizeChange(context);
    // 追加(2.9.0 / 2.8.0 の総点検 V1-11): 0 行になった後で書いた選択(貼り付けで行がすべて絞り込みから外れたとき)は、数が変わら
    //   なくても外します(無い行のアクティブセルが残り、行が戻ったときに別の行を指していた)。
    if (inputs.viewRowCount === 0 && getUiState().activeCell !== null) {
      dispatch(gridActions.clampSelectionToRowCount(0, inputs.viewColCount));
    }
  };
  const aligner = createStateAligner<I>(parts.reduce, [
    pruneDetailKeys,
    moveOffRemovedRow,
    followCellSpans,
    watchExtraRanges,
    alignRowSelection,
    followActiveRow,
    followNewRow,
    alignEdit,
    clampToViewSize,
  ]);
  return { align: aligner.align, present: aligner.present };
};

// 追加(2.0.0 段 2b / Solid の流儀 SI-2): 行の並びより前の段(元に戻した行に付いていく → ページの寄せ)。これまでは描いた後の
//   レイアウト effect(履歴 → ページ送りの順)で store へ書き戻していました。ページが替わると行モデルが替わるので、行モデルを決める
//   前に導きます。後の段(createGridStateAlignment)はこの段の結果から続けます。
export const createGridPageAlignment = <T extends object>(parts: {
  reduce: (state: GridUiState, action: GridUiAction) => GridUiState;
  history: HistoryController<T>;
  pagination: PaginationController<T>;
  activeRowFollow: ActiveRowFollowController<T>;
  // 持っている値が前と同じとき、後の段まで導いた値(engine/createGridEngine)。
  base: (raw: GridUiState) => GridUiState | null;
}): GridStateAlignment<T, GridPageAlignInputs<T>> => {
  type I = GridPageAlignInputs<T>;
  const pageInputs = (inputs: I): PageAlignInputs => ({
    active: inputs.paginationActive,
    options: inputs.paginationOptions,
    rowCount: inputs.rowCount,
    autoPageSize: inputs.autoPageSize,
    hasNewRow: inputs.hasNewRow,
  });
  // 区切る前の行モデルの位置の引き方(同じ行モデルと木の間は同じもの = 位置の控えを使い回す)。
  let locatorFor: { model: RowModel<T>; tree: HistoryTreeLookup | null; locator: HistoryRowLocator } | null = null;
  const baseLocator = (inputs: I): HistoryRowLocator => {
    if (locatorFor === null || locatorFor.model !== inputs.baseRowModel || locatorFor.tree !== inputs.historyTree) {
      locatorFor = {
        model: inputs.baseRowModel,
        tree: inputs.historyTree,
        locator: createHistoryRowLocator(inputs.baseRowModel, inputs.historyTree),
      };
    }
    return locatorFor.locator;
  };
  // 1.9.0 の点検 T1-03 / T4-01: 元に戻した rows を描くとき、アクティブセルと選択を行のキーで今の並びへ付け替えます(ページ送りでは
  //   ほかのページの行ならそのページへ替える = 1.15.0)。見える所へのスクロールは描いた後(履歴の update の onAfterRestore)。
  const followRestoredRows: GridAlignmentStep<I> = (context) => {
    const { inputs } = context;
    const locator: HistoryRowLocator = {
      getRowKey: (viewIndex) => baseLocator(inputs).getRowKey(viewIndex),
      viewIndexOf: (rowKey) => {
        const absolute = baseLocator(inputs).viewIndexOf(rowKey);
        return absolute < 0 || !inputs.paginationActive
          ? absolute
          : parts.pagination.revealIn(context, pageInputs(inputs), absolute);
      },
    };
    parts.history.align(context, {
      rows: inputs.rows,
      rowLocator: locator,
      noteFollowMove: parts.activeRowFollow.noteFollowMove,
    });
  };
  // 1.15.0: 寄せたページ・先頭の行のページ・アクティブセルの付け替え・入力行で行にしてページを超えたときの次のページ。
  const alignPage: GridAlignmentStep<I> = (context) => {
    parts.pagination.align(context, pageInputs(context.inputs), parts.activeRowFollow.noteRowKept);
  };
  const aligner = createStateAligner<I>(parts.reduce, [followRestoredRows, alignPage], parts.base);
  return { align: aligner.align, present: aligner.present };
};