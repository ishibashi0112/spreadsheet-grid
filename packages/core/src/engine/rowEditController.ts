// 追加(1.20.0 / 行単位の編集 editMode: 'row' と行の検査 validateRow): 行の編集のコントローラです(機能の部品。/lite の
//   rowEditFeature。無い構成ではエンジンが代役を使い、セル単位の編集のまま)。
//   - 編集中の行は「元の行 + 直した欄」(ops)です。rows は保存するまで変えず、wrapRowModel が編集中の行の getRow に直した欄を
//     重ねた行(下書き)を返します(セルの文字・エディタの初めの値・編集できるか・コピーはどれも下書きを読む)。直した欄を重ねる
//     ので、編集の間に外から行が変わっても(applyRows・setCellValues・ポーリング)、直していない欄は外の値を見せ、保存でも残します。
//   - 開いているエディタは 1 つ(uiState.editingCell)です。エディタの確定は editController が commitField へ回し、下書きへ書いて
//     次の欄へ移る / 保存する / 帯へ移るを決めます(Enter = 保存、Tab = 次の欄、最後の欄の Tab = 帯の「保存」→「取消」→
//     最初の欄)。エディタの閉じた欄(チェックボックスの列・編集できない列を押した後)ではルートのキーをここで受けます。
//   - 保存は Enter・帯の「保存」・ほかの行 / 表の外を押した・↑↓ などで行を出たとき。列の 'reject' の検査と validateRow を通らな
//     ければ保存せず、エラーを出して最初のエラーの欄を開きます(表の外を押したときは編集のまま)。保存は clientSide なら
//     commitRows 1 回(元に戻す 1 回)、serverSide なら書き戻し 1 回(行ごとに updateRows 1 回)。値が変わっていなければ書きません。
//   - まとめて書く操作(貼り付け・Delete・フィルハンドル・置換・Excel のキー・チェックボックス)は wrapRows / wrapRowsChange /
//     wrapServerSideEdits を通します。編集中の行への書き込みは下書きへ回し(保存するまで rows を変えない)、ほかの行は
//     validateRow で新しくエラーの出る行を書きません(案内を出す)。
//   - 元に戻す / やり直すは行の編集を取り消して、履歴は動かしません(beforeRestore が false)。
import { notifySafely } from '../utils/notifySafely';
import { gridActions, type GridUiAction } from '../model/gridActions';
import type {
  CellCoord,
  EditorCommitDirection,
  EditorCommitResult,
  EditorEnterMove,
  GridColumn,
  GridRowKey,
  GridSelectEditorOption,
  GridUiState,
  RowModel,
  SpreadsheetGridProps,
} from '../model/gridTypes.unbound';
import type { ServerSideCellEditInput } from '../logic/serverSideEdits';
import { isUnchangedEditorCommit, parseCommittedValue } from '../logic/editorValues';
import { decideCommitWrite, type ValidationLocaleText } from '../logic/validation';
import { resolveCellValueWrite } from '../logic/cellValueWrites';
import { resolveSelectFillRow, toFillRowColumn } from '../logic/selectFillRow';
import { isSyntheticColumnKey } from '../logic/detailRow';
import { isNewRowAt } from '../logic/newRow';
import { resolveColumnEditor } from '../logic/columnEditor';
import { formatLocaleText } from '../logic/localeTextFilters';
import {
  checkRowWrite,
  filterRowWritesByValidation,
  filterServerSideEditsByValidation,
  isSameRowValidation,
  runRowValidation,
  type RowValidationErrors,
} from '../logic/rowEdit';
import { getCellValue, isViewCellEditable, setCellValue } from '../utils/permissions';
import { findBodyCellElement, findBodyCellElementAt } from '../utils/bodyCellElement';
import { showGridNotice } from '../controllers/gridNotice';
import { GRID_POPUP_SELECTOR } from '../controllers/escapeClaimController';
import { readLiveUiState } from '../controllers/liveUiState';

// 型だけの宣言です(ブラウザに process は無く、利用側のバンドラが process.env.NODE_ENV を文字列へ置き換える)。
declare const process: { env: { NODE_ENV?: string } };

// 帯の要素の印(シェルが描く。React 版・Solid 版で同じ)。
export const ROW_EDIT_STRIP_SELECTOR = '[data-ssg-row-edit-strip]';
export const ROW_EDIT_BUTTON_ATTRIBUTE = 'data-ssg-row-edit-button';

// 追加(2.0.2 / 総点検 P1-03): 文字を打つ欄か(見出しのフィルター欄・上部バーの検索の欄など。グリッドのエディタは除く)。
const NON_TEXT_INPUT_TYPES = /* @__PURE__ */ new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file', 'image']);
const isTextEntryTarget = (target: Element): boolean => {
  const field = target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])');
  if (field === null || field.closest('.ssg-cell-editor') !== null) {
    return false;
  }
  return field.tagName !== 'INPUT' || !NON_TEXT_INPUT_TYPES.has((field as HTMLInputElement).type);
};

export type RowEditButton = 'save' | 'cancel';
export type RowEditStopReason = 'save' | 'cancel';

export type RowEditStartParams<T> = {
  row: T;
  rowKey: GridRowKey;
  // 全ページの通しの番号(ハンドル・通知と同じ)。
  rowIndex: number;
};

export type RowEditStopParams<T> = RowEditStartParams<T> & {
  reason: RowEditStopReason;
  // 値を書いたか(保存で書いた / 取消で捨てた直しがあった)。
  changed: boolean;
};

// 帯に並べるメッセージ(列の欄のエラーは columnKey、行の全体のエラーは null)。
export type RowEditMessage = {
  text: string;
  columnKey: string | null;
  // 欄の名前(列の title。空なら key)。行のエラーは null。
  columnTitle: string | null;
};

// シェルが描くための今の状態(変わるたびに新しいオブジェクト)。
export type RowEditSnapshot<T extends object> = {
  rowKey: GridRowKey;
  // 今の並びの番号(ページの中。見えていなければ -1)。
  viewRow: number;
  // 下書きの行(行が引けなければ undefined)。
  draft: T | undefined;
  // 元の行から変わった欄があるか。
  changed: boolean;
  // エラーのある欄の列のキーとメッセージ(赤い枠と、セルのツールチップ・読み上げの説明。1.20.0 の見直し QB-6)。
  errorKeys: ReadonlyMap<string, string>;
  messages: readonly RowEditMessage[];
};

// エディタの確定の行き先(editController が受ける)。
export type RowEditFieldOutcome =
  // 書かずにエディタを開いたまま(列の 'reject' の検査 / 保存できず、エラーがこの欄)。
  | { type: 'rejected'; message: string }
  // 下書きへ書いてエディタを閉じ、この欄に留まる(方向の無い確定 = ほかを押した blur など)。
  | { type: 'stay' }
  // 追加(1.20.0 の実アプリでの点検 RH5-02): 下書きへ書いてエディタを開いたまま(保存できず、エラーは行の全体 = 帯のメッセージだけ)。
  | { type: 'keep' }
  // 保存した(セル単位の確定と同じ後処理 = editorEnterMove の向きへ)。
  | { type: 'saved' }
  // この欄を開く(次 / 前の欄・保存できずエラーのある別の欄)。select = 開いたエディタの文字を選ぶ(キーで次 / 前の欄へ移ったとき)。
  | { type: 'field'; cell: CellCoord; select?: boolean | undefined }
  // 帯のボタンへ(最後の欄の Tab = 保存、最初の欄の Shift+Tab = 取消)。
  | { type: 'strip'; button: RowEditButton };

export type RowEditTexts = Partial<{
  // まとめて書く操作で書かなかった行の案内({count} = 行の数、{message} = 最初のエラーの文)。
  rowValidationSkipped: string | ((params: { count: number; message: string }) => string);
  // 編集中の行が表に無くなって(絞り込み・ページ送り・外から消した・serverSide の取り直し)、保存できない直しを捨てた案内。
  rowEditDiscarded: string;
}>;

export type RowEditControllerArgs<T extends object> = {
  // editMode === 'row'(行の編集が効く)。false のときも validateRow があれば、まとめて書く操作とセル単位の確定は検査します。
  enabled: boolean;
  uiState: GridUiState;
  getUiState?: (() => GridUiState) | undefined;
  rows: T[];
  // 行の編集の包み(wrapRowModel)の手前の行モデル(入力行の包みの後。ページの中の番号)。
  rowModel: RowModel<T>;
  // セルの座標の列(ペインの順の見える列)。
  visibleColumns: GridColumn<T>[];
  // すべての列(非表示も。まとめて書く操作の書いた列を読むのに使う)。
  columns?: GridColumn<T>[] | undefined;
  readOnly?: boolean | undefined;
  // 追加(1.20.0 の実アプリでの点検 RH4-01): 書き戻しを受け付けない間(serverSide の取り直しで前の行を見せている間)。欄の確定は
  //   下書きへ書き、保存はその間が終わってから(前は欄が書けず、打った値が消えて「保存した」と知らせていた)。
  saveLocked?: boolean | undefined;
  canEditCell?: SpreadsheetGridProps<T>['canEditCell'];
  validateRow?: ((row: T) => unknown) | undefined;
  // 利用者の rowKeyGetter(無い表は行のキー = rows の番号なので、行の挿入・削除でずれないよう行のオブジェクトで見分ける)。
  rowKeyGetter?: ((row: T, index: number) => GridRowKey) | undefined;
  // clientSide の保存の口(履歴に 1 回積んで onRowsChange。validateRow で絞らない口)。
  commitRows?: ((nextRows: T[]) => void) | undefined;
  // serverSide の保存の口(行ごとに updateRows 1 回。受け付けたセルの数)。
  applyServerSideCellEdits?: ((edits: ServerSideCellEditInput<T>[], onSettled?: (saved: boolean) => void) => number) | undefined;
  dispatch: (action: GridUiAction) => void;
  gridRootRef: { readonly current: HTMLElement | null };
  // 欄を開く(アクティブセルにしてエディタを開く。開けない = チェックボックスの列なら false。アクティブセルにはする)。
  startEdit: (cell: CellCoord) => boolean;
  // 開いているエディタの打ちかけを確定します(確定する関数があれば true)。
  flushEditor: () => boolean;
  // 開いているエディタを書かずに閉じます(editController.cancelEdit)。
  cancelEditor: () => void;
  editorEnterMove?: EditorEnterMove | undefined;
  localeTexts?: ValidationLocaleText | undefined;
  texts?: RowEditTexts | undefined;
  onRowEditStart?: ((params: RowEditStartParams<T>) => void) | undefined;
  onRowEditStop?: ((params: RowEditStopParams<T>) => void) | undefined;
};

