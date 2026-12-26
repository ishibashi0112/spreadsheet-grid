// 追加(非依存化 ③-6): セル編集セッションのコントローラです(React 非依存。旧 hooks/useGridEditController の
//   本体を移設)。開始 / 確定 / 取消と、確定後のフォーカス復帰 + 隣接セルへの移動(rAF)を担います。
//   - update(args) はレンダー後に毎回呼ばれる前提(hooks/useController)。最新の args(編集中セル /
//     rows / 列 / rowModel / コールバック)を保持し、メソッドはイベント時点の最新値を読みます。
//   - editorActionGuard は「commit / cancel 直後の rAF まで再入を抑止する」共有フラグで、他の hook
//     (ポインタ系)も参照するため { current } の構造的型で受けます(React の RefObject と互換)。
//   - 書き込み経路は clientSide(rows → onRowsChange)と serverSide(applyServerSideCellEdits)の 2 つ。
//     いずれも列パーサ(parseCommittedValue)→ 検証(decideCommitWrite。reject なら { status: 'rejected' })。
import { gridActions, type GridUiAction } from '../model/gridActions';
// 注記: 列 / RowModel の型は logic/(editorValues / validation / serverSideEdits)が現状 React 束縛の
//   gridTypes を参照しているため、ここも同じ束縛を使います(束ね型 F の一般化は ⑤ パッケージ分割で
//   logic/ と一緒に行う)。ランタイムの React 依存はありません。
import type {
  CellCoord,
  EditorCommitDirection,
  EditorCommitResult,
  GridColumn,
  GridSelectEditorOption,
  GridRowKey,
  GridUiState,
  RowModel,
  SpreadsheetGridProps,
} from '../model/gridTypes.unbound';
import { isUnchangedEditorCommit, parseCommittedValue, writeRowsCell } from '../logic/editorValues';
import { decideCellWrite, decideCommitWrite, type ValidationLocaleText } from '../logic/validation';
import { clamp } from '../logic/geometry';
import { findViewRowIndexByKey, isFocusInsideDetailCard, resolveFirstDataColIndex } from '../logic/detailRow';
import { getCellValue, isCellEditable, isColumnEditable, isViewCellEditable, setCellValue } from '../utils/permissions';
import { resolveSelectFillRow, toFillRowColumn } from '../logic/selectFillRow';
import type { ServerSideCellEditInput } from '../logic/serverSideEdits';
import { getActiveElement } from '../utils/shadowDom';
import { readLiveUiState } from './liveUiState';
import { showGridNotice } from './gridNotice';
import { findBodyCellElementAt } from '../utils/bodyCellElement';
import { DEFAULT_GRID_LOCALE_TEXT } from '../logic/localeText';
import type { GridLocaleText } from '../model/gridTypes.core';
import { isNewRowAt, NEW_ROW_KEY, peekEditRow, resolveEditRow, resolveFirstEditableColIndex } from '../logic/newRow';
import { classifyTypingKey, createTypingHold, type TypingHoldReason, type TypingKind } from './typingHold';
import { editorKindOf, hasRowEditor, resolveColumnEditor } from '../logic/columnEditor';
import type { KeyboardCellSpans } from './keyboardController';

export type EditControllerArgs<T extends object> = {
  uiState: GridUiState;
  rows: T[];
  visibleColumns: GridColumn<T>[];
  rowModel: RowModel<T>;
  setEditorInitialValue: (value: string) => void;
  onRowsChange?: (nextRows: T[]) => void;
  applyServerSideCellEdits?: (edits: ServerSideCellEditInput<T>[]) => number;
  dispatch: (action: GridUiAction) => void;
  // フォーカス復帰先(グリッド root)。未マウントなら null。
  gridRootRef: { readonly current: HTMLElement | null };
  // 再入抑止フラグ(共有・可変)。
  editorActionGuardRef: { current: boolean };
  // 追加(監査 RD-6): 確定時に編集可否を再評価するための props です(開始時のゲートだけでは、編集中に
  //   readOnly へ切り替わった / canEditCell の結果が変わった場合に書き込めてしまうため)。未指定は従来どおり。
  readOnly?: boolean;
  // 追加(1.15.0 の実アプリの点検 PG1-01): 新しい編集を始めない(読み込み中 = loading)。確定は止めません(読み込みが始まった
  //   ときに開いていたエディタの確定は書く)。止めるのは新しい編集の開始だけ。
  //   変更(2.8.0): 入口 /lazy がエディタの機能を読んでいる間も(無いまま開くと別のエディタになるため)。
  startLocked?: boolean | undefined;
  canEditCell?: SpreadsheetGridProps<T>['canEditCell'];
  // 追加(英語対応): reject の検査のメッセージの文言(localeText。未指定は日本語の既定)。
  // 変更(2.0.2 / 総点検 P4-01): 取り直しで入力を取り消したときの案内の文言(editCanceledWhileLoading)も読みます。
  localeTexts?: (ValidationLocaleText & Partial<Pick<GridLocaleText, 'editCanceledWhileLoading' | 'editDiscarded' | 'typingStopped'>>) | undefined;
  // 追加(2.0.2 / 総点検 P4-01): serverSideRefetch: 'keep' の取り直しの間(前の行を見せている)か。取り直しが始まったときに開いて
  //   いたエディタは閉じ、セルの近くに案内を出します(これまでは開いたままで、確定しても書かず、打った値が知らせなく消えていた)。
  refetching?: boolean | undefined;
  // 追加(2.8.1 / 総点検 A3-04): 今は打ち始められないが、すぐ打てるようになる理由(未指定は打鍵の止めを始めない)。
  //   waiting = 行の読み込み・取り直し・機能の読み込みを待っている、loadsRows = serverSide(まだ届いていない行がある)、
  //   readOnly = 利用側の readOnly(待っても打てない)、quiet = 案内を出さない(行の読み込みではない)。
  typing?: { readOnly: boolean; waiting: boolean; loadsRows: boolean; quiet?: boolean | undefined } | undefined;
  // 追加(1.2.0 の確かめ直し K): activeCellFollows: 'row'。確定の後の移動(Enter / Tab)の先を、確定した時点の並びの行キーで
  //   覚え、並びが変わった後もその行へ動かします(並べ替えの列を編集すると、確定で行が動いた後に元の座標へ動いていた)。
  followsRow?: boolean | undefined;
  // 追加(1.3.0 / RV5-3): 今の状態(store の getState)。確定の後処理(次のフレーム)の時点で、もう次の編集が始まって
  //   いるかを見ます(未指定は update で受けた値)。
  getUiState?: (() => GridUiState) | undefined;
  // 追加(1.3.0 / S7-03 / S8-04): 編集していた行が表から消えたとき、その行がまだ rows にあるかを行キーで探します
  //   (未指定は rows の index がキー)。
  rowKeyGetter?: ((row: T, index: number) => GridRowKey) | undefined;
  // 追加(1.7.0 / 検索できる選択エディタ): すべての列(非表示も)。select の fillRow で書く項目の検査(reject)に使います
  //   (未指定は visibleColumns)。
  columns?: GridColumn<T>[] | undefined;
  // 追加(1.16.0 / セルの結合): 確定の後の移動は結合の端から(Enter は結合の下へ)。結合の無い構成は未指定。
  cellSpans?: KeyboardCellSpans | undefined;
  // 追加(1.20.0 / 行単位の編集 editMode: 'row'): 行の編集の口(機能 rowEdit の engine/rowEditController。セル単位の編集なら
  //   未指定)。行の編集の行のエディタの確定と取消をここへ回します(下書きへ書く・次の欄・保存・帯へ)。
  rowEdit?: EditRowEditPort<T> | undefined;
  // 追加(1.20.0 / validateRow): セル単位の確定の行の検査(書いて新しくエラーが出るなら文 = エディタを開いたまま)。未指定は見ない。
  checkRowWrite?: ((before: T, after: T) => string | null) | undefined;
};

// 追加(1.20.0 / 行単位の編集): 行の編集の口(core engine/rowEditController が満たす。本体は型だけを持つ)。
export type EditRowEditFieldOutcome =
  | { type: 'rejected'; message: string }
  | { type: 'stay' }
  | { type: 'keep' }
  | { type: 'saved' }
  | { type: 'field'; cell: CellCoord; select?: boolean | undefined }
  | { type: 'strip'; button: 'save' | 'cancel' };

export type EditRowEditPort<T extends object> = {
  owns: (viewRow: number) => boolean;
  commitField: (
    cell: CellCoord,
    column: GridColumn<T>,
    committedValue: unknown,
    direction: EditorCommitDirection | undefined,
    option: GridSelectEditorOption | undefined,
    // 追加(2.0.1 / SS-6): 確定で行を保存するとき、行を書く直前に呼ぶ関数(再入抑止を立ててフォーカスを移す)。
    beforeSaveWrite?: (() => void) | undefined,
  ) => EditRowEditFieldOutcome;
  cancelField: (viewRow: number) => 'row' | 'field' | null;
  focusStrip: (button: 'save' | 'cancel') => boolean;
  openField: (cell: CellCoord, select?: boolean) => void;
  // 行のキーで届いた確定(閉じた後の custom エディタの ctx.commit・表から外れた行の打ちかけ)。行の編集の行なら下書きへ書いて
  //   結果を返し、ほかの行なら null。
  commitKeyed: (
    rowKey: GridRowKey,
    column: GridColumn<T>,
    committedValue: unknown,
    option: GridSelectEditorOption | undefined,
    lost: boolean,
  ) => EditorCommitResult | null;
};

// 行の編集の帯(シェルが描く)。
const ROW_EDIT_STRIP_SELECTOR = '[data-ssg-row-edit-strip]';

// 追加(1.4.1 / AP-11): 開いたままの custom エディタの編集をグリッドが終えた(endEditLeftOpen)後に、そのセッションの ctx.commit
//   を編集していたセルへ書く関数です(onBlur でサーバーの検査を待ってから確定する作りの値を捨てない)。1 回だけ効きます。
export type LateEditCommit = (value: unknown) => EditorCommitResult;
// custom エディタの箱が登録する受け取り口(終えたときに、そのセッションの LateEditCommit を渡す)。
export type LateEditCommitReceiver = (commit: LateEditCommit) => void;

// 追加(2.0.0 / Solid の流儀 SI-2): 編集の付け替えを描くときに導くための見え方(engine/gridStateAlignment の入力から)。
export type EditAlignView<T extends object> = {
  rowModel: RowModel<T>;
  visibleColumns: readonly GridColumn<T>[];
  editorActionGuardRef: { current: boolean };
  // 追加(カード表示): セルを描いていない見せ方(view="cards")か。開いていた編集は、打ちかけを行へ確定して終えます。
  cellsHidden?: boolean | undefined;
};

// 追加(2.0.0): 合わせ直しの途中の値(engine/stateAlignment の GridAlignmentContext と同じ形)。
export type EditAlignContext = {
  getUiState: () => GridUiState;
  dispatch: (action: GridUiAction) => void;
};

export type EditController<T extends object> = {
  update: (args: EditControllerArgs<T>) => void;
  // 追加(2.0.0 / Solid の流儀 SI-2): 編集していた行が動いたら編集しているセルを付け替える・行が消えた / エディタの種類が
  //   替わったら編集を終える、を描くときに導く値にします(engine/gridStateAlignment の段)。これまでは描いた後の update の中で
  //   store へ書き戻していました。打ちかけの確定やフォーカスの戻し(利用者の rows へ書く・DOM)は、次の update で行います。
  align: (context: EditAlignContext, view: EditAlignView<T>) => void;
  activateSingleCell: (cell: CellCoord) => void;
  startEditWithValue: (cell: CellCoord, initialValue: string) => void;
  // 変更(1.7.0 / 検索できる選択エディタ): select エディタが候補を選んで確定したときは option を添えます(列の fillRow で
  //   ほかの項目も同じ 1 回の編集で書く)。
  //   追加(実アプリの点検 S2-01 / S3-01): forwardText は、確定を待っている間に打った文字です(検索できる選択エディタの取得中の
  //   Enter / Tab)。確定して動いた先のセルを、その文字から打ち始めます(編集できないセルなら捨てる)。
  commitEdit: (
    committedValue: unknown,
    direction?: EditorCommitDirection,
    option?: GridSelectEditorOption,
    forwardText?: string,
  ) => EditorCommitResult;
  cancelEdit: () => void;
  // 追加(1.3.0 / S7-03 / S8-04): 組み込みのエディタ(text / number / date)が、打ちかけを確定する関数を預けます(描くたびに今の
  //   打ちかけで預け直す。select / custom は null)。編集していた行が絞り込みから外れてエディタが先に外れても、その行へ確定できる
  //   ように(エディタが外れると blur を待てない)。
  registerDraftFlush: (flush: (() => void) | null) => void;
  // 追加(1.20.0 / 行単位の編集): 預かった打ちかけの確定を今すぐ呼びます(預かっていれば true)。行の編集でほかの行・表の外を
  //   押したとき、エディタの blur を待たずに下書きへ書いてから保存するのに使います。
  flushDraft: () => boolean;
  // 追加(1.4.1 / 2026-11-09 実アプリの総点検 AP-11): グリッドの中を押してフォーカスをルートへ移した直後に呼びます(core
  //   pointerInteractionsController)。custom エディタが開いたまま(onBlur で ctx.commit / ctx.cancel を呼ばない作り)なら、
  //   グリッドが編集を終えます(打ちかけは書かない)。これまではエディタが開いたまま残り、別のセルをダブルクリックするまで
  //   グリッドのキー操作が効かなかった。その後に届いた ctx.commit は、登録された受け取り口へ渡す関数で編集していたセルへ書きます
  //   (1.0.1 で押したときに終える直しを戻した理由 = レビュー RA-3 の、onBlur で非同期に確定する作りの値が消えること、への対処)。
  //   組み込みのエディタは blur で自分で確定 / 取り消すので何もしません。
  endEditLeftOpen: () => void;
  // 追加(1.4.1 / AP-11): custom エディタの箱が、遅れて届く ctx.commit の受け取り口を登録します(戻り値で外す。外すのは今も
  //   その受け取り口が登録されているときだけ = 次のセッションの箱が先に登録していても消さない)。
  registerLateCommitReceiver: (receiver: LateEditCommitReceiver) => () => void;
  // 追加(2.8.1 / 総点検 V3-03・A3-04): 外の都合で入力が途切れた後の打鍵の止め(controllers/typingHold)です。
  //   guardKey = このキーを受けないなら true(案内も出す)。止めを始めるのは、編集していた行が消えたとき・取り直しで編集を取り消した
  //   とき(holdTyping。Solid 版の非同期の行の待ちはシェルが呼ぶ)・行の読み込みを待っている間に打ち始めたとき。
  guardKey: (event: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean }) => boolean;
  // 貼り付け・日本語の変換の開始を受けないなら true。
  guardTyping: () => boolean;
  // 止めを始めて、アクティブセルの近くに案内を出します。
  holdTyping: (reason: TypingHoldReason) => void;
  // 選択を動かした(エンジンの store の dispatch)・Escape。
  releaseTyping: () => void;
  // 追加(2.8.1 / 総点検 V3-08): 変換を始めたセルを行と列のキーで控え、確定したときに今の位置を探します(無ければ null)。
  captureCell: (cell: CellCoord) => (() => CellCoord | null) | null;
  // 追加(1.4.1 / AP-11 のレビュー): グリッドを外したときに呼びます(React の useController / Solid の connectController)。
  //   外した後に届いた ctx.commit を書きません(1.4.0 までと同じく何もしない。古い rows で親の新しい行を上書きしない)。
  dispose: () => void;
};

// 追加(audit RD-1 / RD-3): 編集セッションの「同一性」です。editingCell は view / 論理 index だけを
//   持つため、編集中に rows が差し替わって行順が変わる(ポーリング更新 / SSRM refresh / 外部からの
//   applyState 等)と、確定値が「同じ index に来た別の行」へ書き込まれていました。開始時の rowKey /
//   columnKey を控えておき、update のたびに index との対応を確かめます(詳細は update 内のコメント)。
type EditIdentity = {
  rowKey: GridRowKey;
  columnKey: string;
  // この同一性が指していた editingCell(前回 update 時点)。
  cell: CellCoord;
  // 追加(1.11.0 / レビュー EB-7): editorForRow のある列で、編集を始めたときのエディタの種類(ほかの列と入力行は undefined)。
  editorKind?: string | undefined;
  // 追加(1.12.0 の実アプリの点検 RC3-05): 編集を始めたときのセルの値(入力行は undefined)。開いたときの値のまま確定したとき、
  //   その間に外で値が変わっていたら書き戻さない(すべて置換の間に開いたエディタの Enter で置換を取り消していた)。
  startValue?: { value: unknown } | undefined;
};

// editorForRow のある列のこの行のエディタの種類(複数選択の select は別の種類)。ほかの列と入力行は undefined(見ない)。
const editorKindAt = <T extends object>(current: Pick<EditAlignView<T>, 'rowModel' | 'visibleColumns'>, cell: CellCoord): string | undefined => {
  const column = current.visibleColumns[cell.col];
  if (!column || !hasRowEditor(column) || isNewRowAt(current.rowModel, cell.row)) {
    return undefined;
  }
  return editorKindOf(resolveColumnEditor(column, current.rowModel.getRow(cell.row) as T | undefined));
};

// 追加(1.12.0 の実アプリの点検 RC3-05): 編集を始めたときのセルの値。入力行と行の無いセルは undefined。
const startValueAt = <T extends object>(
  current: Pick<EditAlignView<T>, 'rowModel' | 'visibleColumns'>,
  cell: CellCoord,
): { value: unknown } | undefined => {
  const column = current.visibleColumns[cell.col];
  if (!column || isNewRowAt(current.rowModel, cell.row)) {
    return undefined;
  }
  const row = current.rowModel.getRow(cell.row) as T | undefined;
  return row == null ? undefined : { value: getCellValue(row, column) };
};

// 追加(確定後のアクティブセル上書き): 方向なしの確定(エディタの blur / custom の commit(value) / select の
//   候補クリック / editorEnterMove 'none')の時点のアクティブセルと選択です。後処理(rAF)で「編集していたセルを
//   単一選択にする」前に、ここから変わっていないかを参照で比べます(edit/stop はどちらの参照も保ち、セルの
//   クリック / ドラッグ / 行・列ヘッダーの選択 / 命令的 API は新しい参照を作る)。
type SelectionSnapshot = Pick<GridUiState, 'activeCell' | 'selection'>;

const isSelectionChangedSince = (
  snapshot: SelectionSnapshot,
  uiState: GridUiState,
): boolean =>
  uiState.activeCell !== snapshot.activeCell || uiState.selection !== snapshot.selection;

// 追加(編集確定後のフォーカス奪取): commit / cancel 後の rAF でグリッドへフォーカスを戻してよいかです。
//   - どこにもない(null / body)→ 戻す。Enter / Tab / Escape で確定・取消してエディタが外れた直後はここ。
//   - グリッドのルート内(まだ残っているエディタ / セルのクリックでフォーカスを受けたルート / imeDirectInput
//     の入力受け)→ 戻す(ルートへの focus は imeDirectInput 有効時は入力受けへ回る)。
//   - グリッド外の要素(上部バーの入力欄 / ページ内の別フォーム / 別のグリッド)→ 戻さない。エディタの blur で
//     確定したとき、クリック先の入力欄からフォーカスを奪い返さない(ポップオーバーの監査 C-3 と同じ方針)。
//   - 展開行カード内(ルート内だが消費側の UI)→ 従来どおり奪わない。
const shouldRestoreFocusAfterEdit = (root: HTMLElement): boolean => {
  if (isFocusInsideDetailCard(root)) {
    return false;
  }
  const doc = root.ownerDocument;
  const active = getActiveElement(root);
  // 追加(1.17.0 / 見出しのフィルター欄): 欄(ルートの中の入力欄)を押して確定したときは奪わない。
  if (active !== null && typeof active.closest === 'function' && active.closest('.ssg-header-filter-row') !== null) {
    return false;
  }
  // 追加(1.20.0 / 行単位の編集): 最後の欄の Tab で行の編集の帯のボタンへ移したときも奪わない。
  if (active !== null && typeof active.closest === 'function' && active.closest(ROW_EDIT_STRIP_SELECTOR) !== null) {
    return false;
  }
  return (
    active === null ||
    active === doc.body ||
    active === doc.documentElement ||
    root.contains(active)
  );
};

// 追加(1.3.0 / S7-03 / S8-04): フォーカスがどこにも無い(body / html / null = 持っていた要素が外れた)かです。
const isFocusDropped = (root: HTMLElement): boolean => {
  const doc = root.ownerDocument;
  const active = getActiveElement(root);
  return active === null || active === doc.body || active === doc.documentElement;
};