export type RowEditController<T extends object> = {
  update: (args: RowEditControllerArgs<T>) => void;
  // 追加(2.0.0 / Solid の流儀 段 3b): 表の状態を書いた直後(store の知らせ)に呼びます。エディタを開いた操作の中で行の編集を
  //   始めます(エンジンが store に付ける)。
  noteUiState: (state: GridUiState) => void;
  // 行の編集の下書きを重ねた行モデル(active でなければ base のまま。base が同じなら同じオブジェクト)。
  // 変更(2.0.0 / Solid の流儀 段 3): draftKey を渡すと、その値が変わるたびに別の行モデルを返します(下書きが変わったことを行モデルの
  //   参照で知らせる Solid 版用。React 版は描き直しで getRow を読み直すので渡さない = base が同じなら同じ行モデル)。
  wrapRowModel: (base: RowModel<T>, active: boolean, draftKey?: unknown) => RowModel<T>;
  // 検索と置換が探す行モデル(ページの前の全部の行)に下書きを重ねます。編集中の元の行と同じオブジェクトの行を下書きにし、
  //   下書きが変わるたびに新しいオブジェクトを返します(検索が探し直す)。active でなければ base のまま。
  wrapSearchRowModel: (base: RowModel<T>, active: boolean) => RowModel<T>;
  // 編集中の行を下書きにした rows(まとめて書く操作が読む行。直した欄が無ければ渡した rows のまま)。
  wrapRows: (rows: T[]) => T[];
  // まとめて書く操作の書き込みの口を包みます(編集中の行は下書きへ、ほかの行は validateRow で絞る)。
  // 戻り値は書いたか(編集中の行の下書きへ回しただけ・行の検査ですべて外した = false。フィルハンドルが選び直しのボタンを出さない)。
  wrapRowsChange: (change: (nextRows: T[]) => void) => (nextRows: T[]) => boolean | void;
  // 関数の形の書き込み(setCellValues)の包み。編集中の行へ書いた欄は下書きへ回します。
  wrapRowsUpdate: (update: (prev: T[]) => T[]) => (prev: T[]) => T[];
  wrapServerSideEdits: <A extends unknown[]>(
    apply: (edits: ServerSideCellEditInput<T>[], ...rest: A) => number,
  ) => (edits: ServerSideCellEditInput<T>[], ...rest: A) => number;
  // 1 行の書き込みを validateRow で見ます(拒むなら文。validateRow が無ければ null)。セル単位の確定と setCellValues が使います。
  checkRowWrite: (before: T, after: T) => string | null;
  // editController から: この行のエディタの確定をここへ回すか(行の編集が効いていて、データの行)。
  owns: (viewRow: number) => boolean;
  commitField: (
    cell: CellCoord,
    column: GridColumn<T>,
    committedValue: unknown,
    direction: EditorCommitDirection | undefined,
    option: GridSelectEditorOption | undefined,
    // 追加(2.0.1 / SS-6): 確定で行を保存するとき、行を書く直前に呼ぶ関数(editController が再入抑止を立ててフォーカスを移す)。
    beforeSaveWrite?: (() => void) | undefined,
  ) => RowEditFieldOutcome;
  // editController から: 行のキーで届いた確定(閉じた後の custom エディタの ctx.commit・表から外れた行の打ちかけ)。編集中の行なら
  //   下書きへ書いて結果を、ほかの行なら null。
  commitKeyed: (
    rowKey: GridRowKey,
    column: GridColumn<T>,
    committedValue: unknown,
    option: GridSelectEditorOption | undefined,
    lost: boolean,
  ) => EditorCommitResult | null;
  // editController から: エディタの取消。Escape のキーなら行の編集を取り消して 'row'、それ以外(select の blur など)は
  //   その欄を閉じるだけで 'field'。編集中の行でなければ null。
  cancelField: (viewRow: number) => 'row' | 'field' | null;
  // 帯のボタンへフォーカスを移します(描かれていなければ false)。
  focusStrip: (button: RowEditButton) => boolean;
  // 編集中の行のこの欄を開きます(editController の後処理から)。
  openField: (cell: CellCoord, select?: boolean) => void;
  // シェルの帯から: ボタンを押した / メッセージを押した。
  pressButton: (button: RowEditButton) => void;
  pressMessage: (columnKey: string | null) => void;
  // ハンドルの stopRowEdit。行の編集を終えたら true(保存できなければ false で、最初のエラーの欄を開く)。
  stopRowEdit: (options?: { cancel?: boolean | undefined }) => boolean;
  // 追加(1.20.0 の実アプリでの点検 RH4-02): 表の外を押した後の保存(押した所の click の後に回したもの)を今済ませます(ハンドルの
  //   refreshServerSide / setPage / setPageSize / applyState が先に呼ぶ)。
  flushPendingSave: () => void;
  // 履歴の beforeRestore: 行の編集中なら取り消して false(元に戻す / やり直すは動かさない)。
  beforeRestore: () => boolean;
  isEditing: () => boolean;
  getSnapshot: () => RowEditSnapshot<T> | null;
  subscribe: (listener: () => void) => () => void;
  attach: (root: HTMLElement | null) => void;
  // 保存 / 取消の帯を編集中の行の下(入らなければ上)へ置きます。描いた後と表のスクロールで呼びます。insets は見える所の
  //   上下で行が隠れる高さ(列見出し・上の固定行 / 合計行・下の固定行)。省くと前に渡した値。
  layoutStrip: (insets?: RowEditStripInsets) => void;
  dispose: () => void;
};

export type RowEditStripInsets = { top: number; bottom: number };

// 帯の目印(置いた後に付ける。付いていない間は CSS で隠す)。
export const ROW_EDIT_STRIP_PLACED_ATTRIBUTE = 'data-ssg-placed';
const STRIP_GAP = 4;
const STRIP_SIDE_MARGIN = 6;

// 直した欄(列の欄は column、fillRow の項目は key)。挿入の順に重ねます(後の書き込みが勝つ)。
type RowEditOp<T extends object> =
  | { kind: 'column'; column: GridColumn<T>; value: unknown }
  | { kind: 'field'; key: string; value: unknown };

type RowEditSession<T extends object> = {
  rowKey: GridRowKey;
  viewRow: number;
  // 最後に見た元の行(行が表に無くなったときの onRowEditStop と、rowKeyGetter の無い表で行を見分けるのに使う)。
  lastRow: T;
  // 最後に見た全ページの通しの番号(行が表に無くなったときの onRowEditStop)。
  rowIndex: number;
  // clientSide の rows の番号とそのときの rows の長さ(rowKeyGetter の無い表で行を見分ける)。
  sourceIndex: number;
  rowsLength: number;
  ops: Map<string, RowEditOp<T>>;
  // ops を変えるたびに 1 つ進めます(下書きの控えの鍵)。
  version: number;
  errors: RowValidationErrors | null;
  // 保存しようとして通らなかった後(打つたびに見直す)。
  validated: boolean;
  // 控え(同じ元の行と同じ ops なら同じ下書き)。
  cache: { base: T; version: number; draft: T } | null;
  // 最後に見たアクティブセルの行(行を出たかを見る)。
  lastActiveRow: number | null;
  // 追加(1.20.0 の実アプリでの点検 RH6-02): 最後にいたこの行の欄の列のキー(行の全体のエラーで開く欄。列が動いても付いていく)。
  lastFieldKey: string | null;
  // 追加(1.20.0 の実アプリでの点検 RH4-01): 書き戻しを受け付けない間に保存しようとした(その間が終わったら保存する)。
  saveWanted: boolean;
  // 追加(1.20.0 の実アプリでの点検 RH4-03): まとめて書く操作(setCellValues)の書き戻しの決着を待つ呼び出しのうち、この行の下書きへ
  //   回したもの。行を保存して書き戻しが決着したら(取り消したら false で)知らせます。
  settles: ((saved: boolean) => void)[];
};

const opId = <T extends object,>(op: RowEditOp<T>): string => (op.kind === 'column' ? `c\u0000${op.column.key}` : `f\u0000${op.key}`);

const applyOps = <T extends object,>(row: T, ops: ReadonlyMap<string, RowEditOp<T>>): T => {
  let next = row;
  for (const op of ops.values()) {
    next =
      op.kind === 'column'
        ? setCellValue(next, op.column, op.value)
        : ({ ...(next as object), [op.key]: op.value } as T);
  }
  return next;
};

const opDiffers = <T extends object,>(row: T, op: RowEditOp<T>): boolean =>
  op.kind === 'column'
    ? !Object.is(getCellValue(row, op.column), op.value)
    : !Object.is((row as Record<string, unknown>)[op.key], op.value);

const EMPTY_KEYS: ReadonlyMap<string, string> = /* @__PURE__ */ new Map();

// 文字を選べる入力欄の種類(日付・チェックボックスなどは選ばない)。
const SELECTABLE_INPUT_TYPES: ReadonlySet<string> = /* @__PURE__ */ new Set(['text', 'search', 'number', 'tel', 'url', 'email']);

const isComposingKey = (event: KeyboardEvent): boolean => event.isComposing || event.keyCode === 229;