// 追加(1.0.1 / 2026-11-09 実アプリの総点検 AP-05): エディタの中でキー(Enter / Tab / Escape)を押して確定・取消したかです
//   (フォーカスがグリッドのルートの中のエディタ = .ssg-cell-editor にある)。このときは、エディタが外れる前にフォーカスを
//   ルートへ移し、移動も次のフレームを待たずに行います。次のフレームまでフォーカスが body に落ちていたため、速い入力
//   (バーコードリーダー・自動入力)の確定直後のキーが捨てられ、値の頭が欠けたり、別の行へずれたりしていた。
const isFocusInsideEditor = (root: HTMLElement | null): root is HTMLElement => {
  if (root === null) {
    return false;
  }
  const active = getActiveElement(root);
  return (
    active !== null &&
    active !== root &&
    root.contains(active) &&
    typeof active.closest === 'function' &&
    active.closest('.ssg-cell-editor') !== null &&
    !isFocusInsideDetailCard(root)
  );
};

// 追加(1.7.0 / 検索できる選択エディタ): 選んだ値と fillRow の項目を 1 つの行へ書いた rows(ほかの行は参照のまま)。
const writeRowWithFill = <T extends object,>(
  rows: T[],
  sourceRowIndex: number,
  column: GridColumn<T>,
  value: unknown,
  fill: Record<string, unknown>,
): T[] =>
  rows.map((currentRow, index) =>
    index === sourceRowIndex ? ({ ...(setCellValue(currentRow, column, value) as object), ...fill } as T) : currentRow,
  );

// 追加(1.16.0 の別視点のレビュー M1): 縦の結合の左上で fillRow の候補を選んだとき、結合したほかの行へも値と fillRow の項目を
//   書いた rows(結合が無ければ渡した rows のまま)。
const writeFillToMergedRows = <T extends object,>(
  args: EditControllerArgs<T>,
  rows: T[],
  editingCell: CellCoord,
  column: GridColumn<T>,
  value: unknown,
  fill: Record<string, unknown>,
): T[] => {
  const span = args.cellSpans?.current().getSpan(editingCell.row, editingCell.col) ?? null;
  if (span === null || span.left !== span.right || span.top === span.bottom) {
    return rows;
  }
  const { rowModel } = args;
  let out: T[] | null = null;
  for (let viewRow = span.top; viewRow <= span.bottom; viewRow += 1) {
    if (viewRow === editingCell.row) {
      continue;
    }
    const source = rowModel.getSourceIndex(viewRow);
    const target = source === undefined ? undefined : (out ?? rows)[source];
    if (source === undefined || target == null) {
      continue;
    }
    if (
      !isViewCellEditable({ readOnly: args.readOnly, canEditCell: args.canEditCell }, rowModel, viewRow, editingCell.col, target, column) ||
      decideCellWrite(column, target, value, args.localeTexts, true).action === 'reject'
    ) {
      continue;
    }
    out ??= rows.slice();
    out[source] = { ...(setCellValue(target, column, value) as object), ...fill } as T;
  }
  return out ?? rows;
};

// fillRow の項目の serverSide の書き戻し(行の項目へそのまま書く列で渡す)。
const toFillRowEdits = <T extends object,>(fill: Record<string, unknown> | null, viewIndex: number): ServerSideCellEditInput<T>[] =>
  fill === null
    ? []
    : Object.keys(fill).map((key) => ({ viewIndex, column: toFillRowColumn<T>(key), value: fill[key] }));

export const createEditController = <T extends object>(): EditController<T> => {
  let args: EditControllerArgs<T> | null = null;
  let identity: EditIdentity | null = null;
  // 追加(1.3.0 / RV5-3): まだ済んでいない確定 / 取消の後処理(次のフレーム)。その前に次の編集が始まったら superseded に
  //   して、後処理はしません(フォーカスをルートへ戻すと、始まったばかりのエディタからフォーカスを奪い、続けて打った文字が
  //   捨てられていた。エディタを開いたまま別のセルを押し、1 フレームの内に打つと先頭の文字しか残らなかった)。
  let pendingAfterEdit: { superseded: boolean } | null = null;
  // 追加(1.3.0 / S7-03 / S8-04): 編集していた行が表から消えたとき(絞り込みから外れた・rows が別の行に替わった)に、エディタの
  //   確定(フォーカスを外して blur で受ける)を書き込む先(行と列のキー。書けなければ commitByKey が書かない)。
  let lostEditTarget: EditIdentity | null = null;
  let lostEditHandled = false;
  // finishLostEdit の中(エディタの blur の確定は lostEditTarget へ。無ければ書かない = 消えた行の座標に来た別の行へ書かない)。
  let finishingLostEdit = false;
  // 今のエディタの打ちかけを確定する関数(registerDraftFlush。編集が終われば null)。
  let draftFlush: (() => void) | null = null;
  // 追加(1.4.1 / AP-11): 今の custom エディタの箱が登録した、遅れて届く ctx.commit の受け取り口。
  let lateCommitReceiver: LateEditCommitReceiver | null = null;
  // 追加(1.4.1 / AP-11 のレビュー): 遅れた確定で最後に onRowsChange へ渡した行と、そのときの rows。親が描き直す前に次の
  //   遅れた確定が届いたら(2 つの検査が同時に終わったなど)、渡した行の上に書きます(前の確定を消さない。history の
  //   pendingRows と同じ考え方)。
  let keyedWrite: { from: T[]; rows: T[] } | null = null;

  // 指定セルの rowKey / columnKey を読みます(行が無い = SSRM 未ロード / 範囲外なら null)。
  const readKeysAt = (
    current: Pick<EditAlignView<T>, 'rowModel' | 'visibleColumns'>,
    cell: CellCoord,
  ): { rowKey: GridRowKey; columnKey: string } | null => {
    const column = current.visibleColumns[cell.col];
    if (!column || cell.row < 0 || cell.row >= current.rowModel.getRowCount()) {
      return null;
    }
    // 追加(1.10.0 / 入力行): 入力行は NEW_ROW_KEY(行が増えて入力行の番号が変わっても、入力行の編集として付いていく)。
    if (isNewRowAt(current.rowModel, cell.row)) {
      return { rowKey: NEW_ROW_KEY, columnKey: column.key };
    }
    if (current.rowModel.getRow(cell.row) === undefined) {
      return null;
    }
    return { rowKey: current.rowModel.getRowKey(cell.row), columnKey: column.key };
  };

  // 同一性から現在の view 座標を探します(行は O(行数) の走査。rows の差し替え時だけ呼ばれます)。
  // 追加(2.0.2 / 総点検 P2-01 の別視点の見直し): 行のキーで今の行の番号を探します(列は見ない。無ければ -1)。
  const locateRowByKey = (current: Pick<EditAlignView<T>, 'rowModel'>, rowKey: GridRowKey): number => {
    if (Object.is(rowKey, NEW_ROW_KEY)) {
      return current.rowModel.newRow?.index ?? -1;
    }
    const rowCount = current.rowModel.getRowCount();
    for (let row = 0; row < rowCount; row += 1) {
      if (current.rowModel.getRow(row) !== undefined && Object.is(current.rowModel.getRowKey(row), rowKey)) {
        return row;
      }
    }
    return -1;
  };

  // 追加(2.8.1 / 総点検 V3-03・A3-04): 打鍵の止め。
  const typingHold = createTypingHold();

  // discarded(2.9.0 / 2.8.0 の総点検「より良くできる所」1)は止めではなく、打ちかけを書けずに捨てたことの案内だけです。
  const showTypingNotice = (current: EditControllerArgs<T>, cell: CellCoord | null, reason: TypingHoldReason | 'discarded') => {
    const root = current.gridRootRef.current;
    if (root === null || !root.isConnected) {
      return;
    }
    const columnKey = cell === null ? undefined : current.visibleColumns[cell.col]?.key;
    const anchor = cell === null || columnKey === undefined ? null : findBodyCellElementAt(root, cell.row, columnKey);
    const textKey = reason === 'loading' ? 'editCanceledWhileLoading' : reason === 'moved' ? 'typingStopped' : 'editDiscarded';
    showGridNotice(root, anchor, current.localeTexts?.[textKey] ?? DEFAULT_GRID_LOCALE_TEXT[textKey]);
  };

  // 打ちかけを書けずに編集を終えるとき、開いたときの値から変えていれば案内を出します(これまでは打った値が知らせなく消えていた)。
  const noticeDiscarded = (current: EditControllerArgs<T>, lost: EditIdentity | null, column: GridColumn<T> | undefined, committedValue: unknown, row?: T) => {
    if (
      lost !== null &&
      lost.startValue !== undefined &&
      (column === undefined || !isUnchangedEditorCommit(column, lost.startValue.value, committedValue, row))
    ) {
      showTypingNotice(current, readLiveUiState(current).activeCell, current.typing?.loadsRows === true && row === undefined ? 'loading' : 'discarded');
    }
  };

  const readActiveKeys = (current: EditControllerArgs<T>, cell: CellCoord | null) =>
    cell === null ? null : readKeysAt(current, cell);

  // moved は打っていた行がもう無いので、選び直すまで受けません(どのセルとも合わないキー)。
  const holdTyping = (reason: TypingHoldReason) => {
    if (args !== null) {
      const cell = readLiveUiState(args).activeCell;
      typingHold.begin(reason, reason === 'moved' ? { rowKey: '', columnKey: '' } : readActiveKeys(args, cell));
      showTypingNotice(args, cell, reason);
    }
  };

  // 今のアクティブセルが「待てば打てるようになる」セルか(行がまだ届いていない・読み込みや取り直しの間)。
  const isWaitingToType = (current: EditControllerArgs<T>, cell: CellCoord): boolean => {
    const { typing, rowModel } = current;
    const column = current.visibleColumns[cell.col];
    if (typing === undefined || typing.readOnly || column === undefined || !isColumnEditable(false, column)) {
      return false;
    }
    const row = peekEditRow(rowModel, cell.row);
    if (row === undefined) {
      return (
        typing.loadsRows &&
        cell.row < rowModel.getRowCount() &&
        rowModel.getLabelRow?.(cell.row) === undefined &&
        !isNewRowAt(rowModel, cell.row)
      );
    }
    return (
      typing.waiting &&
      resolveColumnEditor(column, row)?.type !== 'checkbox' &&
      isViewCellEditable({ readOnly: false, canEditCell: current.canEditCell }, rowModel, cell.row, cell.col, row, column)
    );
  };

  const guard = (kind: TypingKind): boolean => {
    const current = args;
    if (current === null) {
      return false;
    }
    const cell = readLiveUiState(current).activeCell;
    let reason = typingHold.check(kind, readActiveKeys(current, cell));
    if (reason === null) {
      if (kind !== 'text' || cell === null || !isWaitingToType(current, cell)) {
        return false;
      }
      reason = 'loading';
      typingHold.begin(reason, readActiveKeys(current, cell));
    }
    if (reason !== 'loading' || current.typing?.quiet !== true) {
      showTypingNotice(current, cell, reason);
    }
    return true;
  };

  const guardKey: EditController<T>['guardKey'] = (event) => {
    if (event.key === 'Escape') {
      typingHold.release();
      return false;
    }
    const kind = classifyTypingKey(event);
    return kind !== null && guard(kind);
  };

  const captureCell = (cell: CellCoord) => {
    const keys = args === null ? null : readKeysAt(args, cell);
    if (keys === null) {
      return null;
    }
    return () => (args === null ? null : locateIdentity(args, { ...keys, cell }));
  };

  const locateIdentity = (
    current: Pick<EditAlignView<T>, 'rowModel' | 'visibleColumns'>,
    target: EditIdentity,
  ): CellCoord | null => {
    const col = current.visibleColumns.findIndex(
      (column) => column.key === target.columnKey,
    );
    if (col < 0) {
      return null;
    }
    const row = locateRowByKey(current, target.rowKey);
    return row < 0 ? null : { row, col };
  };

  // 追加(2.0.0): 合わせ直し(align)で編集を終えた後に、描いた後の update で済ませること。
  //   - lost: 編集していた行が表から消えた(打ちかけをその行へ確定し、フォーカスをグリッドへ)。
  //   - cancel: editorForRow の列でエディタの種類が替わった(取り消しと同じ後処理)。
  type PendingEnd =
    | { kind: 'lost'; identity: EditIdentity; flush: (() => void) | null; holdTyping: boolean }
    | { kind: 'cancel'; row: number; identity: EditIdentity; flush: (() => void) | null };
  let pendingEnd: PendingEnd | null = null;
  // 追加(2.9.0 の見直し): 立っている間の commitEdit は書かずに、打ちかけの値だけを渡します(取り消すときに、打ちかけがあったかを見る)。
  let readDraft: ((value: unknown) => void) | null = null;

  // 変更(2.0.0 / Solid の流儀 SI-2): 編集しているセルの付け替えは、描くときに導く値にしました(engine/gridStateAlignment の段。
  //   描いた後に store へ書き戻すと、Solid 2.0 の開発時の知らせ EFFECT_WRITES_OWN_SOURCE = 書く前の値で 1 回描いていた)。
  //   dispatch は合わせ直しの途中の値へ当たります。利用者の rows へ書く・フォーカスを動かすのは次の update(finishPendingEnd)。
  const align = (context: EditAlignContext, view: EditAlignView<T>) => {
    const editingCell = context.getUiState().editingCell;
    if (!editingCell) {
      identity = null;
      draftFlush = null;
      return;
    }
    // 追加(カード表示): 編集中にカード表示へ替わったら、消えた行のときと同じ道で打ちかけを行へ確定して終えます(エディタは
    //   もう描かれないので、残すとキー操作が効かなくなる)。
    if (view.cellsHidden === true) {
      if (identity !== null && !view.editorActionGuardRef.current) {
        pendingEnd = { kind: 'lost', identity, flush: draftFlush, holdTyping: false };
      }
      identity = null;
      draftFlush = null;
      context.dispatch(gridActions.stopEdit());
      return;
    }
    const keysHere = readKeysAt(view, editingCell);
    const matchesIdentity =
      identity !== null &&
      keysHere !== null &&
      Object.is(keysHere.rowKey, identity.rowKey) &&
      keysHere.columnKey === identity.columnKey;
    if (matchesIdentity) {
      // 同じ行 / 列を指している(通常の再レンダー、または下の再ターゲット後)。座標だけ更新します。
      identity = { ...identity!, cell: editingCell };
      cancelIfEditorKindChanged(context, view, editingCell);
      return;
    }
    const sameCellAsBefore =
      identity !== null &&
      identity.cell.row === editingCell.row &&
      identity.cell.col === editingCell.col;
    if (identity === null || !sameCellAsBefore) {
      // 新しい編集セッションの開始(startEdit 直後)。この時点の行 / 列を同一性として控えます。
      identity = keysHere
        ? { ...keysHere, cell: editingCell, editorKind: editorKindAt(view, editingCell), startValue: startValueAt(view, editingCell) }
        : null;
      // 追加(1.3.0 / RV5-3): 前の編集の後処理がまだなら取りやめ、再入抑止も外します(新しいエディタの確定が空振りしない)。
      if (pendingAfterEdit !== null) {
        pendingAfterEdit.superseded = true;
        pendingAfterEdit = null;
        view.editorActionGuardRef.current = false;
      }
      return;
    }
    // 座標は変わっていないのに行 / 列のキーが変わった = 編集中に rows / columns が差し替わった。
    //   同一性を手がかりに現在位置を探し、見つかれば editingCell をそこへ再ターゲット(RD-1)、
    //   見つからなければ編集を終了します(RD-3: editingCell が残ってキー操作が全滅するのを防ぐ)。
    // 追加(2.0.1 / SS-6): ガードが立っている = グリッドが確定で行を書いて、すぐ編集を終える途中です(commitEdit)。付いて
    //   いかずに、ここで編集を終えます(React 版は書いた行と編集の終わりを 1 回で描くので、この形を見ない。Solid 版は書いた
    //   行をその場で反映するので、付いていかせると編集とアクティブセルが動いた行へ移っていた)。消えた行のときも同じです
    //   (打ちかけは確定したところ)。
    if (view.editorActionGuardRef.current) {
      identity = null;
      draftFlush = null;
      context.dispatch(gridActions.stopEdit());
      return;
    }
    const located = locateIdentity(view, identity);
    if (located) {
      identity = { ...identity, cell: located };
      // 変更(1.2.0 の確かめ直し J): アクティブセルと選択も一緒に付いていく(これまでは startEdit で、選択だけ元の位置に残った)。
      context.dispatch(gridActions.retargetEdit(located, view.rowModel.getRowCount()));
      cancelIfEditorKindChanged(context, view, located);
    } else {
      // 変更(2.0.0): 編集を終えるのはここ(導く値)。打ちかけの確定とフォーカスは次の update で(finishLostEdit)。
      const lost = identity;
      identity = null;
      const flush = draftFlush;
      draftFlush = null;
      pendingEnd = { kind: 'lost', identity: lost, flush, holdTyping: true };
      context.dispatch(gridActions.stopEdit());
    }
  };

  const update = (next: EditControllerArgs<T>) => {
    const refetchStarted = next.refetching === true && args?.refetching !== true;
    args = next;
    if (refetchStarted) {
      scheduleRefetchCancel(next);
    }
    const end = pendingEnd;
    pendingEnd = null;
    if (end?.kind === 'lost') {
      finishLostEdit(next, end.identity, end.flush, end.holdTyping);
    } else if (end?.kind === 'cancel') {
      finishKindCancel(next, end.row, end.identity, end.flush);
    }
  };

  // 追加(2.0.2 / 総点検 P4-01): serverSideRefetch: 'keep' の取り直しが始まったら、開いているセルのエディタを閉じて案内を出します。
  //   取り直しの間は前の行を見せているだけで(行の位置は新しい結果と合わない)、確定しても書かないため(1.5.0 から。readOnly に
  //   取り直しを入れている)、開いたままだと打った値が知らせなく消えていました。行の編集(editMode: 'row')の欄は下書きへ書き、
  //   保存は取り直しの後なので閉じません(1.20.0 の RH4-01)。描いた後(update)ではなく次のマイクロタスクで閉じます(描いている
  //   途中に store へ書かない。その間に確定・取り消しで編集が終わっていれば何もしない)。
  const scheduleRefetchCancel = (next: EditControllerArgs<T>) => {
    const cell = readLiveUiState(next).editingCell;
    if (cell === null || next.editorActionGuardRef.current || next.rowEdit?.owns(cell.row) === true) {
      return;
    }
    queueMicrotask(() => {
      const current = args;
      if (current === null || current.refetching !== true || current.editorActionGuardRef.current) {
        return;
      }
      const now = readLiveUiState(current).editingCell;
      if (now === null || now.row !== cell.row || now.col !== cell.col) {
        return;
      }
      cancelEdit();
      // 追加(2.8.1 / 総点検 A3-04): 続けて打っている文字を、届いた行へ入れません。
      holdTyping('loading');
    });
  };

  // 追加(1.11.0 / レビュー EB-7): editorForRow のある列で、編集の間に外から行が変わってエディタの種類が替わったら、編集を
  //   取り消します(開いた時と別の種類のエディタで確定すると、数値の 40 が checkbox の false になるなど値が変わっていた)。
  // 変更(2.0.0): 編集を終えるのは合わせ直しで、取り消しの後処理(フォーカス・行の編集の欄)は次の update で。
  const cancelIfEditorKindChanged = (context: EditAlignContext, view: EditAlignView<T>, cell: CellCoord) => {
    if (identity === null || identity.editorKind === undefined || editorKindAt(view, cell) === identity.editorKind) {
      return;
    }
    const canceled = identity;
    const flush = draftFlush;
    identity = null;
    draftFlush = null;
    if (view.editorActionGuardRef.current) {
      return;
    }
    pendingEnd = { kind: 'cancel', row: cell.row, identity: canceled, flush };
    context.dispatch(gridActions.stopEdit());
  };

  // 取り消し(cancelEdit)と同じ後処理です(編集は合わせ直しで終えている)。エディタはもう外れているので、フォーカスが body に
  //   落ちていればルートへ戻します。
  const finishKindCancel = (next: EditControllerArgs<T>, row: number, canceled: EditIdentity, flush: (() => void) | null) => {
    if (next.editorActionGuardRef.current) {
      return;
    }
    // 案内は、打ちかけがあったときだけ出します(開いただけなら消えたものは無い)。
    const draft: { value: unknown }[] = [];
    if (flush !== null) {
      readDraft = (value) => draft.push({ value });
      try {
        flush();
      } finally {
        readDraft = null;
      }
    }
    lostEditHandled = false;
    lostEditTarget = null;
    next.editorActionGuardRef.current = true;
    let immediate = moveFocusToRootFromEditor();
    const root = next.gridRootRef.current;
    if (!immediate && root !== null && root.isConnected && isFocusDropped(root)) {
      root.focus({ preventScroll: true });
      immediate = true;
    }
    next.rowEdit?.cancelField(row);
    scheduleAfterEdit(null, null, undefined, immediate);
    if (draft.length > 0) {
      const column = (next.columns ?? next.visibleColumns).find((candidate) => candidate.key === canceled.columnKey);
      noticeDiscarded(next, canceled, column, draft[0].value, next.rowModel.getRow(row));
    }
  };

  // 追加(1.3.0 / Solid 版の品質の段 2 S7-03 / S8-04): 編集していた行が表から消えたときの終わり方です。これまでは知らせなく
  //   編集を終え(打ちかけは捨てる)、エディタと一緒にフォーカスも消えて body に落ち、押すまでキー操作が効かなかった。
  //   - 行がまだ rows にある(絞り込みから外れた。今日の絞り込みで 0 時をまたいだ など)→ 打ちかけを確定してその行へ書く。
  //   - rows に無い(rows がすべて別の行に替わった)/ serverSide → 取り消す。
  //   どちらもフォーカスはグリッドに残します。打ちかけはエディタが持っているので、組み込みのエディタは預かった関数
  //   (registerDraftFlush)で確定し、それ以外はフォーカスをルートへ移してエディタの blur の確定を受けます。どちらの確定
  //   (commitEdit)も lostEditTarget の行へ向けます(blur で確定しないエディタ = select は取り消し)。
  // 変更(2.0.0): 編集を終える(stopEdit)のは合わせ直し(align)で、ここは描いた後の確定とフォーカスだけです。
  const finishLostEdit = (
    next: EditControllerArgs<T>,
    lost: EditIdentity,
    flush: (() => void) | null,
    holdTyping: boolean,
  ) => {
    if (next.editorActionGuardRef.current) {
      return;
    }
    // 追加(2.8.1 / 総点検 V3-03): 続けて打っている文字を、同じ番号に来た別の行へ入れません(行が残っていて列だけが隠れたとき =
    //   列のグループを閉じた後などは、選び直しが済んでいるので止めない)。案内は続きのキーが来たときだけ出します(絞り込みで外れて
    //   打ちかけを確定したときなど、打つ手がもう止まっていれば出さない)。
    if (holdTyping && next.visibleColumns.some((column) => column.key === lost.columnKey)) {
      const reason: TypingHoldReason = next.typing?.loadsRows === true && next.rowModel.getRow(lost.cell.row) === undefined ? 'loading' : 'moved';
      typingHold.begin(reason, { rowKey: lost.rowKey, columnKey: lost.columnKey });
    }
    lostEditTarget = lost;
    lostEditHandled = false;
    finishingLostEdit = true;
    let movedFocus: boolean;
    try {
      if (flush !== null) {
        // 行が絞り込みから外れると、エディタはこの時点でもう外れている(blur は来ない)。打ちかけをここで確定し、
        //   下の blur の確定は書かない(lostEditTarget を空に)。
        flush();
        lostEditTarget = null;
      }
      movedFocus = moveFocusToRootFromEditor();
    } finally {
      finishingLostEdit = false;
      lostEditTarget = null;
    }
    // エディタと一緒にフォーカスが body に落ちていれば、次のフレームを待たずにルートへ戻します(すぐ打ったキーも効く)。
    const root = next.gridRootRef.current;
    if (!movedFocus && root !== null && root.isConnected && isFocusDropped(root)) {
      root.focus({ preventScroll: true });
      movedFocus = true;
    }
    // エディタの blur で確定 / 取り消しが済んだ(cancelEdit が後処理まで予約した)なら、ここでは何もしません。
    if (lostEditHandled && next.editorActionGuardRef.current) {
      lostEditHandled = false;
      return;
    }
    lostEditHandled = false;
    next.editorActionGuardRef.current = true;
    scheduleAfterEdit(null, null, undefined, movedFocus);
  };

  const findSourceIndexByKey = (current: EditControllerArgs<T>, rowKey: GridRowKey): number => {
    const { rows, rowKeyGetter } = current;
    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      if (row !== undefined && Object.is(rowKeyGetter ? rowKeyGetter(row, index) : index, rowKey)) {
        return index;
      }
    }
    return -1;
  };

  const activateSingleCell = (cell: CellCoord) => {
    if (args === null) {
      return;
    }
    args.dispatch(gridActions.startSelection(cell));
    args.dispatch(gridActions.endSelection());
    args.dispatch(gridActions.activateCell(cell));
  };

  const startEditWithValue = (cell: CellCoord, initialValue: string) => {
    if (args === null || args.startLocked === true) {
      return;
    }
    args.setEditorInitialValue(initialValue);
    args.dispatch(gridActions.startEdit(cell));
  };

  // 追加(実アプリの点検 S2-01 / S3-01): 印字キーの打ち始めと同じく、編集できるセルならその文字から編集を始めます(チェック
  //   ボックスの列・編集できないセル・ラベル行では捨てる。core keyboardController の印字キーと同じ判定)。
  const startTypedEdit = (cell: CellCoord, text: string) => {
    if (args === null) {
      return;
    }
    const row = resolveEditRow(args.rowModel, cell.row);
    const column = args.visibleColumns[cell.col];
    if (
      args.startLocked === true ||
      !row ||
      !column ||
      resolveColumnEditor(column, row)?.type === 'checkbox' ||
      !isViewCellEditable(
        { readOnly: args.readOnly, canEditCell: args.canEditCell },
        args.rowModel,
        cell.row,
        cell.col,
        row,
        column,
      )
    ) {
      return;
    }
    startEditWithValue(cell, text);
  };

  // commit / cancel 直後の後処理(rAF): フォーカスをグリッドへ戻し(グリッド外 / 展開行カード内に
  //   フォーカスがある場合は奪わない = shouldRestoreFocusAfterEdit)、必要なら隣接セルへ移動してから
  //   再入抑止を解除します。ガードを立てるのは呼び出し側(旧実装と同じ順序を保つため)。
  //   変更(確定後のアクティブセル上書き): stayedFrom(方向なしの確定時点のスナップショット)があり、rAF までに
  //   アクティブセル / 選択が変わっていれば、編集していたセルへ戻しません。グリッド内の別のセルや行・列ヘッダーを
  //   押したことで blur 確定した場合、押した操作(アクティブセル / ドラッグ選択の開始)を上書きしていたため。
  //   方向付きの移動(Enter / Tab / commit(value, direction))は従来どおり常に行います。
  //   変更(1.0.1 / AP-05): immediate(エディタの中のキーで確定・取消した)ときは、呼び出し側が stopEdit の前にフォーカスを
  //   ルートへ移し、後処理は stopEdit を反映した描画の直後(マイクロタスク)に行います。描画がまだなら(React の外から
  //   確定したなど)従来どおり次のフレーム。後処理は一度だけです。
  // 縦の移動の先の行(行の数に収め、ラベル行は同じ向きに読み飛ばす。FC-18)。
  const resolveMoveRow = (rowModel: RowModel<T>, nextRow: number, fromRow: number | undefined): number => {
    const rowCount = rowModel.getRowCount();
    let row = clamp(nextRow, 0, Math.max(rowCount - 1, 0));
    // 追加(FC-18): 縦の移動(Enter / Shift+Enter)はラベル行に止まらず、同じ向きに読み飛ばします(↑↓ のキーと同じ。
    //   端までラベル行しか無ければ確定した行に留まる)。従来はラベル行に止まり、続けて打った文字が捨てられていた。
    const { getLabelRow } = rowModel;
    if (getLabelRow && fromRow !== undefined && row !== fromRow) {
      const step = row > fromRow ? 1 : -1;
      while (row >= 0 && row < rowCount && getLabelRow(row)) {
        row += step;
      }
      if (row < 0 || row >= rowCount) {
        row = clamp(fromRow, 0, Math.max(rowCount - 1, 0));
      }
    }
    return row;
  };

  const scheduleAfterEdit = (
    nextCell: CellCoord | null,
    stayedFrom: SelectionSnapshot | null = null,
    // 追加(1.0 前の最終チェック FC-18): 確定した行(縦の移動でラベル行を読み飛ばす向きを決める)。
    fromRow?: number,
    immediate = false,
    // 追加(1.2.0 の確かめ直し K): 移動の先の行のキー('row' のとき。確定した時点の並びで決めたもの)。
    targetRowKey?: GridRowKey,
    // 追加(実アプリの点検 S2-01 / S3-01): 動いた先のセルの打ち始めの文字。
    forwardText?: string,
    // 追加(1.20.0 / 行単位の編集): 動いた先のセルで続けてすること(次の欄のエディタを開く)。
    then?: (cell: CellCoord) => void,
  ) => {
    const current = args;
    if (current === null) {
      return;
    }
    let done = false;
    const pending = { superseded: false };
    pendingAfterEdit = pending;
    // 確定 / 取消した編集(描いた時点の editingCell。次の編集は新しい値になる)。
    const finishedEditingCell = current.uiState.editingCell;
    const run = (final: boolean) => {
      if (done) {
        return;
      }
      if (pending.superseded) {
        done = true;
        return;
      }
      // 追加(1.3.0 / RV5-3): 描く前に次の編集が始まっていれば(update がまだ受けていない)、後処理はせず再入抑止だけ外します。
      const live = args === null ? null : (args.getUiState?.() ?? null);
      if (live !== null && live.editingCell !== null && live.editingCell !== finishedEditingCell) {
        done = true;
        if (pendingAfterEdit === pending) {
          pendingAfterEdit = null;
        }
        current.editorActionGuardRef.current = false;
        return;
      }
      // マイクロタスクの時点で編集の終了がまだ描かれていなければ(エディタが残っている)、次のフレームに任せます。
      if (!final && (args === null || args.uiState.editingCell !== null)) {
        return;
      }
      done = true;
      if (pendingAfterEdit === pending) {
        pendingAfterEdit = null;
      }
      const root = current.gridRootRef.current;
      if (root !== null && shouldRestoreFocusAfterEdit(root)) {
        root.focus();
      }
      if (
        nextCell !== null &&
        args !== null &&
        // 追加(2.9.0 / 2.8.0 の総点検 V1-11): 確定で絞り込みから外れて 0 行になったら、無い行を選びません。
        args.rowModel.getRowCount() > 0 &&
        !(stayedFrom !== null && isSelectionChangedSince(stayedFrom, args.uiState))
      ) {
        // 行数 / 列数は rAF 時点の最新 args で clamp します(旧 boundsRef 相当)。
        const colCount = args.visibleColumns.length;
        // 変更(1.2.0 の確かめ直し K): 'row' では、確定した時点の並びで決めた行を今の並びで探します(見つからなければ座標)。
        // 追加(1.10.0 / 入力行): NEW_ROW_KEY は今の入力行(下書きを行にして入力行が 1 つ下へ動いた後も、入力行へ移る)。
        const followed =
          targetRowKey === undefined
            ? -1
            : Object.is(targetRowKey, NEW_ROW_KEY)
              ? (args.rowModel.newRow?.index ?? -1)
              : findViewRowIndexByKey(args.rowModel, targetRowKey, new Map());
        const row = followed >= 0 ? followed : resolveMoveRow(args.rowModel, nextCell.row, fromRow);
        const target = { row, col: clamp(nextCell.col, 0, Math.max(colCount - 1, 0)) };
        activateSingleCell(target);
        current.editorActionGuardRef.current = false;
        if (then !== undefined) {
          then(target);
        } else if (forwardText !== undefined && forwardText !== '') {
          startTypedEdit(target, forwardText);
        }
        return;
      }
      current.editorActionGuardRef.current = false;
    };
    if (immediate) {
      queueMicrotask(() => run(false));
    }
    requestAnimationFrame(() => run(true));
  };

  // 追加(AP-05): エディタの中のキーで確定・取消したときは、エディタが外れる前にフォーカスをルートへ移します(ガードを
  //   立てた後に呼ぶ = 移したことによるエディタの blur の確定は空振りになる)。移したら true。
  // 変更(2.0.1 / SS-6 の見直し): フォーカスがあったエディタの中の要素を返します(移さなかったら null)。行を書く前に移すように
  //   したので、書く処理が投げたときに戻すため(returnFocusToEditor)。
  const takeFocusFromEditor = (): HTMLElement | null => {
    const root = args?.gridRootRef.current ?? null;
    if (!isFocusInsideEditor(root)) {
      return null;
    }
    const active = getActiveElement(root) as HTMLElement | null;
    root.focus({ preventScroll: true });
    return active;
  };
  const moveFocusToRootFromEditor = (): boolean => takeFocusFromEditor() !== null;
  // 追加(2.0.1 / SS-6 の見直し): 行を書く処理(利用者の onRowsChange など)が投げたら、書く前にルートへ移したフォーカスを
  //   エディタへ戻します。編集は開いたままなので、直す前と同じくキーと Escape がエディタに届くように。
  const returnFocusToEditor = (editor: HTMLElement | null) => {
    if (editor !== null && editor.isConnected && typeof editor.focus === 'function') {
      editor.focus({ preventScroll: true });
    }
  };

  // 追加(1.7.0): select の fillRow で書く項目(無ければ null)。行のキーは今の位置の行で引きます。
  const resolveFillRow = (
    current: EditControllerArgs<T>,
    column: GridColumn<T>,
    row: T,
    viewRow: number,
    option: GridSelectEditorOption | undefined,
  ): Record<string, unknown> | null =>
    option === undefined
      ? null
      : resolveSelectFillRow(
          column,
          row,
          current.rowModel.getRowKey(viewRow),
          option,
          current.columns ?? current.visibleColumns,
          current.localeTexts,
        );

  // 追加(1.10.0 / 入力行): 入力行のエディタの確定です。書き込みの規則(編集できるか・パーサ・検査・fillRow)はほかの行と同じで、
  //   書く先が下書き(rowModel.newRow)です。値を書いた下書きは、Enter(下へ)と最後の列の Tab(右へ)で行にし、次の入力行へ
  //   移ります(Enter は同じ列、Tab は最初の編集できる列)。そのほかの移動(上へ・左へ・入力行の中の右へ)は動くだけで、
  //   行を出たら(上へ)newRowController が行にします。
  const commitNewRowEdit = (
    current: EditControllerArgs<T>,
    editingCell: CellCoord,
    intendedCell: CellCoord,
    committedValue: unknown,
    direction: EditorCommitDirection | undefined,
    option: GridSelectEditorOption | undefined,
    forwardText: string | undefined,
  ): EditorCommitResult => {
    const { rowModel, visibleColumns, uiState, dispatch, editorActionGuardRef } = current;
    const entry = rowModel.newRow;
    const column = visibleColumns[editingCell.col];
    const row = entry?.ensureRow();
    if (!entry || !column || !row) {
      dispatch(gridActions.stopEdit());
      return { status: 'noop' };
    }
    if (
      !isViewCellEditable(
        { readOnly: current.readOnly, canEditCell: current.canEditCell },
        rowModel,
        editingCell.row,
        editingCell.col,
        row,
        column,
      )
    ) {
      editorActionGuardRef.current = true;
      dispatch(gridActions.stopEdit());
      scheduleAfterEdit(null);
      noticeDiscarded(current, identity, column, committedValue, row);
      return { status: 'noop' };
    }
    if (!isUnchangedEditorCommit(column, getCellValue(row, column), committedValue, row)) {
      const parsedValue = parseCommittedValue(column, committedValue, row, current.localeTexts?.multiSelectSeparator);
      const decision = decideCommitWrite(column, row, parsedValue, current.localeTexts);
      if (decision.action === 'reject') {
        return { status: 'rejected', message: decision.message };
      }
      const fill =
        option === undefined
          ? null
          : resolveSelectFillRow(column, row, current.rowModel.getRowKey(editingCell.row) ?? NEW_ROW_KEY, option, current.columns ?? visibleColumns, current.localeTexts);
      const next =
        fill === null ? setCellValue(row, column, parsedValue) : ({ ...(setCellValue(row, column, parsedValue) as object), ...fill } as T);
      entry.writeRow(next);
    }
    // 行にして次の入力行へ(Enter = 下へ、最後の列の Tab = 右へ)。
    // 変更(1.10.0 の実アプリの点検 E2-04): 右に編集できる列が残っていない(採番の列など、読み取り専用の列が最後にある)ときの
    //   Tab も最後の列の Tab と同じに行にします(読み取り専用の列へ移って、次の Tab でグリッドの外へ出ていた)。
    const hasEditableColumnAfter = (): boolean => {
      const draftRow = entry.peekRow() ?? row;
      for (let col = editingCell.col + 1; col < visibleColumns.length; col += 1) {
        const next = visibleColumns[col];
        if (
          next !== undefined &&
          isViewCellEditable({ readOnly: current.readOnly, canEditCell: current.canEditCell }, rowModel, editingCell.row, col, draftRow, next)
        ) {
          return true;
        }
      }
      return false;
    };
    const pastLastColumn = direction === 'right' && (intendedCell.col > visibleColumns.length - 1 || !hasEditableColumnAfter());
    let target = intendedCell;
    let targetRowKey: GridRowKey | undefined = intendedCell.row === editingCell.row ? NEW_ROW_KEY : undefined;
    // 変更(2.0.1 / SS-6): ガードを立ててフォーカスを移すのを、下書きを行にする(onRowsChange)前にしました(commitEdit と同じ
    //   わけ。Solid 版で、行にした反映の中の合わせ直しが入力行の編集とアクティブセルを次の入力行へ付いていかせ、
    //   onActiveCellChange が React 版・1.21.1 と違っていた)。
    editorActionGuardRef.current = true;
    const movedFrom = takeFocusFromEditor();
    const immediate = movedFrom !== null;
    if ((direction === 'down' || pastLastColumn) && entry.hasDraft()) {
      try {
        entry.commit();
      } catch (error) {
        editorActionGuardRef.current = false;
        returnFocusToEditor(movedFrom);
        throw error;
      }
      const firstCol = resolveFirstEditableColIndex(visibleColumns, current.readOnly);
      target = { row: editingCell.row, col: pastLastColumn && firstCol >= 0 ? firstCol : editingCell.col };
      targetRowKey = NEW_ROW_KEY;
    } else if (direction === 'down') {
      targetRowKey = NEW_ROW_KEY;
    }
    scheduleAfterEdit(
      target,
      direction === undefined ? { activeCell: uiState.activeCell, selection: uiState.selection } : null,
      editingCell.row,
      immediate,
      targetRowKey,
      direction === undefined ? undefined : forwardText,
    );
    dispatch(gridActions.stopEdit());
    return { status: 'committed' };
  };

  // 追加(1.20.0 / 行単位の編集): 行の編集の行のエディタの確定です。下書きへ書いた後、行の編集の決めた先へ移ります。保存したら
  //   null(セル単位の確定と同じ後処理を続ける)。
  const commitRowEditField = (
    current: EditControllerArgs<T>,
    rowEdit: EditRowEditPort<T>,
    editingCell: CellCoord,
    committedValue: unknown,
    direction: EditorCommitDirection | undefined,
    option: GridSelectEditorOption | undefined,
    beforeSaveWrite: () => void,
  ): EditorCommitResult | null => {
    const { visibleColumns, uiState, dispatch, editorActionGuardRef } = current;
    const column = visibleColumns[editingCell.col];
    if (!column) {
      dispatch(gridActions.stopEdit());
      return { status: 'noop' };
    }
    const outcome = rowEdit.commitField(editingCell, column, committedValue, direction, option, beforeSaveWrite);
    switch (outcome.type) {
      case 'saved':
        return null;
      case 'rejected':
        return { status: 'rejected', message: outcome.message };
      case 'keep':
        // 保存できず、エラーは行の全体(帯)。エディタは開いたまま(この欄のエラーの印は付けない)。
        return { status: 'committed' };
      case 'strip': {
        editorActionGuardRef.current = true;
        const focused = rowEdit.focusStrip(outcome.button);
        const immediate = focused ? false : moveFocusToRootFromEditor();
        scheduleAfterEdit(focused ? null : editingCell, null, editingCell.row, immediate);
        dispatch(gridActions.stopEdit());
        return { status: 'committed' };
      }
      case 'field': {
        editorActionGuardRef.current = true;
        const immediate = moveFocusToRootFromEditor();
        const select = outcome.select === true;
        scheduleAfterEdit(outcome.cell, null, editingCell.row, immediate, undefined, undefined, (cell) => rowEdit.openField(cell, select));
        dispatch(gridActions.stopEdit());
        return { status: 'committed' };
      }
      default: {
        editorActionGuardRef.current = true;
        const immediate = moveFocusToRootFromEditor();
        scheduleAfterEdit(
          editingCell,
          direction === undefined ? { activeCell: uiState.activeCell, selection: uiState.selection } : null,
          editingCell.row,
          immediate,
        );
        dispatch(gridActions.stopEdit());
        return { status: 'committed' };
      }
    }
  };

  const commitEdit = (
    committedValue: unknown,
    direction?: EditorCommitDirection,
    option?: GridSelectEditorOption,
    forwardText?: string,
  ): EditorCommitResult => {
    if (args === null) {
      return { status: 'noop' };
    }
    if (readDraft !== null) {
      readDraft(committedValue);
      return { status: 'noop' };
    }
    const {
      uiState,
      visibleColumns,
      rowModel,
      rows,
      applyServerSideCellEdits,
      onRowsChange,
      dispatch,
      editorActionGuardRef,
    } = args;
    if (editorActionGuardRef.current) {
      return { status: 'noop' };
    }
    // 追加(1.3.0 / S7-03 / S8-04): 編集していた行が表から消えた(finishLostEdit がフォーカスを外した blur)。
    // 変更(2.0.0): 編集は合わせ直しで終えている(editingCell は null)ので、editingCell を見る前に受けます。
    if (finishingLostEdit) {
      const target = lostEditTarget;
      lostEditTarget = null;
      if (target === null) {
        return { status: 'noop' };
      }
      const current = args;
      const result = commitByKey(current, target, committedValue, true, option);
      if (result.status === 'noop') {
        const sourceIndex = findSourceIndexByKey(current, target.rowKey);
        noticeDiscarded(
          current,
          target,
          (current.columns ?? current.visibleColumns).find((candidate) => candidate.key === target.columnKey),
          committedValue,
          sourceIndex < 0 ? undefined : current.rows[sourceIndex],
        );
      }
      return result;
    }
    if (!uiState.editingCell) {
      return { status: 'noop' };
    }

    const editingCell = uiState.editingCell;
    // 追加(1.16.0 / セルの結合): 結合したセルの確定の後は結合の端から動きます(横へは入った行、縦へは入った列)。
    const editSpan = args.cellSpans?.current().getSpan(editingCell.row, editingCell.col) ?? null;
    const editEntry = editSpan ? (args.cellSpans?.entryFor({ row: editSpan.top, col: editSpan.left }) ?? editingCell) : editingCell;
    const intendedCell: CellCoord =
      direction === 'down'
        ? { row: (editSpan?.bottom ?? editingCell.row) + 1, col: editEntry.col }
        : direction === 'up'
          ? { row: (editSpan?.top ?? editingCell.row) - 1, col: editEntry.col }
          : direction === 'right'
            ? { row: editEntry.row, col: (editSpan?.right ?? editingCell.col) + 1 }
            : direction === 'left'
              ? // 変更(1.0.2 / 2026-11-09 実アプリの総点検 F-04): 左は操作用の合成列(行ドラッグのハンドル列・展開トグル列)へ
                //   入りません(先頭のデータ列の Shift+Tab / custom の commit(v, 'left') で、ハンドル列に止まっていた)。
                { row: editEntry.row, col: Math.max((editSpan?.left ?? editingCell.col) - 1, resolveFirstDataColIndex(visibleColumns)) }
              : editingCell;

    // 追加(1.10.0 / 入力行): 入力行の編集は下書きへ書きます(onRowsChange は行にするときだけ)。
    if (isNewRowAt(rowModel, editingCell.row)) {
      return commitNewRowEdit(args, editingCell, intendedCell, committedValue, direction, option, forwardText);
    }
    // 追加(1.20.0 / 行単位の編集): 行の編集の行は行の編集の下書きへ書きます(保存したら下のセル単位と同じ後処理)。
    let rowEditSaved = false;
    // 追加(2.0.1 / SS-6): 行を保存する前にフォーカスをルートへ移したか(下の後処理をすぐに = セル単位の確定と同じ)。
    let focusMovedBeforeSave = false;
    let editorBeforeSave: HTMLElement | null = null;
    if (args.rowEdit?.owns(editingCell.row) === true) {
      // 追加(2.0.1 / SS-6): 行を保存して書く直前に、セル単位の確定と同じく再入抑止を立ててフォーカスを移します(下の書く前と同じ
      //   わけ)。書く処理が投げたら再入抑止を外します(編集は開いたまま)。
      let guardedForSave = false;
      let routed: EditorCommitResult | null;
      try {
        routed = commitRowEditField(args, args.rowEdit, editingCell, committedValue, direction, option, () => {
          guardedForSave = true;
          editorActionGuardRef.current = true;
          editorBeforeSave = takeFocusFromEditor();
          focusMovedBeforeSave = editorBeforeSave !== null;
        });
      } catch (error) {
        if (guardedForSave) {
          editorActionGuardRef.current = false;
          returnFocusToEditor(editorBeforeSave);
        }
        throw error;
      }
      if (routed !== null) {
        return routed;
      }
      rowEditSaved = true;
    }
    const column = visibleColumns[editingCell.col];
    const originalRowIndex = rowModel.getSourceIndex(editingCell.row);
    const row = applyServerSideCellEdits
      ? rowModel.getRow(editingCell.row)
      : rows[originalRowIndex];
    if (!column || !row) {
      dispatch(gridActions.stopEdit());
      return { status: 'noop' };
    }
    // 追加(監査 RD-6): 確定時点で編集不可(編集中に readOnly へ切替 / canEditCell が false へ変化)なら
    //   書き込まずに編集を終了します(cancel と同じ後処理)。
    if (
      !rowEditSaved &&
      !isViewCellEditable(
        { readOnly: args.readOnly, canEditCell: args.canEditCell },
        rowModel,
        editingCell.row,
        editingCell.col,
        row,
        column,
      )
    ) {
      editorActionGuardRef.current = true;
      dispatch(gridActions.stopEdit());
      scheduleAfterEdit(null);
      noticeDiscarded(args, identity, column, committedValue, row);
      return { status: 'noop' };
    }

    // 追加(1.0 前の最終チェック FC-09): 何も変えずに確定したら書き込まず(onRowsChange / updateRows を呼ばず、履歴も
    //   積まない)、確定と同じ後処理(フォーカス復帰 + 方向への移動)だけをします。
    const currentValue = getCellValue(row, column);
    const startValue =
      identity !== null && identity.cell.row === editingCell.row && identity.cell.col === editingCell.col ? identity.startValue : undefined;
    // 変更(1.12.0 の実アプリの点検 RC3-05): 開いたときの値のまま確定したとき、その間に外(すべて置換・applyRows・親の rows の
    //   差し替え)で値が変わっていたら書きません(外の値を残す。開いたときの値で書き戻していた)。
    const unchanged =
      rowEditSaved ||
      isUnchangedEditorCommit(column, currentValue, committedValue, row) ||
      (startValue !== undefined &&
        !Object.is(startValue.value, currentValue) &&
        isUnchangedEditorCommit(column, startValue.value, committedValue, row));
    // 変更(2.0.1 / SS-6): 書く処理はここで決めて(検査で拒むときはエディタを開いたまま戻る)、下でガードとフォーカスの移動の
    //   後に呼びます。
    let write: (() => void) | null = null;
    if (!unchanged && applyServerSideCellEdits) {
      const parsedValue = parseCommittedValue(column, committedValue, row, args.localeTexts?.multiSelectSeparator);
      const decision = decideCommitWrite(column, row, parsedValue, args.localeTexts);
      if (decision.action === 'reject') {
        return { status: 'rejected', message: decision.message };
      }
      // 追加(1.7.0): fillRow の項目も同じ 1 回の書き戻しで(行ごとに 1 つの updateRows にまとまる)。
      const fill = resolveFillRow(args, column, row, editingCell.row, option);
      // 追加(1.20.0 / validateRow): 書いて新しくエラーが出る行は書きません(エディタを開いたまま)。
      if (args.checkRowWrite !== undefined) {
        const written = setCellValue(row, column, parsedValue);
        const after = fill === null ? written : ({ ...(written as object), ...fill } as T);
        const rowError = args.checkRowWrite(row, after);
        if (rowError !== null) {
          return { status: 'rejected', message: rowError };
        }
      }
      write = () =>
        applyServerSideCellEdits([
          { viewIndex: editingCell.row, column, value: parsedValue },
          ...toFillRowEdits<T>(fill, editingCell.row),
        ]);
    } else if (!unchanged && onRowsChange) {
      const parsedValue = parseCommittedValue(column, committedValue, row, args.localeTexts?.multiSelectSeparator);
      const decision = decideCommitWrite(column, row, parsedValue, args.localeTexts);
      if (decision.action === 'reject') {
        return { status: 'rejected', message: decision.message };
      }
      // 追加(1.7.0): fillRow の項目を同じ行へ重ねます(onRowsChange は 1 回 = 元に戻すも 1 回)。
      const fill = resolveFillRow(args, column, row, editingCell.row, option);
      let nextRows =
        fill === null
          ? writeRowsCell(rows, originalRowIndex, column, parsedValue)
          : writeRowWithFill(rows, originalRowIndex, column, parsedValue, fill);
      // 追加(1.16.0 の別視点のレビュー M1): 縦に結合したセルで fillRow の候補を選んだら、結合したほかの行にも同じ値と fillRow の
      //   項目を書きます(値は結合の決まりで写るが、ほかの項目は左上の行にしか入らなかった)。書くのはそのセルが編集できて、
      //   検査で拒まれない行だけ(結合の決まりと同じ)。
      if (fill !== null) {
        nextRows = writeFillToMergedRows(args, nextRows, editingCell, column, parsedValue, fill);
      }
      // 追加(1.20.0 / validateRow): 書いて新しくエラーが出る行は書きません(エディタを開いたまま)。
      if (args.checkRowWrite !== undefined) {
        const after = nextRows[originalRowIndex];
        const rowError = after === undefined ? null : args.checkRowWrite(row, after);
        if (rowError !== null) {
          return { status: 'rejected', message: rowError };
        }
      }
      write = () => onRowsChange(nextRows);
    }

    // 旧実装と同じ順序: ガード → rAF 予約 → stopEdit。
    // 変更(AP-05): エディタの中のキーで確定したときは、予約の前にフォーカスをルートへ移します。
    // 変更(2.0.1 / SS-6): ガードを立ててフォーカスを移すのを、行を書く前にしました。Solid 版は書いた行をその場で反映する
    //   (onRowsChange の後の反映。primitives/userCallback)ので、書いた後にすると、反映の中の合わせ直し(align)が
    //   エディタを開いたままの表を見て、並べ替えで動いた行へ編集とアクティブセルを付いていかせていました(通知と
    //   スクロールが一瞬その行へ。2.0.0 から)。ガードが立っている間の合わせ直しは付いていかずに編集を終えます(align)。
    //   React 版は書いた行と編集の終わりを 1 回で描くので、見える動きは変わりません。
    editorActionGuardRef.current = true;
    const movedFrom = takeFocusFromEditor();
    const immediate = movedFrom !== null || focusMovedBeforeSave;
    if (write !== null) {
      try {
        write();
      } catch (error) {
        // 利用者の onRowsChange が投げた。編集は開いたまま(これまでと同じ)で、再入抑止を外し、フォーカスをエディタへ戻します。
        editorActionGuardRef.current = false;
        returnFocusToEditor(movedFrom);
        throw error;
      }
      // 修正(2.9.0 / 総点検 A1-07): 利用者が onRowsChange の中で表を外した(dispose 済み)。後処理はもう要りません。
      if ((args as EditControllerArgs<T> | null) === null) {
        editorActionGuardRef.current = false;
        return { status: 'committed' };
      }
    }
    // 追加(1.2.0 の確かめ直し K): 'row' では移動の先の行を確定した時点の並び(書き込む前の行モデル)のキーで覚えます。
    let targetRowKey: GridRowKey | undefined;
    if (args.followsRow === true) {
      const targetRow = resolveMoveRow(rowModel, intendedCell.row, editingCell.row);
      if (rowModel.getRow(targetRow) != null || rowModel.getLabelRow?.(targetRow) !== undefined) {
        targetRowKey = rowModel.getRowKey(targetRow);
      }
    }
    scheduleAfterEdit(
      intendedCell,
      direction === undefined
        ? { activeCell: uiState.activeCell, selection: uiState.selection }
        : null,
      editingCell.row,
      immediate,
      targetRowKey,
      direction === undefined ? undefined : forwardText,
    );
    dispatch(gridActions.stopEdit());
    return { status: 'committed' };
  };

  const cancelEdit = () => {
    if (args === null || args.editorActionGuardRef.current) {
      return;
    }
    // finishLostEdit の中のエディタの blur の取り消し(select など)。後処理はここで予約します。
    lostEditHandled = true;
    lostEditTarget = null;
    // 旧実装と同じ順序: ガード → stopEdit → rAF 予約。
    const editingRow = args.uiState.editingCell?.row;
    args.editorActionGuardRef.current = true;
    const immediate = moveFocusToRootFromEditor();
    args.dispatch(gridActions.stopEdit());
    // 追加(1.20.0 / 行単位の編集): Escape なら行の編集を取り消します(select の blur などはその欄を閉じるだけ)。
    if (editingRow !== undefined) {
      args.rowEdit?.cancelField(editingRow);
    }
    scheduleAfterEdit(null, null, undefined, immediate);
  };

  const registerDraftFlush = (flush: (() => void) | null) => {
    draftFlush = flush;
  };

  const flushDraft = (): boolean => {
    const flush = draftFlush;
    if (flush === null || args === null || args.editorActionGuardRef.current) {
      return false;
    }
    flush();
    return true;
  };

  // 行と列のキーで決めたセルへの確定です。消えた行への確定(finishLostEdit の中のエディタの blur。1.3.0 / S7-03 / S8-04)と、
  //   グリッドが終えた custom エディタの編集への遅れて届いた確定(1.4.1 / AP-11)に使います。行と列はキーで今の位置を探します
  //   (押した後に並びが変わっても、編集していたセルへ書く)。書けない(行か列が無い・編集できない・serverSide で行が表に無い)
  //   ときは書きません。アクティブセルとフォーカスは動かしません(押した先の操作を上書きしない)。lost は消えた行の確定
  //   (エディタの blur が rejected を受けると取り消しへ進むため、従来どおり noop を返す)。
  const commitByKey = (
    current: EditControllerArgs<T>,
    target: EditIdentity,
    committedValue: unknown,
    lost?: boolean,
    option?: GridSelectEditorOption,
  ): EditorCommitResult => {
    // 追加(2.0.2 / 総点検 P2-01): 消えた編集の確定は、隠れた列(列のグループを閉じた・applyState で隠した)へも書きます。
    //   グループの開閉のボタンはフォーカスを動かさないので、エディタの blur の確定より先に列が隠れ、打ちかけが捨てられていた。
    const column =
      current.visibleColumns.find((candidate) => candidate.key === target.columnKey) ??
      (lost ? current.columns?.find((candidate) => candidate.key === target.columnKey) : undefined);
    // 遅れた確定のセルを開き直して編集している間は書きません(開き直したエディタは古い値で始まっているので、ここで書くと
    //   その確定が書いた値を古い値で上書きする)。編集中のセルはイベントの時点の状態から読む(描き直す前でも)。
    const editing = lost ? null : readLiveUiState(current).editingCell;
    const editingKeys = editing && readKeysAt(current, editing);
    if (
      column === undefined ||
      (editingKeys && Object.is(editingKeys.rowKey, target.rowKey) && editingKeys.columnKey === target.columnKey)
    ) {
      return { status: 'noop' };
    }
    // 追加(1.10.0 / 入力行): 入力行の遅れた確定は下書きへ書きます。
    if (Object.is(target.rowKey, NEW_ROW_KEY)) {
      const entry = current.rowModel.newRow;
      const entryRow = entry?.peekRow();
      if (!entry || entryRow === undefined) {
        return { status: 'noop' };
      }
      // 変更(2.0.2 / 総点検 P2-01 の別視点の見直し): 隠れた列は編集していたときの位置で見ます(下の行の確定と同じ)。
      const visibleCol = current.visibleColumns.indexOf(column);
      const colIndex = visibleCol >= 0 ? visibleCol : target.cell.col;
      if (
        !isViewCellEditable(
          { readOnly: current.readOnly, canEditCell: current.canEditCell },
          current.rowModel,
          entry.index,
          colIndex,
          entryRow,
          column,
        )
      ) {
        return { status: 'noop' };
      }
      if (isUnchangedEditorCommit(column, getCellValue(entryRow, column), committedValue, entryRow)) {
        return { status: 'committed' };
      }
      const parsedEntryValue = parseCommittedValue(column, committedValue, entryRow, current.localeTexts?.multiSelectSeparator);
      const entryDecision = decideCommitWrite(column, entryRow, parsedEntryValue, current.localeTexts);
      if (entryDecision.action === 'reject') {
        return lost ? { status: 'noop' } : { status: 'rejected', message: entryDecision.message };
      }
      entry.writeRow(setCellValue(entryRow, column, parsedEntryValue));
      return { status: 'committed' };
    }
    // 追加(1.20.0 / 行単位の編集): 行の編集の行の遅れた確定は下書きへ書きます(保存は行の編集が決める)。
    const rowEditResult = current.rowEdit?.commitKeyed(target.rowKey, column, committedValue, option, lost === true) ?? null;
    if (rowEditResult !== null) {
      return rowEditResult;
    }
    // 変更(2.0.2 / 総点検 P2-01 の別視点の見直し): 行はキーで探し、列は見えていればその位置、隠れていれば編集していたときの位置で
    //   見ます(隠れた列への確定を serverSide でも書く。locateIdentity は見えている列でしか探さない)。
    const visibleCol = current.visibleColumns.indexOf(column);
    const locatedRow = locateRowByKey(current, target.rowKey);
    const locatedCell = locatedRow < 0 ? null : { row: locatedRow, col: visibleCol >= 0 ? visibleCol : target.cell.col };
    let row: T | undefined;
    let sourceIndex = -1;
    const rows = keyedWrite !== null && keyedWrite.from === current.rows ? keyedWrite.rows : current.rows;
    if (current.applyServerSideCellEdits !== undefined) {
      row = locatedCell === null ? undefined : current.rowModel.getRow(locatedCell.row);
    } else if (current.onRowsChange !== undefined) {
      sourceIndex = findSourceIndexByKey(current, target.rowKey);
      row = sourceIndex < 0 ? undefined : rows[sourceIndex];
    }
    // 編集できるかは今の位置で見ます(表から外れた行は外れる前の位置。finishLostEdit と同じ)。
    const cell = locatedCell ?? target.cell;
    if (
      row === undefined ||
      !isCellEditable(
        { readOnly: current.readOnly, canEditCell: current.canEditCell },
        // 変更(1.15.0 / ページ送り): 利用側へ渡す行の番号は全ページの通し番号。
        cell.row + (current.rowModel.pageStart ?? 0),
        cell.col,
        row,
        column,
        { sourceRowIndex: sourceIndex >= 0 ? sourceIndex : current.rowModel.getSourceIndex(cell.row), rowKey: target.rowKey },
      )
    ) {
      return { status: 'noop' };
    }
    if (isUnchangedEditorCommit(column, getCellValue(row, column), committedValue, row)) {
      return { status: 'committed' };
    }
    const parsedValue = parseCommittedValue(column, committedValue, row, current.localeTexts?.multiSelectSeparator);
    const decision = decideCommitWrite(column, row, parsedValue, current.localeTexts);
    if (decision.action === 'reject') {
      return lost ? { status: 'noop' } : { status: 'rejected', message: decision.message };
    }
    const fill =
      option === undefined
        ? null
        : resolveSelectFillRow(column, row, target.rowKey, option, current.columns ?? current.visibleColumns, current.localeTexts);
    // 追加(1.20.0 の見直し / validateRow): 遅れた確定も、書いて新しくエラーが出る行は書きません(エディタの確定と同じ)。
    if (current.checkRowWrite !== undefined) {
      const written = setCellValue(row, column, parsedValue);
      const after = fill === null ? written : ({ ...(written as object), ...fill } as T);
      const rowError = current.checkRowWrite(row, after);
      if (rowError !== null) {
        return lost ? { status: 'noop' } : { status: 'rejected', message: rowError };
      }
    }
    if (current.applyServerSideCellEdits !== undefined && locatedCell !== null) {
      current.applyServerSideCellEdits([
        { viewIndex: locatedCell.row, column, value: parsedValue },
        ...toFillRowEdits<T>(fill, locatedCell.row),
      ]);
    } else if (current.onRowsChange !== undefined && sourceIndex >= 0) {
      const next =
        fill === null
          ? writeRowsCell(rows, sourceIndex, column, parsedValue)
          : writeRowWithFill(rows, sourceIndex, column, parsedValue, fill);
      keyedWrite = { from: current.rows, rows: next };
      current.onRowsChange(next);
    }
    return { status: 'committed' };
  };

  const endEditLeftOpen = () => {
    const current = args;
    if (current === null || current.editorActionGuardRef.current) {
      return;
    }
    const editingCell = readLiveUiState(current).editingCell;
    if (editingCell === null) {
      return;
    }
    const column = current.visibleColumns[editingCell.col];
    if (column === undefined || resolveColumnEditor(column, peekEditRow(current.rowModel, editingCell.row))?.type !== 'custom') {
      return;
    }
    const keys = identity ?? readKeysAt(current, editingCell);
    const receiver = lateCommitReceiver;
    if (keys !== null && receiver !== null) {
      const target: EditIdentity = { ...keys, cell: editingCell };
      let used = false;
      receiver((committedValue) => {
        if (used || args === null) {
          return { status: 'noop' };
        }
        used = true;
        return commitByKey(args, target, committedValue);
      });
    }
    // 取り消しと同じ終え方(フォーカスは押した処理がルートへ移している。後処理は移動しない)。
    current.editorActionGuardRef.current = true;
    current.dispatch(gridActions.stopEdit());
    scheduleAfterEdit(null);
  };

  const registerLateCommitReceiver = (receiver: LateEditCommitReceiver) => {
    lateCommitReceiver = receiver;
    return () => {
      if (lateCommitReceiver === receiver) {
        lateCommitReceiver = null;
      }
    };
  };

  return {
    update,
    align,
    activateSingleCell,
    startEditWithValue,
    commitEdit,
    cancelEdit,
    registerDraftFlush,
    flushDraft,
    endEditLeftOpen,
    registerLateCommitReceiver,
    guardKey,
    guardTyping: () => guard('text'),
    holdTyping,
    releaseTyping: typingHold.release,
    captureCell,
    dispose: () => {
      args = null;
      lateCommitReceiver = null;
    },
  };
};