export const createRowEditController = <T extends object>(): RowEditController<T> => {
  let args: RowEditControllerArgs<T> | null = null;
  let session: RowEditSession<T> | null = null;
  let root: HTMLElement | null = null;
  let doc: Document | null = null;
  // 最後に受けたキー(document の capture)。eventPhase が 0 でなければまだ配られている途中 = エディタの確定はこのキーから。
  let lastKey: KeyboardEvent | null = null;
  // 候補の一覧を開いたエディタで受けたキー(lastKey と同じなら、そのキーの確定 / 取消は一覧の操作)。
  let listKey: KeyboardEvent | null = null;
  // 最後に見た開いているエディタ(帯を置き直す)。
  let lastEditing: CellCoord | null = null;
  // 押した所を止めたとき、続く mousedown(フォーカスの移動)も止めます。右クリックなら続く contextmenu も。
  let blockMouseDown = false;
  let blockContextMenu = false;
  // 表の上下のバーを押して止めたとき、続く click(ページ送りのボタンなど)も止めます。
  let blockClick = false;
  // 表の外を押した後の保存(その押した所の click の処理の後に保存する。外のボタンの stopRowEdit({ cancel: true }) を先に効かせる)。
  let outsideSave: { session: RowEditSession<T>; win: Window; doc: Document; timer: ReturnType<typeof setTimeout> | null } | null = null;
  // 包んだ行モデル(base が同じなら同じオブジェクト)と、編集中の行の下書きを重ねた rows の控え。
  let wrapped: { base: RowModel<T>; draftKey: unknown; model: RowModel<T> } | null = null;
  let wrappedSearch: { base: RowModel<T>; session: RowEditSession<T> | null; version: number; model: RowModel<T> } | null = null;
  let wrappedRows: { rows: T[]; version: number; index: number; out: T[] } | null = null;
  let snapshot: RowEditSnapshot<T> | null = null;
  let snapshotStale = true;
  let stripInsets: RowEditStripInsets = { top: 0, bottom: 0 };
  const listeners = new Set<() => void>();

  const notify = () => {
    snapshotStale = true;
    for (const listener of Array.from(listeners)) {
      listener();
    }
  };

  const columnsOf = (current: RowEditControllerArgs<T>): GridColumn<T>[] => current.columns ?? current.visibleColumns;
  const pageStartOf = (current: RowEditControllerArgs<T>): number => current.rowModel.pageStart ?? 0;

  // 編集中の行の元の行(clientSide は rows から行のキーで、serverSide は行モデル)。
  const findSourceIndex = (current: RowEditControllerArgs<T>, rows: readonly T[], s: RowEditSession<T>): number => {
    const keyOf = current.rowKeyGetter;
    if (keyOf === undefined) {
      // 修正(1.20.0 の見直し QA-1): rowKeyGetter の無い表は行のキーが rows の番号で、上に行を足す・消すと同じ番号に別の行が
      //   来る(下書きを別の行へ保存していた)。行のオブジェクトで見分け、見つからないときに同じ番号の行を同じ行とみなすのは、
      //   rows の長さが変わっていない(外から行の値を変えた)ときだけ。
      if (rows[s.sourceIndex] === s.lastRow) {
        return s.sourceIndex;
      }
      const found = rows.indexOf(s.lastRow);
      if (found >= 0) {
        return found;
      }
      return rows.length === s.rowsLength && s.sourceIndex >= 0 && s.sourceIndex < rows.length ? s.sourceIndex : -1;
    }
    if (s.viewRow >= 0) {
      const index = current.rowModel.getSourceIndex(s.viewRow);
      const row = index === undefined ? undefined : rows[index];
      if (index !== undefined && row !== undefined && Object.is(keyOf(row, index), s.rowKey)) {
        return index;
      }
    }
    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      if (row !== undefined && Object.is(keyOf(row, index), s.rowKey)) {
        return index;
      }
    }
    return -1;
  };

  const realRowOf = (current: RowEditControllerArgs<T>, s: RowEditSession<T>): T | undefined => {
    if (current.applyServerSideCellEdits !== undefined) {
      // 修正(1.20.0 の見直し QA-4): 取り直しの後は同じ番号に別の行が来ることがあるので、行のキーも確かめます。
      if (s.viewRow < 0 || s.viewRow >= current.rowModel.getRowCount()) {
        return undefined;
      }
      const row = current.rowModel.getRow(s.viewRow) as T | undefined;
      return row !== undefined && Object.is(current.rowModel.getRowKey(s.viewRow), s.rowKey) ? row : undefined;
    }
    const index = findSourceIndex(current, current.rows, s);
    return index < 0 ? undefined : current.rows[index];
  };

  const overlay = (s: RowEditSession<T>, base: T): T => {
    if (s.ops.size === 0) {
      return base;
    }
    if (s.cache !== null && s.cache.base === base && s.cache.version === s.version) {
      return s.cache.draft;
    }
    const draft = applyOps(base, s.ops);
    s.cache = { base, version: s.version, draft };
    return draft;
  };

  const hasChange = (s: RowEditSession<T>, base: T): boolean => {
    for (const op of s.ops.values()) {
      if (opDiffers(base, op)) {
        return true;
      }
    }
    return false;
  };

  const setOp = (s: RowEditSession<T>, op: RowEditOp<T>) => {
    const id = opId(op);
    s.ops.delete(id);
    s.ops.set(id, op);
    s.version += 1;
  };

  const deleteOp = (s: RowEditSession<T>, id: string) => {
    if (s.ops.delete(id)) {
      s.version += 1;
    }
  };

  // 欄の値を下書きへ書きます(元の行の値へ戻したら直しを消す)。
  const writeColumn = (s: RowEditSession<T>, base: T, column: GridColumn<T>, value: unknown) => {
    const id = `c\u0000${column.key}`;
    if (Object.is(getCellValue(base, column), value)) {
      deleteOp(s, id);
    } else {
      setOp(s, { kind: 'column', column, value });
    }
  };

  // 列の 'reject' の検査(直した列)と validateRow。通れば null。
  // 追加(1.20.0 の実アプリでの点検 RH2-05 / RH6-03): validateRow が列に無いキーを返したら、開発時に 1 回だけ知らせます
  //   (帯には行の全体のエラーとして出し、どの欄も開かない。キーの書き間違いに気づけなかった)。
  const warnedValidateRowKeys = new Set<string>();
  const warnUnknownValidateRowKeys = (current: RowEditControllerArgs<T>, fields: ReadonlyMap<string, string>) => {
    for (const key of fields.keys()) {
      if (warnedValidateRowKeys.has(key) || columnsOf(current).some((column) => column.key === key)) {
        continue;
      }
      warnedValidateRowKeys.add(key);
      console.warn(
        `[spreadsheet-grid] validateRow が返したキー \`${key}\` の列がありません。帯には行の全体のエラーとして出します` +
          '(欄の印は付きません)。列の key を返してください。\n' +
          `[spreadsheet-grid] validateRow returned the key \`${key}\`, but there is no column with that key. It is shown in the strip ` +
          'as a row-level error (no field is marked). Return a column key.',
      );
    }
  };

  const computeErrors = (current: RowEditControllerArgs<T>, s: RowEditSession<T>, draft: T): RowValidationErrors | null => {
    const fields = new Map<string, string>();
    for (const op of s.ops.values()) {
      if (op.kind !== 'column') {
        continue;
      }
      const decision = decideCommitWrite(op.column, draft, op.value, current.localeTexts);
      if (decision.action === 'reject') {
        fields.set(op.column.key, decision.message);
      }
    }
    const result = runRowValidation(current.validateRow, draft);
    let row: string | null = null;
    if (result !== null) {
      row = result.row;
      if (process.env.NODE_ENV !== 'production') {
        warnUnknownValidateRowKeys(current, result.fields);
      }
      for (const [key, message] of result.fields) {
        if (!fields.has(key)) {
          fields.set(key, message);
        }
      }
    }
    return fields.size === 0 && row === null ? null : { row, fields };
  };

  // 保存できなかった後は、下書きが変わるたびに見直します。
  const revalidate = (current: RowEditControllerArgs<T>, s: RowEditSession<T>, draft: T) => {
    if (!s.validated) {
      return;
    }
    const next = computeErrors(current, s, draft);
    if (!isSameRowValidation(next, s.errors)) {
      s.errors = next;
    }
  };

  // 行の編集の欄(編集できるデータ列)の列の番号。
  const isField = (current: RowEditControllerArgs<T>, s: RowEditSession<T>, draft: T, col: number): boolean => {
    const column = current.visibleColumns[col];
    return (
      column !== undefined &&
      !isSyntheticColumnKey(column.key) &&
      isViewCellEditable({ readOnly: current.readOnly, canEditCell: current.canEditCell }, current.rowModel, s.viewRow, col, draft, column)
    );
  };

  const nextField = (current: RowEditControllerArgs<T>, s: RowEditSession<T>, draft: T, fromCol: number, step: 1 | -1): number => {
    for (let col = fromCol + step; col >= 0 && col < current.visibleColumns.length; col += step) {
      if (isField(current, s, draft, col)) {
        return col;
      }
    }
    return -1;
  };

  const firstErrorCol = (current: RowEditControllerArgs<T>, s: RowEditSession<T>, draft: T): number => {
    const errors = s.errors;
    if (errors === null) {
      return -1;
    }
    for (let col = 0; col < current.visibleColumns.length; col += 1) {
      const column = current.visibleColumns[col];
      if (column !== undefined && errors.fields.has(column.key) && isField(current, s, draft, col)) {
        return col;
      }
    }
    return -1;
  };

  const emit = (fn: () => void) => {
    queueMicrotask(fn);
  };

  const begin = (current: RowEditControllerArgs<T>, viewRow: number): RowEditSession<T> | null => {
    const model = current.rowModel;
    if (viewRow < 0 || viewRow >= model.getRowCount() || isNewRowAt(model, viewRow)) {
      return null;
    }
    const row = model.getRow(viewRow) as T | undefined;
    if (row === undefined) {
      return null;
    }
    const rowKey = model.getRowKey(viewRow);
    const sourceIndex = model.getSourceIndex(viewRow);
    const s: RowEditSession<T> = {
      rowKey,
      viewRow,
      lastRow: row,
      rowIndex: viewRow + pageStartOf(current),
      sourceIndex: sourceIndex === undefined ? -1 : sourceIndex,
      rowsLength: current.rows.length,
      ops: new Map(),
      version: 0,
      errors: null,
      validated: false,
      cache: null,
      lastActiveRow: viewRow,
      lastFieldKey: null,
      saveWanted: false,
      settles: [],
    };
    session = s;
    const rowIndex = s.rowIndex;
    const onStart = current.onRowEditStart;
    if (onStart !== undefined) {
      emit(() => notifySafely(onStart, { row, rowKey, rowIndex }));
    }
    notify();
    return s;
  };

  const end = (current: RowEditControllerArgs<T>, s: RowEditSession<T>, reason: RowEditStopReason, row: T | undefined, changed: boolean) => {
    if (session !== s) {
      return;
    }
    session = null;
    wrappedRows = null;
    blockedFocus = false;
    typedOnBlockedStrip = false;
    clearOutsideSave();
    // 下書きへ回した書き込みの決着を待つ呼び出し(保存して書き戻したときは書き戻しの決着で知らせる。ここに残るのは、書き戻さずに
    //   終えたとき = 取り消し・捨てた(false)と、直しが元に戻っていて書くものが無かったとき(true))。
    if (s.settles.length > 0) {
      const settles = s.settles.splice(0);
      const saved = reason === 'save';
      queueMicrotask(() => settles.forEach((settle) => settle(saved)));
    }
    const onStop = current.onRowEditStop;
    if (onStop !== undefined) {
      // 修正(1.20.0 の見直し QA-3): 行が表に無くなって終わったときも知らせます(最後に見た行と番号)。
      const params: RowEditStopParams<T> = {
        row: row ?? s.lastRow,
        rowKey: s.rowKey,
        rowIndex: s.viewRow >= 0 ? s.viewRow + pageStartOf(current) : s.rowIndex,
        reason,
        changed,
      };
      emit(() => notifySafely(onStop, params));
    }
    notify();
  };

  // 案内を出すセル(アクティブセル。描かれていなければ null = 表の上)。
  const activeCellElement = (current: RowEditControllerArgs<T>, el: HTMLElement): HTMLElement | null => {
    const active = readLiveUiState(current).activeCell;
    const column = active === null ? undefined : current.visibleColumns[active.col];
    if (active === null || column === undefined) {
      return null;
    }
    const rowKey = active.row < current.rowModel.getRowCount() ? current.rowModel.getRowKey(active.row) : undefined;
    return (
      (rowKey !== undefined && rowKey !== null ? findBodyCellElement(el, rowKey, column.key) : null) ??
      findBodyCellElementAt(el, active.row, column.key)
    );
  };

  const cancelSession = (current: RowEditControllerArgs<T>, s: RowEditSession<T>) => {
    const real = realRowOf(current, s) ?? s.lastRow;
    end(current, s, 'cancel', real, hasChange(s, real));
  };

  // 追加(1.20.0 の見直し QA-4 / QA-8): 編集中の行が表に無くなって、保存できない直しを捨てたときの案内。
  const showDiscardedNotice = (current: RowEditControllerArgs<T>) => {
    const el = current.gridRootRef.current;
    if (el === null) {
      return;
    }
    showGridNotice(el, activeCellElement(current, el), current.texts?.rowEditDiscarded ?? DEFAULT_ROW_EDIT_DISCARDED);
  };

  // 行が表に無くなった・書けないので取り消します(直しがあれば案内)。
  const discardSession = (current: RowEditControllerArgs<T>, s: RowEditSession<T>) => {
    const changed = hasChange(s, s.lastRow);
    end(current, s, 'cancel', undefined, changed);
    if (changed) {
      showDiscardedNotice(current);
    }
  };

  // 保存します。'saved' = 保存した(変わっていなければ書かずに終える)/ 'discarded' = 書けないので取り消した(行が無くなった・
  //   書く口が無い)/ 'invalid' = 検査を通らない(エラーを出して編集のまま)。行の編集が無ければ 'saved'。
  const saveOutcome = (): 'saved' | 'discarded' | 'invalid' => {
    const current = args;
    const s = session;
    if (current === null || s === null) {
      return 'saved';
    }
    const real = realRowOf(current, s);
    if (real === undefined) {
      // 行が無くなった(serverSide で見えない・消された)。直しは書けないので取り消します。
      discardSession(current, s);
      return 'discarded';
    }
    const changedOps = Array.from(s.ops.values()).filter((op) => opDiffers(real, op));
    if (changedOps.length === 0) {
      end(current, s, 'save', real, false);
      return 'saved';
    }
    const draft = overlay(s, real);
    const errors = computeErrors(current, s, draft);
    if (errors !== null) {
      const changed = !isSameRowValidation(errors, s.errors) || !s.validated;
      s.errors = errors;
      s.validated = true;
      if (changed) {
        notify();
      }
      return 'invalid';
    }
    if (current.applyServerSideCellEdits !== undefined) {
      if (s.viewRow < 0) {
        return 'invalid';
      }
      if (current.saveLocked === true) {
        // 取り直しの間は書き戻せません。編集のまま、終わったら保存します(update)。
        if (!s.saveWanted) {
          s.saveWanted = true;
          notify();
        }
        return 'invalid';
      }
      const edits: ServerSideCellEditInput<T>[] = changedOps.map((op) => ({
        viewIndex: s.viewRow,
        column: op.kind === 'column' ? op.column : toFillRowColumn<T>(op.key),
        value: op.value,
      }));
      const settles = s.settles;
      const accepted = current.applyServerSideCellEdits(
        edits,
        settles.length === 0 ? undefined : (saved) => settles.splice(0).forEach((settle) => settle(saved)),
      );
      if (accepted === 0) {
        // 受け付けなかった(取り直しの間など)。編集のまま。
        return 'invalid';
      }
      s.settles = [];
    } else if (current.commitRows !== undefined) {
      const index = findSourceIndex(current, current.rows, s);
      if (index < 0) {
        discardSession(current, s);
        return 'discarded';
      }
      const next = current.rows.slice();
      next[index] = draft;
      // 追加(2.0.1 / SS-6): エディタの確定で保存するときは、書く前に editController に知らせます(Solid 版は書いた行をその場で
      //   反映するので、エディタを開いたままの表を合わせ直すと、並べ替えで動いた行へ編集とアクティブセルが付いていっていた)。
      const beforeWrite = beforeSaveWrite;
      beforeSaveWrite = null;
      beforeWrite?.();
      current.commitRows(next);
    } else {
      // 書く口が無い(onRowsChange が無い)。書けないので取り消します。
      end(current, s, 'cancel', real, true);
      return 'discarded';
    }
    end(current, s, 'save', draft, true);
    return 'saved';
  };

  // 保存して行を出てよいか(検査を通らなければ false。取り消して終えたときも true = 行の編集はもう無い)。
  const save = (): boolean => saveOutcome() !== 'invalid';
  // 追加(2.0.1 / SS-6): エディタの確定(commitField)からの保存で、行を書く直前に呼ぶ関数(saveOutcome が 1 回だけ呼ぶ)。
  let beforeSaveWrite: (() => void) | null = null;

  const focusRoot = () => {
    const el = args?.gridRootRef.current ?? null;
    if (el !== null && el.isConnected) {
      el.focus({ preventScroll: true });
    }
  };

  // 変更(1.20.0 の実アプリでの点検 RH6-01): select = 開いたエディタの文字を全部選びます(Tab などのキーで次 / 前の欄へ移ったとき。
  //   打った文字で置き換わる = セルの間を Tab で移って打つのと同じ)。前は末尾にキャレットがあり、打った文字が後ろに足されていた。
  const openField = (cell: CellCoord, select = false) => {
    const current = args;
    const s = session;
    if (current === null || s === null || cell.row !== s.viewRow) {
      return;
    }
    if (!current.startEdit(cell)) {
      focusRoot();
      return;
    }
    if (select) {
      selectOpenedEditorText(s, cell, 2);
    }
  };

  // 開いたエディタ(フォーカスのある入力欄)の文字を選びます。エディタがフォーカスを取るのは描いた後なので次のフレームで見て、
  //   まだなら tries の回数だけ待ちます。
  const selectOpenedEditorText = (s: RowEditSession<T>, cell: CellCoord, tries: number) => {
    requestAnimationFrame(() => {
      const current = args;
      if (current === null || session !== s) {
        return;
      }
      const editing = readLiveUiState(current).editingCell;
      if (editing === null || editing.row !== cell.row || editing.col !== cell.col) {
        return;
      }
      const shell = current.gridRootRef.current;
      const active = shell?.ownerDocument.activeElement ?? null;
      if (
        shell !== null &&
        (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) &&
        active.closest('.ssg-cell-editor') !== null &&
        shell.contains(active)
      ) {
        if (active.value !== '' && (active instanceof HTMLTextAreaElement || SELECTABLE_INPUT_TYPES.has(active.type))) {
          active.select();
        }
        return;
      }
      if (tries > 1) {
        selectOpenedEditorText(s, cell, tries - 1);
      }
    });
  };

  // 帯を一瞬光らせます(保存できないまま行を出ようとしたとき。CSS の [data-ssg-flash])。
  let flashTimer: ReturnType<typeof setTimeout> | null = null;
  const flashStrip = () => {
    const shell = args?.gridRootRef.current ?? null;
    const strip = shell === null ? null : stripOf(shell);
    if (strip === null) {
      return;
    }
    strip.removeAttribute('data-ssg-flash');
    // 続けて光らせるときにアニメーションを始めからにします。
    void strip.offsetWidth;
    strip.setAttribute('data-ssg-flash', '');
    if (flashTimer !== null) {
      clearTimeout(flashTimer);
    }
    flashTimer = setTimeout(() => {
      flashTimer = null;
      strip.removeAttribute('data-ssg-flash');
    }, 1300);
  };

  // 打ちかけを確定してエディタを閉じた直後か(flushLive。閉じたことが描かれるまで)。
  let justFlushed = false;
  // 追加(2.0.2 / 総点検 P1-03 の別視点の見直し): 文字を打つ欄を押して止め、「保存」へフォーカスを移した後か(blockedFocus)と、
  //   その後に帯の上で文字が打たれたか(typedOnBlockedStrip)。欄に打っているつもりで続けた Space(変換)や Enter が「保存」を
  //   押して最初のエラーの欄を開き、続きの文字がセルに入っていたので、文字が打たれた後の Space / Enter では帯のボタンを押しません。
  //   Tab / Esc・ポインタ・行の編集の終わりで外します。
  let blockedFocus = false;
  let typedOnBlockedStrip = false;
  // 最初のエラーの欄(無ければ最初の欄)を開きます。保存できずに行を出ようとしたときに呼ぶので、帯も光らせます。
  //   修正(1.20.0 の実ブラウザの確かめ): 打ちかけを確定して閉じた直後(flushLive)は、閉じたことが描かれてから開きます。同じ
  //   描画の中で閉じて同じ欄を開き直すと、エディタが作り直されずフォーカスがルートに残っていた(名前を空にしてほかの行を押した
  //   後に打った文字が欄へ入らない)。
  const openFirstError = () => {
    if (justFlushed) {
      queueMicrotask(openFirstErrorNow);
      return;
    }
    openFirstErrorNow();
  };
  const openFirstErrorNow = () => {
    const current = args;
    const s = session;
    if (current === null || s === null || s.viewRow < 0) {
      return;
    }
    flashStrip();
    const real = realRowOf(current, s);
    if (real === undefined) {
      return;
    }
    const draft = overlay(s, real);
    let col = firstErrorCol(current, s, draft);
    if (col < 0 && s.saveWanted && s.errors === null) {
      // 取り直しが終わるのを待っている(エラーではない)。
      return;
    }
    if (col < 0) {
      // 変更(1.20.0 の実アプリでの点検 RH6-02): 欄のエラーが無い(行の全体のエラー)ときは、最後にいた欄を開きます(前は最初の欄)。
      const last = s.lastFieldKey === null ? -1 : current.visibleColumns.findIndex((column) => column.key === s.lastFieldKey);
      col = last >= 0 && isField(current, s, draft, last) ? last : nextField(current, s, draft, -1, 1);
    }
    if (col >= 0) {
      openField({ row: s.viewRow, col });
    }
  };

  const focusStrip = (button: RowEditButton): boolean => {
    const el = args?.gridRootRef.current ?? null;
    const target =
      el?.querySelector<HTMLElement>(`${ROW_EDIT_STRIP_SELECTOR} [${ROW_EDIT_BUTTON_ATTRIBUTE}="${button}"]`) ?? null;
    if (target === null) {
      return false;
    }
    target.focus({ preventScroll: true });
    return true;
  };

  // 開いているエディタの打ちかけを確定します(確定する関数の無いエディタはフォーカスをルートへ移して blur で)。確定が通らず
  //   エディタが開いたままなら false。
  const flushLive = (): boolean => {
    const current = args;
    if (current === null) {
      return true;
    }
    const live = readLiveUiState(current);
    if (live.editingCell === null) {
      return true;
    }
    if (!current.flushEditor()) {
      focusRoot();
    }
    const closed = readLiveUiState(current).editingCell === null;
    if (closed && !justFlushed) {
      // 閉じたことの描画(閉じる action で予約されたマイクロタスク)の後で外します。
      justFlushed = true;
      queueMicrotask(() => {
        justFlushed = false;
      });
    }
    return closed;
  };

  // 保存してから向きへ動きます(ルートの Enter と帯の「保存」)。
  const moveAfterSave = (current: RowEditControllerArgs<T>, from: CellCoord, move: EditorEnterMove) => {
    if (move === 'none') {
      return;
    }
    const rowCount = current.rowModel.getRowCount();
    const step = move === 'down' ? 1 : move === 'up' ? -1 : 0;
    let row = from.row;
    if (step !== 0) {
      row += step;
      while (row >= 0 && row < rowCount && current.rowModel.getLabelRow?.(row) !== undefined) {
        row += step;
      }
      if (row < 0 || row >= rowCount) {
        row = from.row;
      }
    }
    const colStep = move === 'right' ? 1 : move === 'left' ? -1 : 0;
    const col = Math.min(Math.max(from.col + colStep, 0), Math.max(current.visibleColumns.length - 1, 0));
    const target = { row, col };
    current.dispatch(gridActions.startSelection(target));
    current.dispatch(gridActions.endSelection());
    current.dispatch(gridActions.activateCell(target));
  };

  // ── 書き込みの包み ──

  const checkRow = (before: T, after: T): string | null => {
    const current = args;
    if (current === null || current.validateRow === undefined) {
      return null;
    }
    // 編集中の行(元の行か下書き)への書き込みは下書きへ回り、検査は保存のときにします。
    const s = session;
    if (s !== null && current.enabled) {
      const real = realRowOf(current, s);
      if (real !== undefined && (before === real || before === overlay(s, real))) {
        return null;
      }
    }
    return checkRowWrite(current.validateRow, before, after, columnsOf(current));
  };

  const showSkippedNotice = (current: RowEditControllerArgs<T>, count: number, message: string) => {
    const el = current.gridRootRef.current;
    if (el === null) {
      return;
    }
    const text = formatRowValidationSkipped(current.texts?.rowValidationSkipped, count, message);
    showGridNotice(el, activeCellElement(current, el), text);
  };

  const wrapRows = (rows: T[]): T[] => {
    const current = args;
    const s = session;
    if (current === null || s === null || !current.enabled || s.ops.size === 0) {
      return rows;
    }
    if (wrappedRows !== null && wrappedRows.rows === rows && wrappedRows.version === s.version) {
      return wrappedRows.out;
    }
    const index = findSourceIndex(current, rows, s);
    const base = index < 0 ? undefined : rows[index];
    if (base === undefined) {
      return rows;
    }
    const out = rows.slice();
    out[index] = overlay(s, base);
    wrappedRows = { rows, version: s.version, index, out };
    return out;
  };

  // 編集中の行への書き込み(before = 下書き、after = 書いた行)を下書きへ回します。書いた欄があれば true。
  // 変更(1.20.0 の実アプリでの点検 RH1-01): 合成列と getValue だけの列(計算列)は列の値では比べません。計算列の値はほかの
  //   列を書くと変わるので、列の値で写すと保存した行に計算した値がその列の key で入っていました(同じ key の本物の項目も
  //   上書き)。計算列は行の key の項目そのものが書き換わったときだけ、その項目を写します。
  const absorb = (current: RowEditControllerArgs<T>, s: RowEditSession<T>, real: T, before: T, after: T): boolean => {
    let wrote = false;
    for (const column of columnsOf(current)) {
      if (isSyntheticColumnKey(column.key)) {
        continue;
      }
      if (column.getValue !== undefined && column.setValue === undefined) {
        const key = column.key;
        const raw = (after as Record<string, unknown>)[key];
        if (!Object.is((before as Record<string, unknown>)[key], raw)) {
          if (Object.is((real as Record<string, unknown>)[key], raw)) {
            deleteOp(s, `f\u0000${key}`);
          } else {
            setOp(s, { kind: 'field', key, value: raw });
          }
          wrote = true;
        }
        continue;
      }
      const value = getCellValue(after, column);
      if (!Object.is(getCellValue(before, column), value)) {
        writeColumn(s, real, column, value);
        wrote = true;
      }
    }
    return wrote;
  };

  const wrapRowsChange = (change: (nextRows: T[]) => void) => (nextRows: T[]): boolean => {
    const current = args;
    if (current === null) {
      change(nextRows);
      return true;
    }
    const real = current.rows;
    let out = nextRows;
    const s = session;
    if (s !== null && current.enabled && nextRows.length >= real.length) {
      const seen = wrapRows(real);
      const index = findSourceIndex(current, real, s);
      const realRow = index < 0 ? undefined : real[index];
      const before = index < 0 ? undefined : seen[index];
      const after = index < 0 ? undefined : nextRows[index];
      if (realRow !== undefined && before !== undefined && after !== undefined && after !== before) {
        if (absorb(current, s, realRow, before, after)) {
          revalidate(current, s, overlay(s, realRow));
          notify();
        }
      }
      if (index >= 0 && realRow !== undefined && nextRows[index] !== realRow) {
        out = nextRows.slice();
        out[index] = realRow;
      }
      // 読んだ行(下書きを重ねた rows)のほかの行は rows と同じ。
    }
    if (current.validateRow !== undefined) {
      const filtered = filterRowWritesByValidation(real, out, current.validateRow, columnsOf(current));
      if (filtered.rejected > 0 && filtered.message !== null) {
        showSkippedNotice(current, filtered.rejected, filtered.message);
      }
      out = filtered.rows;
    }
    if (out.length === real.length && out.every((row, index) => row === real[index])) {
      return false;
    }
    change(out);
    return true;
  };

  // 関数の形の書き込み(setCellValues = 履歴の applyRows)。前の行に下書きを重ねて渡し、編集中の行へ書いた欄は下書きへ回して、
  //   返す行では元の行に戻します(検査は書き込み側の checkRowWrite)。何も変わらなければ前の配列のまま。
  const wrapRowsUpdate =
    (update: (prev: T[]) => T[]) =>
    (prev: T[]): T[] => {
      const current = args;
      const s = session;
      if (current === null || s === null || !current.enabled || current.applyServerSideCellEdits !== undefined) {
        return update(prev);
      }
      const index = findSourceIndex(current, prev, s);
      const realRow = index < 0 ? undefined : prev[index];
      if (realRow === undefined) {
        return update(prev);
      }
      const seen = prev.slice();
      const before = overlay(s, realRow);
      seen[index] = before;
      const next = update(seen);
      if (next === seen) {
        return prev;
      }
      const after = next[index];
      let out = next;
      if (after !== undefined && after !== before && next.length >= prev.length) {
        if (absorb(current, s, realRow, before, after)) {
          revalidate(current, s, overlay(s, realRow));
          notify();
        }
        out = next.slice();
        out[index] = realRow;
      }
      return out.length === prev.length && out.every((row, i) => row === prev[i]) ? prev : out;
    };

  const wrapServerSideEdits =
    <A extends unknown[]>(apply: (edits: ServerSideCellEditInput<T>[], ...rest: A) => number) =>
    (edits: ServerSideCellEditInput<T>[], ...rest: A): number => {
      const current = args;
      if (current === null) {
        return apply(edits, ...rest);
      }
      let others = edits;
      let absorbed = 0;
      const s = session;
      if (s !== null && current.enabled && s.viewRow >= 0) {
        const mine = edits.filter((edit) => edit.viewIndex === s.viewRow);
        const real = realRowOf(current, s);
        if (mine.length > 0 && real !== undefined) {
          for (const edit of mine) {
            writeColumn(s, real, edit.column, edit.value);
          }
          absorbed = mine.length;
          revalidate(current, s, overlay(s, real));
          notify();
          others = edits.filter((edit) => edit.viewIndex !== s.viewRow);
        }
      }
      if (current.validateRow !== undefined && others.length > 0) {
        const filtered = filterServerSideEditsByValidation(
          others,
          (viewIndex) => current.rowModel.getRow(viewIndex) as T | undefined,
          current.validateRow,
          columnsOf(current),
        );
        if (filtered.rejected > 0 && filtered.message !== null) {
          showSkippedNotice(current, filtered.rejected, filtered.message);
        }
        others = filtered.edits;
      }
      // 変更(1.20.0 の実アプリでの点検 RH4-03): 下書きへ回した分の決着は、行を保存して書き戻したとき(取り消したら false)に
      //   知らせます(前はすぐに「保存した」と知らせていた = 行の検査の前で、取り消しても true)。
      const settle = rest[0];
      if (absorbed > 0 && s !== null && typeof settle === 'function') {
        if (others.length === 0) {
          s.settles.push(settle as (saved: boolean) => void);
          return absorbed;
        }
        let remaining = 2;
        let all = true;
        const part = (saved: boolean) => {
          all = all && saved;
          remaining -= 1;
          if (remaining === 0) {
            (settle as (saved: boolean) => void)(all);
          }
        };
        s.settles.push(part);
        const written = apply(others, ...([part, ...rest.slice(1)] as unknown as A));
        if (written === 0) {
          // ほかの行は書かなかった(決着の知らせは来ない)。
          part(true);
        }
        return absorbed + written;
      }
      if (others.length === 0) {
        return absorbed;
      }
      return absorbed + apply(others, ...rest);
    };

  // ── エディタの確定 ──

  const owns = (viewRow: number): boolean => {
    const current = args;
    if (current === null || !current.enabled) {
      return false;
    }
    if (session !== null) {
      return viewRow === session.viewRow;
    }
    return !isNewRowAt(current.rowModel, viewRow) && current.rowModel.getRow(viewRow) !== undefined;
  };

  // いま配られている途中のキー(エディタの確定がこのキーからか)。
  const keyInFlight = (): KeyboardEvent | null => (lastKey !== null && lastKey.eventPhase !== 0 ? lastKey : null);
  // 配っている途中のキーが、候補の一覧を開いたエディタで押されたか(Enter = 候補を選ぶ・Esc = 一覧を閉じる。行は保存 / 取消しない)。
  const listKeyInFlight = (): boolean => listKey !== null && listKey === keyInFlight();

  const commitField: RowEditController<T>['commitField'] = (cell, column, committedValue, direction, option, beforeWrite) => {
    const current = args;
    if (current === null) {
      return { type: 'stay' };
    }
    const s = session !== null && session.viewRow === cell.row ? session : begin(current, cell.row);
    if (s === null) {
      return { type: 'stay' };
    }
    const real = realRowOf(current, s);
    if (real === undefined) {
      return { type: 'stay' };
    }
    const draft = overlay(s, real);
    if (isField(current, s, draft, cell.col) && !isUnchangedEditorCommit(column, getCellValue(draft, column), committedValue, draft)) {
      if (isUnchangedEditorCommit(column, getCellValue(real, column), committedValue, real)) {
        // 元の値へ打ち直した(元の値のオブジェクトのまま)。
        deleteOp(s, `c\u0000${column.key}`);
      } else {
        const parsed = parseCommittedValue(column, committedValue, draft, current.localeTexts?.multiSelectSeparator);
        const decision = decideCommitWrite(column, draft, parsed, current.localeTexts);
        if (decision.action === 'reject') {
          return { type: 'rejected', message: decision.message };
        }
        writeColumn(s, real, column, parsed);
        if (option !== undefined) {
          const fill = resolveSelectFillRow(column, draft, s.rowKey, option, columnsOf(current), current.localeTexts);
          if (fill !== null) {
            for (const key of Object.keys(fill)) {
              setOp(s, { kind: 'field', key, value: fill[key] });
            }
          }
        }
      }
      revalidate(current, s, overlay(s, real));
      notify();
    }
    const key = keyInFlight();
    // 変更(1.20.0 の実アプリでの点検 RH3-12): 候補の一覧を開いたエディタの Enter は候補を選ぶだけ(行を保存しない。続けて Enter で保存)。
    const intent: 'save' | 'next' | 'prev' | 'stay' =
      key?.key === 'Enter'
        ? listKeyInFlight()
          ? 'stay'
          : 'save'
        : key?.key === 'Tab'
          ? key.shiftKey
            ? 'prev'
            : 'next'
          : direction === 'down' || direction === 'up'
            ? 'save'
            : direction === 'right'
              ? 'next'
              : direction === 'left'
                ? 'prev'
                : 'stay';
    if (intent === 'stay') {
      return { type: 'stay' };
    }
    if (intent === 'next' || intent === 'prev') {
      const col = nextField(current, s, overlay(s, real), cell.col, intent === 'next' ? 1 : -1);
      return col >= 0
        ? { type: 'field', cell: { row: cell.row, col }, select: true }
        : { type: 'strip', button: intent === 'next' ? 'save' : 'cancel' };
    }
    beforeSaveWrite = beforeWrite ?? null;
    let saved: boolean;
    try {
      saved = save();
    } finally {
      beforeSaveWrite = null;
    }
    if (saved) {
      return { type: 'saved' };
    }
    const errorCol = firstErrorCol(current, s, overlay(s, real));
    if (errorCol === cell.col) {
      const message = s.errors?.fields.get(column.key);
      return message === undefined ? { type: 'stay' } : { type: 'rejected', message };
    }
    if (errorCol < 0) {
      // 変更(1.20.0 の実アプリでの点検 RH5-02): 欄のエラーが無い(行の全体のエラー・欄でない列のキーのエラー)ときは、この欄の
      //   エラーとして見せず(赤い枠と吹き出しを出さない)、エディタを開いたまま帯にメッセージを出します。
      if (s.errors === null) {
        return { type: 'stay' };
      }
      flashStrip();
      return { type: 'keep' };
    }
    return { type: 'field', cell: { row: cell.row, col: errorCol } };
  };

  const commitKeyed: RowEditController<T>['commitKeyed'] = (rowKey, column, committedValue, option, lost) => {
    const current = args;
    const s = session;
    if (current === null || s === null || !current.enabled || !Object.is(s.rowKey, rowKey)) {
      return null;
    }
    const real = realRowOf(current, s);
    if (real === undefined) {
      return { status: 'noop' };
    }
    const draft = overlay(s, real);
    // 修正(1.20.0 の見直し QA-10): 列は key で探します(描くたびに列の定義を作り直す表では、渡された列と今の列が別のオブジェクト)。
    const col = current.visibleColumns.findIndex((candidate) => candidate.key === column.key);
    if (s.viewRow >= 0 && (col < 0 || !isField(current, s, draft, col))) {
      return { status: 'noop' };
    }
    if (isUnchangedEditorCommit(column, getCellValue(draft, column), committedValue, draft)) {
      return { status: 'committed' };
    }
    const parsed = parseCommittedValue(column, committedValue, draft, current.localeTexts?.multiSelectSeparator);
    const decision = decideCommitWrite(column, draft, parsed, current.localeTexts);
    if (decision.action === 'reject') {
      return lost ? { status: 'noop' } : { status: 'rejected', message: decision.message };
    }
    writeColumn(s, real, column, parsed);
    if (option !== undefined) {
      const fill = resolveSelectFillRow(column, draft, s.rowKey, option, columnsOf(current), current.localeTexts);
      if (fill !== null) {
        for (const key of Object.keys(fill)) {
          setOp(s, { kind: 'field', key, value: fill[key] });
        }
      }
    }
    revalidate(current, s, overlay(s, real));
    notify();
    return { status: 'committed' };
  };

  const cancelField = (viewRow: number): 'row' | 'field' | null => {
    const current = args;
    const s = session;
    if (current === null || s === null || viewRow !== s.viewRow) {
      return null;
    }
    // 変更(1.20.0 の実アプリでの点検 RH4-06 / RH3-04): 候補の一覧を開いたエディタの Esc は一覧(その欄のエディタ)を閉じるだけで、
    //   行の編集は取り消しません(続けて Esc で取り消す)。
    if (keyInFlight()?.key === 'Escape' && !listKeyInFlight()) {
      cancelSession(current, s);
      return 'row';
    }
    return 'field';
  };

  // ── 帯 ──

  const pressButton = (button: RowEditButton) => {
    const current = args;
    const s = session;
    if (current === null || s === null) {
      return;
    }
    // 追加(2.0.2 / 総点検 P1-03 の別視点の見直し): 止めた後に帯の上で文字が打たれた後のキーの押下は、ボタンを押しません(上)。
    if (typedOnBlockedStrip) {
      return;
    }
    if (button === 'cancel') {
      if (readLiveUiState(current).editingCell !== null) {
        current.cancelEditor();
      }
      cancelSession(current, s);
      focusRoot();
      return;
    }
    if (!flushLive()) {
      return;
    }
    if (save()) {
      focusRoot();
    } else {
      openFirstError();
    }
  };

  const pressMessage = (columnKey: string | null) => {
    const current = args;
    const s = session;
    if (current === null || s === null) {
      return;
    }
    if (columnKey === null) {
      openFirstError();
      return;
    }
    const col = current.visibleColumns.findIndex((column) => column.key === columnKey);
    const real = realRowOf(current, s);
    if (col >= 0 && real !== undefined && isField(current, s, overlay(s, real), col)) {
      if (!flushLive()) {
        return;
      }
      openField({ row: s.viewRow, col });
    }
  };

  const stopRowEdit = (options?: { cancel?: boolean | undefined }): boolean => {
    const current = args;
    const s = session;
    if (current === null || s === null) {
      return false;
    }
    if (options?.cancel === true) {
      if (readLiveUiState(current).editingCell !== null) {
        current.cancelEditor();
      }
      cancelSession(current, s);
      return true;
    }
    if (!flushLive()) {
      return false;
    }
    // 変更(1.20.0 の見直し QA-3): 保存したときだけ true(行が表に無くなって取り消したときは false)。
    const outcome = saveOutcome();
    if (outcome === 'invalid') {
      openFirstError();
    }
    return outcome === 'saved';
  };

  const beforeRestore = (): boolean => {
    const current = args;
    const s = session;
    if (current === null || s === null) {
      return true;
    }
    if (readLiveUiState(current).editingCell !== null) {
      current.cancelEditor();
    }
    cancelSession(current, s);
    return false;
  };

  // ── キーとポインタ(document の capture) ──

  const handleStripKey = (event: KeyboardEvent, target: Element) => {
    const current = args;
    const s = session;
    if (current === null || s === null) {
      return;
    }
    const button = target.closest(`[${ROW_EDIT_BUTTON_ATTRIBUTE}]`)?.getAttribute(ROW_EDIT_BUTTON_ATTRIBUTE) ?? null;
    event.stopPropagation();
    // 追加(2.0.2 / 総点検 P1-03 の別視点の見直し): 止めて「保存」へフォーカスを移した後に打った文字(欄に打っているつもりの文字)を
    //   見たら、その後の Space / Enter ではボタンを押しません(既定の動きも止める)。
    if (blockedFocus) {
      if (event.key === 'Tab' || event.key === 'Escape') {
        blockedFocus = false;
        typedOnBlockedStrip = false;
      } else if (event.key === ' ' || event.key === 'Enter') {
        if (typedOnBlockedStrip) {
          event.preventDefault();
          return;
        }
      } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        typedOnBlockedStrip = true;
      }
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelSession(current, s);
      focusRoot();
      return;
    }
    // 追加(1.20.0 の実アプリでの点検 RH2-04 / RH3-06 / RH5-05): 帯の上の Ctrl+Z / Ctrl+Y(Mac は ⌘)は、表の元に戻すと同じく
    //   行の編集を取り消します(元に戻すはしない。前は何も起きなかった)。
    const lower = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && !event.altKey && (lower === 'z' || lower === 'y')) {
      event.preventDefault();
      cancelSession(current, s);
      focusRoot();
      return;
    }
    if (event.key !== 'Tab') {
      return;
    }
    event.preventDefault();
    const real = realRowOf(current, s);
    const draft = real === undefined ? undefined : overlay(s, real);
    if (event.shiftKey) {
      if (button === 'cancel') {
        focusStrip('save');
      } else if (draft !== undefined) {
        const col = nextField(current, s, draft, current.visibleColumns.length, -1);
        if (col >= 0) {
          openField({ row: s.viewRow, col }, true);
        }
      }
      return;
    }
    if (button === 'save') {
      focusStrip('cancel');
    } else if (draft !== undefined) {
      const col = nextField(current, s, draft, -1, 1);
      if (col >= 0) {
        openField({ row: s.viewRow, col }, true);
      }
    }
  };

  const isLeaveKey = (event: KeyboardEvent): boolean => {
    if (event.altKey) {
      return false;
    }
    const mod = event.ctrlKey || event.metaKey;
    switch (event.key) {
      case 'ArrowUp':
      case 'ArrowDown':
        return !event.shiftKey;
      case 'PageUp':
      case 'PageDown':
        return !event.shiftKey;
      case 'Home':
      case 'End':
        return mod && !event.shiftKey;
      default:
        return false;
    }
  };

  const handleRootKey = (event: KeyboardEvent) => {
    const current = args;
    const s = session;
    if (current === null || s === null) {
      return;
    }
    const live = readLiveUiState(current);
    const active = live.activeCell;
    if (event.key === 'Escape' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      event.stopPropagation();
      cancelSession(current, s);
      return;
    }
    if (active === null || active.row !== s.viewRow) {
      return;
    }
    const real = realRowOf(current, s);
    if (real === undefined) {
      return;
    }
    if (event.key === 'Tab' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      event.stopPropagation();
      const col = nextField(current, s, overlay(s, real), active.col, event.shiftKey ? -1 : 1);
      if (col >= 0) {
        openField({ row: s.viewRow, col }, true);
      } else {
        focusStrip(event.shiftKey ? 'cancel' : 'save');
      }
      return;
    }
    if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      event.stopPropagation();
      if (save()) {
        moveAfterSave(current, active, event.shiftKey ? 'up' : (current.editorEnterMove ?? 'down'));
      } else {
        openFirstError();
      }
      return;
    }
    if (isLeaveKey(event) && !save()) {
      event.preventDefault();
      event.stopPropagation();
      openFirstError();
    }
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    lastKey = event;
    listKey = null;
    const current = args;
    const el = root;
    if (current === null || el === null || session === null || !current.enabled || isComposingKey(event)) {
      return;
    }
    const target = event.composedPath()[0];
    if (!(target instanceof Element) || !el.contains(target)) {
      return;
    }
    if (target.closest(ROW_EDIT_STRIP_SELECTOR) !== null) {
      handleStripKey(event, target);
      return;
    }
    // エディタの中のキーはエディタが受けます(確定は commitField へ回る)。
    if (target.closest('.ssg-cell-editor') !== null || readLiveUiState(current).editingCell !== null) {
      // 追加(1.20.0 の実アプリでの点検 RH4-06 / RH3-04 / RH3-12): 候補の一覧を開いたエディタ(aria-expanded)のキーか。
      listKey = target.closest('[aria-expanded="true"]') !== null && target.closest('.ssg-cell-editor') !== null ? event : null;
      scheduleLayout();
      return;
    }
    // 修正(1.20.0 の見直し QA-2 / QB-2): ルートと入力受け(imeDirectInput)のキーだけ。表の中のほかの入力欄(検索バー・見出しの
    //   フィルター欄・renderCell の中の部品・展開行のカード)のキーは見ません(検索の欄の Esc で下書きが消えていた)。
    if (target !== el && !target.hasAttribute('data-ssg-ime-input')) {
      return;
    }
    handleRootKey(event);
  };

  // 押したのが編集中の行のどこか(-1 = 行の外、それ以外は列の番号。行見出しは -2)。
  const hitInRow = (current: RowEditControllerArgs<T>, s: RowEditSession<T>, target: Element): number => {
    const rowEl = target.closest('.ssg-body-row[data-row-index]');
    if (rowEl === null || rowEl.closest('[data-ssg-detail]') !== null) {
      return -1;
    }
    if (rowEl.getAttribute('data-row-index') !== String(s.viewRow)) {
      return -1;
    }
    const cellEl = target.closest('.ssg-body-cell[data-ssg-col-key]');
    if (cellEl === null) {
      return -2;
    }
    const key = cellEl.getAttribute('data-ssg-col-key');
    return current.visibleColumns.findIndex((column) => column.key === key);
  };

  // 押した操作を止めた後に、直す所を見せます(ふつうは最初のエラーの欄を開く。エディタが開いたままなら何もしない)。
  //   修正(2.0.2 / 総点検 P1-03): 文字を打つ欄(見出しのフィルター欄・上部バーの検索の欄など)を押して止めたときは、欄を開かずに
  //   帯を光らせて「保存」へフォーカスを移します。欄を開くと、絞り込むつもりで続けて打った文字がセルに入り、Enter でそのまま
  //   保存されていた。帯が無ければ今までどおり欄を開きます。
  const showBlocked = (target: Element) => {
    if (session === null || args === null || readLiveUiState(args).editingCell !== null) {
      return;
    }
    if (!isTextEntryTarget(target)) {
      openFirstError();
      return;
    }
    const run = () => {
      if (session === null) {
        return;
      }
      flashStrip();
      if (focusStrip('save')) {
        blockedFocus = true;
        typedOnBlockedStrip = false;
      } else {
        openFirstErrorNow();
      }
    };
    if (justFlushed) {
      queueMicrotask(run);
    } else {
      run();
    }
  };

  // 行の外へ出る前の保存。通らなければ押した操作を止めて、最初のエラーの欄を開きます。
  const leaveOrBlock = (event: PointerEvent, target: Element) => {
    if (flushLive() && save()) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    blockMouseDown = true;
    // 修正(1.20.0 の見直し QA-12): 右クリックで止めたときは、続く右クリックメニューも出しません(ほかの行の「行を削除」などが
    //   動いていた)。
    blockContextMenu = event.button === 2;
    showBlocked(target);
  };

  function clearOutsideSave() {
    const pending = outsideSave;
    if (pending === null) {
      return;
    }
    outsideSave = null;
    if (pending.timer !== null) {
      clearTimeout(pending.timer);
    }
    pending.win.removeEventListener('click', runOutsideSave);
    pending.doc.removeEventListener('pointerup', handleOutsidePointerUp, true);
    pending.doc.removeEventListener('pointercancel', handleOutsidePointerUp, true);
  }

  function runOutsideSave() {
    const pending = outsideSave;
    clearOutsideSave();
    if (pending !== null && session === pending.session) {
      // 通らなければ編集のまま(外の操作は止めない)。
      save();
    }
  }

  // click が来なかったとき(ドラッグで離した・外の部品が click を止めた)の代わり。タッチの click は少し遅れて来ます。
  function handleOutsidePointerUp(event: PointerEvent) {
    const pending = outsideSave;
    if (pending === null || pending.timer !== null) {
      return;
    }
    pending.timer = setTimeout(runOutsideSave, event.pointerType === 'mouse' || event.pointerType === '' ? 0 : 400);
  }

  // 修正(1.20.0 の見直し QB-1): 表の外を押したときの保存は、その押した所の click の処理の後(window の click = 押した所の
  //   ハンドラの後)にします。pointerdown の時点で保存していたので、表の外の「取消」のボタンの stopRowEdit({ cancel: true })
  //   は、もう保存した後で取り消せなかった。打ちかけは押した時点で下書きへ確定します。
  const scheduleOutsideSave = (s: RowEditSession<T>, target: Element) => {
    clearOutsideSave();
    const ownerDoc = target.ownerDocument;
    const win = ownerDoc.defaultView;
    if (win === null) {
      save();
      return;
    }
    outsideSave = { session: s, win, doc: ownerDoc, timer: null };
    win.addEventListener('click', runOutsideSave);
    ownerDoc.addEventListener('pointerup', handleOutsidePointerUp, true);
    ownerDoc.addEventListener('pointercancel', handleOutsidePointerUp, true);
  };

  const handlePointerDown = (event: PointerEvent) => {
    blockMouseDown = false;
    blockContextMenu = false;
    blockClick = false;
    blockedFocus = false;
    typedOnBlockedStrip = false;
    // 前に表の外を押した後の保存がまだなら、先に済ませます。
    if (outsideSave !== null) {
      runOutsideSave();
    }
    const current = args;
    const el = root;
    const s = session;
    if (current === null || el === null || s === null || !current.enabled) {
      return;
    }
    const path = event.composedPath();
    const target = path[0];
    if (!(target instanceof Element)) {
      return;
    }
    if (!path.includes(el)) {
      // 表の外。グリッドのポップアップ(選択の一覧・カレンダー・メニュー)は表の一部。
      if (path.some((node) => node instanceof Element && typeof node.closest === 'function' && node.closest(GRID_POPUP_SELECTOR) !== null)) {
        return;
      }
      // 追加(1.20.0 の実アプリでの点検 RH4-02): 表の上下のバー(ページ送り・下部バー・上部バーの検索・フィルターのチップ)は
      //   グリッドの一部です。押した操作(ページを替える・絞り込む)で行が表から外れる前に、押した時点で保存します(serverSide では
      //   外れた行の直しを捨てていた)。通らなければ押した操作を止めてエラーの欄へ(ほかの行を押したときと同じ)。
      const gridRoot = el.parentElement?.closest('.ssg-root') ?? null;
      if (gridRoot !== null && path.includes(gridRoot)) {
        if (event.button !== 0) {
          return;
        }
        if (!(flushLive() && save())) {
          event.preventDefault();
          event.stopPropagation();
          blockMouseDown = true;
          blockClick = true;
          showBlocked(target);
        }
        return;
      }
      // 外を押したら保存(通らなければ編集のまま = 外の操作は止めない)。保存はその押した所の click の処理の後。
      if (flushLive()) {
        scheduleOutsideSave(s, target);
      }
      return;
    }
    if (target.closest(ROW_EDIT_STRIP_SELECTOR) !== null || target.closest('.ssg-cell-editor') !== null) {
      // 追加(1.20.0 の実アプリでの点検 RH1-04): 帯の「取消」を押したときは、開いている欄からフォーカスを動かしません(動かすと
      //   打ちかけの文字が確定され、取り消した行の changed が true になっていた)。取消は click で欄ごと閉じます。
      if (
        event.button === 0 &&
        target.closest(`[${ROW_EDIT_BUTTON_ATTRIBUTE}="cancel"]`) !== null &&
        readLiveUiState(current).editingCell !== null
      ) {
        blockMouseDown = true;
      }
      return;
    }
    // スクロールバー(縦横にスクロールする要素そのもの)を押したときは何もしません。
    if (target.classList.contains('ssg-scroll-container')) {
      return;
    }
    const hit = hitInRow(current, s, target);
    if (hit === -2) {
      return;
    }
    if (hit >= 0) {
      // 修正(1.20.0 の見直し QA-12): 欄を開くのは左のボタン(とタッチ)だけ。右クリック・中のボタンはふつうの動き(右クリックメニュー)。
      if (event.button !== 0) {
        return;
      }
      const real = realRowOf(current, s);
      const draft = real === undefined ? undefined : overlay(s, real);
      const column = current.visibleColumns[hit];
      if (draft === undefined || column === undefined || !isField(current, s, draft, hit)) {
        return;
      }
      if (resolveColumnEditor(column, draft)?.type === 'checkbox') {
        return;
      }
      // 欄を押したらその欄を開きます(範囲の選択は始めない)。
      event.preventDefault();
      event.stopPropagation();
      blockMouseDown = true;
      if (!flushLive()) {
        return;
      }
      openField({ row: s.viewRow, col: hit });
      return;
    }
    leaveOrBlock(event, target);
  };

  const handleMouseDown = (event: MouseEvent) => {
    if (blockMouseDown) {
      blockMouseDown = false;
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const handleClick = (event: MouseEvent) => {
    if (blockClick) {
      blockClick = false;
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const handleContextMenu = (event: MouseEvent) => {
    if (blockContextMenu) {
      blockContextMenu = false;
      event.preventDefault();
      event.stopPropagation();
    }
  };

  // 保存できなかった後は、打っている途中の値でも見直します(エラーが消えたらすぐ消す)。
  const handleInput = (event: Event) => {
    const current = args;
    const el = root;
    const s = session;
    if (s !== null) {
      scheduleLayout();
    }
    if (current === null || el === null || s === null || !s.validated) {
      return;
    }
    const target = event.composedPath()[0];
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) || !el.contains(target)) {
      return;
    }
    if (target.closest('.ssg-cell-editor') === null) {
      return;
    }
    const editing = readLiveUiState(current).editingCell;
    const column = editing === null ? undefined : current.visibleColumns[editing.col];
    const real = realRowOf(current, s);
    if (editing === null || editing.row !== s.viewRow || column === undefined || real === undefined) {
      return;
    }
    const draft = overlay(s, real);
    // 修正(1.20.0 の見直し QA-13): 選択のエディタの入力欄は候補を探す文字で、値ではありません(打った文字を値にする
    //   allowFreeText の 1 つの選択だけは値として見直す)。
    const editor = resolveColumnEditor(column, draft);
    if (editor?.type === 'select' && (editor.multiple === true || editor.allowFreeText !== true)) {
      return;
    }
    const parsed = parseCommittedValue(column, target.value, draft, current.localeTexts?.multiSelectSeparator);
    const probe: RowEditSession<T> = { ...s, ops: new Map(s.ops), cache: null };
    probe.ops.delete(`c\u0000${column.key}`);
    if (!Object.is(getCellValue(real, column), parsed)) {
      probe.ops.set(`c\u0000${column.key}`, { kind: 'column', column, value: parsed });
    }
    const next = computeErrors(current, probe, applyOps(real, probe.ops));
    if (!isSameRowValidation(next, s.errors)) {
      s.errors = next;
      notify();
    }
  };

  // Excel の 1 行(タブ区切り)をエディタへ貼ったら、右の欄へ分けて下書きへ入れます(まだ保存しない)。
  const handlePaste = (event: ClipboardEvent) => {
    const current = args;
    const el = root;
    const s = session;
    if (current === null || el === null || s === null || !current.enabled) {
      return;
    }
    const target = event.composedPath()[0];
    if (!(target instanceof Element) || !el.contains(target) || target.closest('.ssg-cell-editor') === null) {
      return;
    }
    const editing = readLiveUiState(current).editingCell;
    if (editing === null || editing.row !== s.viewRow) {
      return;
    }
    const text = event.clipboardData?.getData('text/plain') ?? '';
    const line = text.replace(/\r?\n$/, '');
    if (!line.includes('\t') || /[\r\n]/.test(line)) {
      return;
    }
    const real = realRowOf(current, s);
    if (real === undefined) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const values = line.split('\t');
    let draft = overlay(s, real);
    let wrote = false;
    values.forEach((value, offset) => {
      const col = editing.col + offset;
      const column = current.visibleColumns[col];
      if (column === undefined || isSyntheticColumnKey(column.key)) {
        return;
      }
      const decision = resolveCellValueWrite({
        column,
        row: draft,
        value,
        editable: isField(current, s, draft, col),
        validationTexts: current.localeTexts,
      });
      if (decision.action === 'skip') {
        return;
      }
      writeColumn(s, real, column, decision.value);
      draft = overlay(s, real);
      wrote = true;
    });
    if (!wrote) {
      return;
    }
    revalidate(current, s, draft);
    notify();
    // 開いているエディタを、書いた値で開き直します(エディタの打ちかけは貼った値で置き換わる)。
    const cell = { row: editing.row, col: editing.col };
    current.cancelEditor();
    requestAnimationFrame(() => {
      if (session === s && args !== null && readLiveUiState(args).editingCell === null) {
        openField(cell);
      }
    });
  };

  const attach = (next: HTMLElement | null) => {
    if (next === root) {
      return;
    }
    clearOutsideSave();
    if (doc !== null) {
      doc.removeEventListener('keydown', handleKeyDown, true);
      doc.removeEventListener('pointerdown', handlePointerDown, true);
      doc.removeEventListener('mousedown', handleMouseDown, true);
      doc.removeEventListener('click', handleClick, true);
      doc.removeEventListener('contextmenu', handleContextMenu, true);
      doc.removeEventListener('input', handleInput);
      doc.removeEventListener('paste', handlePaste, true);
    }
    root?.removeEventListener('scroll', handleScroll, true);
    root = next;
    root?.addEventListener('scroll', handleScroll, true);
    doc = next?.ownerDocument ?? null;
    if (doc !== null) {
      doc.addEventListener('keydown', handleKeyDown, true);
      doc.addEventListener('pointerdown', handlePointerDown, true);
      doc.addEventListener('mousedown', handleMouseDown, true);
      doc.addEventListener('click', handleClick, true);
      doc.addEventListener('contextmenu', handleContextMenu, true);
      // 修正(1.20.0 の実ブラウザの確かめ): 入力は泡立ちの段で見ます(捕まえる段で知らせると、React がエディタの onChange を
      //   受ける前に描き直して打った文字を戻していた = 保存できなかった後のエラーが消える 1 文字目が欄に残らない)。
      doc.addEventListener('input', handleInput);
      doc.addEventListener('paste', handlePaste, true);
    }
  };

  // ── 描いた後 ──

  const update = (next: RowEditControllerArgs<T>) => {
    args = next;
    const s = session;
    if (!next.enabled) {
      if (s !== null) {
        // 行の編集が効かなくなった(editMode を変えた)。通れば保存、通らなければ取り消し。
        if (!save() && session === s) {
          cancelSession(next, s);
        }
      }
      return;
    }
    const model = next.rowModel;
    // 並びに付いていった描画では、開いているエディタの位置はまだ前の並び(editController が付け替える)。ほかの行の編集とは見ない。
    let retargeted = false;
    if (s !== null && next.applyServerSideCellEdits === undefined && next.rowKeyGetter === undefined) {
      // 修正(1.20.0 の見直し QA-1): rowKeyGetter の無い表(行のキー = rows の番号)は、行のオブジェクトで見分けた今の番号を
      //   行のキーにします(上に行を足した・消したら番号が変わる)。
      const index = findSourceIndex(next, next.rows, s);
      if (index >= 0) {
        const row = next.rows[index] as T;
        // 行のオブジェクトが替わった(外で写した)ときも描き直します(下書きを重ねる行を行のオブジェクトで見るため)。
        const changed = row !== s.lastRow || !Object.is(s.rowKey, index);
        s.lastRow = row;
        s.sourceIndex = index;
        s.rowsLength = next.rows.length;
        s.rowKey = index;
        if (changed) {
          notify();
        }
      } else {
        // 行が rows から無くなった。次の番号の行を同じ行と見ないよう、表から外れたものとして扱います。
        s.sourceIndex = -1;
        s.rowKey = -1;
      }
    }
    if (s !== null) {
      // 並びが変わったら行のキーで付いていきます。
      const at = s.viewRow;
      const stillHere =
        at >= 0 && at < model.getRowCount() && model.getRow(at) !== undefined && Object.is(model.getRowKey(at), s.rowKey);
      if (!stillHere) {
        let found = -1;
        const count = model.getRowCount();
        for (let row = 0; row < count; row += 1) {
          if (model.getRow(row) !== undefined && Object.is(model.getRowKey(row), s.rowKey)) {
            found = row;
            break;
          }
        }
        if (found >= 0) {
          s.viewRow = found;
          s.lastActiveRow = found;
          retargeted = true;
          notify();
        } else if (next.applyServerSideCellEdits !== undefined) {
          // serverSide で見えなくなった(取り直し)。書けないので取り消します(直しがあれば案内)。
          s.viewRow = -1;
          discardSession(next, s);
        } else {
          // 表から外れた(絞り込み・ページ送り・外から消した)。rows にあれば通るときだけ保存、ほかは取り消し(直しがあれば案内)。
          s.viewRow = -1;
          if (!save() && session === s) {
            discardSession(next, s);
          }
        }
      }
      if (session === s && s.viewRow >= 0 && s.saveWanted && next.saveLocked !== true) {
        // 取り直しが終わった。待っていた保存をします(エディタを開き直していれば、その確定に任せる)。
        s.saveWanted = false;
        if (readLiveUiState(next).editingCell === null && !save()) {
          flashStrip();
        }
      }
      if (session === s && s.viewRow >= 0) {
        // 最後に見た行と番号(行が表に無くなったときの onRowEditStop・案内)。
        const real = realRowOf(next, s);
        if (real !== undefined) {
          s.lastRow = real;
        }
        s.rowIndex = s.viewRow + pageStartOf(next);
      }
    }
    const live = readLiveUiState(next);
    const editing = live.editingCell;
    const current = session;
    // エディタを開いた・閉じたら帯を置き直します(行より背の高いエディタに重ねない。Solid 版は描いた後の置き直しがエディタを見ない)。
    if (current !== null && editing !== lastEditing) {
      scheduleLayout();
    }
    lastEditing = editing;
    if (current !== null && current.viewRow >= 0) {
      const at = editing ?? live.activeCell;
      if (at !== null && at.row === current.viewRow) {
        const key = next.visibleColumns[at.col]?.key;
        if (key !== undefined && !isSyntheticColumnKey(key)) {
          current.lastFieldKey = key;
        }
      }
    }
    if (editing !== null && !isNewRowAt(model, editing.row) && model.getRow(editing.row) !== undefined) {
      if (current === null) {
        begin(next, editing.row);
      } else if (editing.row !== current.viewRow && !retargeted) {
        // ほかの行の編集が始まった(ハンドルの startEditing・ダブルクリック)。保存できなければ、その編集をやめてエラーの欄へ。
        if (save()) {
          begin(next, editing.row);
        } else {
          next.cancelEditor();
          queueMicrotask(openFirstError);
        }
      }
    } else if (current !== null && editing === null) {
      const activeRow = live.activeCell?.row ?? null;
      if (activeRow !== null && activeRow !== current.viewRow && current.lastActiveRow === current.viewRow) {
        // アクティブセルが行の外へ移った(ハンドル・行見出しの選択など)。保存します(通らなければ編集のまま)。
        current.lastActiveRow = activeRow;
        save();
      } else if (activeRow !== null) {
        current.lastActiveRow = activeRow;
      }
    }
  };

  // 追加(2.0.0 / Solid の流儀 段 3b): 行の編集は、エディタを開いた操作の中(表の状態を store へ書いた直後)で始めます。
  //   これまでは描いた後の update が「エディタが開いている・行の編集が無い」を見て始めていたので、エディタを開いた描画の
  //   後にもう 1 回、下書きを重ねた行モデルが変わっていました(Solid の開発時の EFFECT_RELAY_TEAR = 行モデルを読む所が
  //   前の行の編集の状態で 1 回走る。solid-js の skills/reactivity-diagnostics「write ... where the source is written」)。
  //   React 版も同じ操作の中で知らせるので、描き直しが 1 回減ります。行モデルは最後の update の値(操作は描いた表の上で起きる)。
  //   update の同じ判定は、store を通らずに開いたとき(初めの描画の前など)のために残します。
  let notedEditing: CellCoord | null = null;
  const noteUiState = (state: GridUiState) => {
    const editing = state.editingCell;
    if (editing === notedEditing) {
      return;
    }
    notedEditing = editing;
    const current = args;
    if (current === null || !current.enabled || session !== null || editing === null) {
      return;
    }
    const model = current.rowModel;
    if (!isNewRowAt(model, editing.row) && model.getRow(editing.row) !== undefined) {
      begin(current, editing.row);
    }
  };

  const getSnapshot = (): RowEditSnapshot<T> | null => {
    const s = session;
    const current = args;
    if (s === null || current === null) {
      snapshot = null;
      snapshotStale = false;
      return null;
    }
    if (!snapshotStale && snapshot !== null) {
      return snapshot;
    }
    const real = realRowOf(current, s);
    const draft = real === undefined ? undefined : overlay(s, real);
    const messages: RowEditMessage[] = [];
    let errorKeys: ReadonlyMap<string, string> = EMPTY_KEYS;
    if (s.errors !== null) {
      if (s.errors.row !== null) {
        messages.push({ text: s.errors.row, columnKey: null, columnTitle: null });
      }
      const keys = new Map<string, string>();
      const ordered = new Set<string>();
      for (const column of current.visibleColumns) {
        if (s.errors.fields.has(column.key)) {
          ordered.add(column.key);
        }
      }
      for (const key of s.errors.fields.keys()) {
        ordered.add(key);
      }
      const allColumns = columnsOf(current);
      for (const key of ordered) {
        const text = s.errors.fields.get(key);
        if (text !== undefined) {
          keys.set(key, text);
          const title = allColumns.find((column) => column.key === key)?.title;
          messages.push({ text, columnKey: key, columnTitle: title !== undefined && title !== '' ? title : key });
        }
      }
      errorKeys = keys;
    }
    snapshot = {
      rowKey: s.rowKey,
      viewRow: s.viewRow,
      draft,
      changed: real !== undefined && hasChange(s, real),
      errorKeys,
      messages,
    };
    snapshotStale = false;
    return snapshot;
  };

  const wrapRowModel = (base: RowModel<T>, active: boolean, draftKey?: unknown): RowModel<T> => {
    if (!active) {
      return base;
    }
    if (wrapped !== null && wrapped.base === base && Object.is(wrapped.draftKey, draftKey)) {
      return wrapped.model;
    }
    const model: RowModel<T> = {
      getRowCount: base.getRowCount,
      getRow: (viewIndex) => {
        const row = base.getRow(viewIndex);
        const s = session;
        if (s === null || viewIndex !== s.viewRow || row === undefined || s.ops.size === 0) {
          return row;
        }
        // 修正(1.20.0 の見直し QA-9): 並べ替え・取り直しの後、update が付いていくまでの描画では同じ番号に別の行が来るので、
        //   行のキーも確かめます。
        //   rowKeyGetter の無い表(行のキー = rows の番号)は、上に行を足すと同じ番号に別の行が来るので行のオブジェクトで見ます。
        const current = args;
        const keyless =
          current !== null && current.rowKeyGetter === undefined && current.applyServerSideCellEdits === undefined;
        const same = keyless ? row === s.lastRow : Object.is(base.getRowKey(viewIndex), s.rowKey);
        return same ? overlay(s, row) : row;
      },
      getSourceIndex: base.getSourceIndex,
      getRowKey: base.getRowKey,
      getGroupRow: base.getGroupRow,
      getLabelRow: base.getLabelRow,
      getTreeRow: base.getTreeRow,
      getRemovedRow: base.getRemovedRow,
      pageStart: base.pageStart,
      pageHasMore: base.pageHasMore,
      loaded: base.loaded,
      newRow: base.newRow,
    };
    wrapped = { base, draftKey, model };
    return model;
  };

  const wrapSearchRowModel = (base: RowModel<T>, active: boolean): RowModel<T> => {
    if (!active) {
      return base;
    }
    const s = session;
    const version = s === null ? 0 : s.version;
    if (wrappedSearch !== null && wrappedSearch.base === base && wrappedSearch.session === s && wrappedSearch.version === version) {
      return wrappedSearch.model;
    }
    if (s === null || s.ops.size === 0) {
      wrappedSearch = { base, session: s, version, model: base };
      return base;
    }
    // 元の行は探すたびに 1 回だけ読みます(1 行ずつ探さない)。
    let realCache: { rows: unknown; rowModel: unknown; row: T | undefined } | null = null;
    const realRow = (): T | undefined => {
      const current = args;
      if (current === null || session !== s) {
        return undefined;
      }
      if (realCache === null || realCache.rows !== current.rows || realCache.rowModel !== current.rowModel) {
        realCache = { rows: current.rows, rowModel: current.rowModel, row: realRowOf(current, s) };
      }
      return realCache.row;
    };
    const model: RowModel<T> = {
      ...base,
      getRow: (index) => {
        const row = base.getRow(index);
        if (row === undefined || session !== s) {
          return row;
        }
        return row === realRow() ? overlay(s, row) : row;
      },
      // 追加(大量行の速さ / P3-02): 下書きを重ねた行は元の行と違うので、元の行と順は渡しません。
      flatSource: undefined,
    };
    wrappedSearch = { base, session: s, version, model };
    return model;
  };

  // ── 帯の置き場所 ──

  const scrollContainerOf = (shell: HTMLElement): HTMLElement | null => {
    for (const child of Array.from(shell.children)) {
      if (child instanceof HTMLElement && child.classList.contains('ssg-scroll-container')) {
        return child;
      }
    }
    return null;
  };

  const stripOf = (shell: HTMLElement): HTMLElement | null => {
    for (const child of Array.from(shell.children)) {
      if (child instanceof HTMLElement && child.hasAttribute('data-ssg-row-edit-strip')) {
        return child;
      }
    }
    return null;
  };

  const layoutStrip = (insets?: RowEditStripInsets) => {
    if (insets !== undefined) {
      stripInsets = insets;
    }
    const shell = args?.gridRootRef.current ?? null;
    const s = session;
    if (shell === null || s === null) {
      return;
    }
    const strip = stripOf(shell);
    if (strip === null) {
      return;
    }
    const container = scrollContainerOf(shell);
    const hide = () => {
      strip.removeAttribute(ROW_EDIT_STRIP_PLACED_ATTRIBUTE);
    };
    if (container === null || s.viewRow < 0) {
      hide();
      return;
    }
    // 編集中の行の要素(固定列のペインごとに 1 つ。入れ子の表の行は除く)。
    let top = Infinity;
    let bottom = -Infinity;
    for (const el of Array.from(container.querySelectorAll<HTMLElement>(`.ssg-body-row[data-row-index="${s.viewRow}"]`))) {
      if (el.closest('.ssg-scroll-container') !== container) {
        continue;
      }
      const rect = el.getBoundingClientRect();
      if (rect.height <= 0) {
        continue;
      }
      top = Math.min(top, rect.top);
      bottom = Math.max(bottom, rect.bottom);
    }
    if (top === Infinity) {
      hide();
      return;
    }
    // 追加(1.20.0 の実アプリでの点検 RH5-01): 開いているエディタ(行より背の高い複数行の入力欄)とその吹き出しにも重ねません。
    const editorEl = container.querySelector<HTMLElement>('.ssg-cell-editor[id]');
    if (editorEl !== null && editorEl.closest('.ssg-scroll-container') === container) {
      for (const el of [editorEl, ...Array.from(editorEl.querySelectorAll<HTMLElement>('.ssg-cell-editor-error'))]) {
        const rect = el.getBoundingClientRect();
        if (rect.height > 0) {
          top = Math.min(top, rect.top);
          bottom = Math.max(bottom, rect.bottom);
        }
      }
    }
    const shellRect = shell.getBoundingClientRect();
    // 祖先の拡大縮小(transform: scale / zoom)。位置は CSS の px で書きます。
    const scale = shell.offsetWidth > 0 && shellRect.width > 0 ? shellRect.width / shell.offsetWidth : 1;
    const containerRect = container.getBoundingClientRect();
    const viewLeft = containerRect.left + container.clientLeft * scale;
    const viewRight = viewLeft + container.clientWidth * scale;
    const viewTop = containerRect.top + (container.clientTop + stripInsets.top) * scale;
    const viewBottom = containerRect.top + (container.clientTop + container.clientHeight - stripInsets.bottom) * scale;
    if (bottom <= viewTop || top >= viewBottom || viewBottom - viewTop <= 0) {
      hide();
      return;
    }
    const height = strip.offsetHeight * scale;
    const gap = STRIP_GAP * scale;
    let y: number;
    if (bottom + gap + height <= viewBottom) {
      y = bottom + gap;
    } else if (top - gap - height >= viewTop) {
      y = top - gap - height;
    } else {
      // 上にも下にも入らない(行が見える所より高い)。見える所の下の端へ寄せます。
      y = Math.max(viewTop, viewBottom - gap - height);
    }
    const borderRight = shell.offsetWidth - shell.clientWidth - shell.clientLeft;
    const nextTop = (y - shellRect.top) / scale - shell.clientTop;
    const nextRight = (shellRect.right - viewRight) / scale - borderRight + STRIP_SIDE_MARGIN;
    const maxWidth = Math.max(0, (viewRight - viewLeft) / scale - STRIP_SIDE_MARGIN * 2);
    strip.style.top = `${Math.round(nextTop)}px`;
    strip.style.right = `${Math.round(nextRight)}px`;
    strip.style.maxWidth = `${Math.floor(maxWidth)}px`;
    strip.setAttribute(ROW_EDIT_STRIP_PLACED_ATTRIBUTE, '');
  };

  // エディタの中のキー・入力の後に置き直します(複数行の入力欄が伸びた・吹き出しが出た。描いた後のフレームで 1 回)。
  let layoutFrame: number | null = null;
  const scheduleLayout = () => {
    if (layoutFrame !== null || session === null) {
      return;
    }
    layoutFrame = requestAnimationFrame(() => {
      layoutFrame = null;
      layoutStrip();
    });
  };

  function handleScroll(event: Event) {
    if (session === null || root === null) {
      return;
    }
    const target = event.target;
    if (target instanceof HTMLElement && target.classList.contains('ssg-scroll-container') && target.parentElement === root) {
      layoutStrip();
    }
  }

  return {
    update,
    noteUiState,
    wrapRowModel,
    wrapSearchRowModel,
    wrapRows,
    wrapRowsChange,
    wrapRowsUpdate,
    wrapServerSideEdits,
    checkRowWrite: checkRow,
    owns,
    commitField,
    commitKeyed,
    cancelField,
    focusStrip,
    openField,
    pressButton,
    pressMessage,
    stopRowEdit,
    flushPendingSave: () => {
      if (outsideSave !== null) {
        runOutsideSave();
      }
    },
    beforeRestore,
    isEditing: () => session !== null,
    getSnapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    attach,
    layoutStrip,
    dispose: () => {
      attach(null);
      if (layoutFrame !== null) {
        cancelAnimationFrame(layoutFrame);
        layoutFrame = null;
      }
      if (flashTimer !== null) {
        clearTimeout(flashTimer);
        flashTimer = null;
      }
      args = null;
      session = null;
      listeners.clear();
    },
  };
};

// 機能の部品の型(core の GridCoreFeatures.rowEdit)。
export type RowEditCore = {
  createRowEditController: <T extends object>() => RowEditController<T>;
};

// 編集中の行が表に無くなって直しを捨てた案内の既定の文(文言の表 localeTextFeatures と同じ)。
const DEFAULT_ROW_EDIT_DISCARDED = '編集中の行が表に見えなくなったため、保存していない直しを取り消しました';

// まとめて書く操作で書かなかった行の案内の文(文言が無ければ日本語の既定)。
export const formatRowValidationSkipped = (
  template: RowEditTexts['rowValidationSkipped'],
  count: number,
  message: string,
): string =>
  template === undefined
    ? `${count} 行は検査を通らないため書きませんでした(${message})`
    : typeof template === 'function'
      ? template({ count, message })
      : formatLocaleText(template, { count, message });