// 追加(2.10.0 / カード表示 view="cards"): 1 件の編集画面の状態と操作です(DOM は触らない。画面の DOM は controllers/cardFormSurface)。
//   見せるものは logic/cardForm の resolveCardFormView が、状態・行の所在(locate)・今の props から決めます(描くときに導く)。
//   - 保存は行 1 つの差し替え 1 回(clientSide は onRowsChange 1 回 = 元に戻す 1 回、serverSide は updateRows 1 回)。
//   - 開いている行は行のキーで持ちます。絞り込みや並べ替えで今の並びから外れても、最後に見た行を見せ続けます。
//   - 直した欄があるまま離れようとしたら聞きます(asking)。アプリが openCard / closeCard で替えようとしたときも同じです。
import type {
  EditorCommitResult,
  GridColumn,
  GridRowKey,
  GridSelectEditorOption,
  GridSelectLoadOptionsParams,
  RowModel,
} from '../model/gridTypes.unbound';
import { getCellValue } from '../utils/permissions';
import {
  countCardChanges,
  createCardFormState,
  dropCardOps,
  findLockedCardOps,
  mergeCardOps,
  resolveCardDraft,
  resolveCardErrors,
  resolveCardFormView,
  toSelectedValues,
  type CardFormArgs,
  type CardFormLocation,
  type CardFormMove,
  type CardFormState,
  type CardFormView,
  type CardPickerState,
  type CardPickerView,
} from '../logic/cardForm';
import { resolveColumnEditor } from '../logic/columnEditor';
import { isUnchangedEditorCommit, parseCommittedValue } from '../logic/editorValues';
import { isMultiSelectEditor, orderMultiSelectValues, resolveSelectEditorOptions, toMultiSelectValues } from '../logic/multiSelect';
import { applyRowDraftOps, columnOpId, findRowDraftSourceIndex, rowDraftOpId, type RowDraftOp } from '../logic/rowDraft';
import { findViewRowIndexByKey } from '../logic/detailRow';
import { resolveDataRowNumber } from '../logic/labelRowLookup';
import { resolveSelectFillRow, toFillRowColumn } from '../logic/selectFillRow';
import { foldSearchQuery, searchSelectOptions, type SelectSearchResult } from '../logic/selectSearch';
import type { ServerSideCellEditInput } from '../logic/serverSideEdits';
import { createValueStore } from '../logic/valueStore';

const PICKER_DEBOUNCE_MS = 200;
// 保存して次の行へ移った直後と、欄を元に戻した案内を出した直後の、同じボタンの 2 回目(指の二度押し)を受けない時間。
const DOUBLE_PRESS_MS = 400;

export type CardFormControllerArgs<T extends object> = CardFormArgs<T> & {
  // アプリかカードの押し込みが開いた行(null = 閉じる)。
  requestedKey: GridRowKey | null;
  rowKeyGetter: ((row: T, index: number) => GridRowKey) | undefined;
  // 書き戻しを受け付けない間(読み込み中・serverSide の取り直し)。
  saveLocked: boolean;
  // ラベル行の表示の番号(何件目かを数えるときに飛ばす)。
  labelViewIndexes?: ArrayLike<number> | undefined;
  // serverSide の表か(読むだけの表には applyServerSideCellEdits が無いので、別に受け取る)。
  serverSide: boolean;
  // serverSide で行を取っている間か。
  isLoading?: (() => boolean) | undefined;
  // 同上で、読み込めなかった行があるか。もう一度読み込むのが retryLoad。
  loadFailed?: boolean | undefined;
  retryLoad?: (() => void) | undefined;
  commitRows: ((rows: T[]) => void) | undefined;
  applyServerSideCellEdits:
    | ((edits: ServerSideCellEditInput<T>[], onSettled?: (saved: boolean) => void) => number)
    | undefined;
  // 開く行を替える(null = 一覧へ戻った後の片付け)。
  setOpenCard: (rowKey: GridRowKey | null) => void;
};

// 画面の DOM の側に頼むこと(描いた後の要素を触る)。
export type CardFormEffects = {
  // 一覧へ戻る動き(終わったら done)。
  leave: (done: () => void) => void;
  // 欄へフォーカスを移す / 別の行を開いたので先頭から見せる。
  focusField: (columnKey: string) => void;
  showTop: () => void;
};

export type CardNeighbor = { rowKey: GridRowKey } | 'loading' | null;

export type CardFormController<T extends object> = {
  getState: () => CardFormState<T>;
  subscribe: (listener: () => void) => () => void;
  // 描くときに見せるもの(同じ引数なら同じ結果)。開いている行が一度も見つからないときは null。
  resolveView: (state: CardFormState<T>, args: CardFormControllerArgs<T>) => CardFormScreen<T> | null;
  update: (args: CardFormControllerArgs<T>) => void;
  connect: (effects: CardFormEffects) => void;
  // 画面に描き終わった行。別の行を開いてから描き終わるまで(Solid 版で rows の取り直しを待つ間は前の行を見せ続ける)の入力は受けない。
  drawn: (rowKey: GridRowKey) => void;
  // 欄: 打った文字(text)・決まった値(value)・離れた。
  input: (columnKey: string, text: string) => void;
  change: (columnKey: string, value: unknown, option?: GridSelectEditorOption) => EditorCommitResult;
  blur: (columnKey: string) => void;
  openCustom: (columnKey: string | null) => void;
  // 離れる: 直した欄があれば聞く。submit は下の大きなボタン(直していれば保存してから進む)。
  //   back は開いている小さな画面を 1 つ閉じ(Escape・Android の「戻る」)、leave は一覧へ戻ります(「一覧」のボタン)。
  back: () => void;
  leave: () => void;
  move: (move: CardFormMove) => void;
  submit: (move: CardFormMove) => boolean;
  answer: (choice: 'save' | 'discard' | 'keep') => void;
  // 後から保存に失敗した行の知らせを消す(直した欄も捨てる)。
  dismissFailed: (rowKey: GridRowKey) => void;
  // 候補を選ぶ画面。
  openPicker: (columnKey: string) => void;
  closePicker: () => void;
  searchPicker: (text: string, composing: boolean) => void;
  retryPicker: () => void;
  pick: (option: GridSelectEditorOption) => void;
  pickFreeText: (text: string) => void;
  dispose: () => void;
};

export type CardFormScreen<T extends object> = CardFormView<T> & {
  // 開いた行のキー(状態の rowKey)。
  openKey: GridRowKey;
  // 上に開いている小さな画面(相手の列が消えたものは数えない)。
  panel: 'asking' | 'picker' | 'custom' | null;
  position: { index: number; count: number } | null;
  previous: CardNeighbor;
  next: CardNeighbor;
  picker: CardPickerView | null;
  // この行か次の行を読み込めなかったので、「再試行」を出すか。
  canRetryLoad: boolean;
  // 後から保存に失敗した行(canOpen = 今の並びにあって、開き直せる)。
  failed: readonly { rowKey: GridRowKey; title: string; canOpen: boolean }[];
};

const isDataRow = <T extends object,>(model: RowModel<T>, index: number): boolean =>
  model.getGroupRow?.(index) === undefined && model.getLabelRow?.(index) === undefined && model.getRemovedRow?.(index) === undefined;

// 今の並びで隣のデータ行(グループ行・ラベル行・差分の表示の消えた行は飛ばす)。まだ読み込んでいない行なら 'loading'。
const findNeighbor = <T extends object,>(model: RowModel<T>, from: number, step: 1 | -1): CardNeighbor => {
  const count = model.getRowCount();
  for (let index = from + step; index >= 0 && index < count; index += step) {
    if (!isDataRow(model, index)) {
      continue;
    }
    return (model.getRow(index) as T | undefined) === undefined ? 'loading' : { rowKey: model.getRowKey(index) };
  }
  return null;
};

export const createCardFormController = <T extends object>(initialKey: GridRowKey): CardFormController<T> => {
  const store = createValueStore<CardFormState<T>>(createCardFormState(initialKey));
  let args: CardFormControllerArgs<T> | null = null;
  let effects: CardFormEffects | null = null;
  let requestedKey: GridRowKey | null = initialKey;
  let disposed = false;
  // 最後に見た行の所在と、探した結果の控え(行モデルと rows が同じなら探し直さない)。
  let last: { rowKey: GridRowKey; viewIndex: number; sourceIndex: number; row: T; rowsLength: number } | null = null;
  let located: {
    model: RowModel<T>;
    rows: readonly T[];
    rowKey: GridRowKey;
    loadFailed: boolean | undefined;
    result: CardFormLocation<T> | null;
  } | null = null;
  // 保存を待っている間の行き先(書き戻しを受け付けない間に保存を押した)。
  let waiting: CardFormMove | null = null;
  let drawnKey: GridRowKey | null = null;
  let pressedAt = -Infinity;
  let pickerTimer: ReturnType<typeof setTimeout> | null = null;
  let pickerRequest: AbortController | null = null;
  let searchCache: { options: readonly GridSelectEditorOption[]; query: string; results: readonly SelectSearchResult[] } | null = null;

  const patch = (next: Partial<CardFormState<T>>) => store.setSnapshot({ ...store.getSnapshot(), ...next });

  // 行のキー → 表示の番号(行モデルごとに控える)。行モデルは描くときに渡されたもの(ハンドルの getViewRowIndex は、描いている
  //   間はまだ前の行モデルを見ている)。
  let indexCache: { model: RowModel<T>; map: Map<GridRowKey, number> } | null = null;
  const findViewIndex = (model: RowModel<T>, rowKey: GridRowKey): number => {
    if (indexCache?.model !== model) {
      indexCache = { model, map: new Map() };
    }
    return findViewRowIndexByKey(model, rowKey, indexCache.map);
  };

  const locate = (current: CardFormControllerArgs<T>, rowKey: GridRowKey): CardFormLocation<T> | null => {
    const { rowModel, rows, loadFailed } = current;
    if (
      located !== null &&
      located.model === rowModel &&
      located.rows === rows &&
      located.loadFailed === loadFailed &&
      Object.is(located.rowKey, rowKey)
    ) {
      return located.result;
    }
    const known = last !== null && Object.is(last.rowKey, rowKey) ? last : null;
    const resolve = (): CardFormLocation<T> | null => {
      if (current.serverSide) {
        const viewIndex = findViewIndex(rowModel, rowKey);
        const row = viewIndex < 0 ? undefined : (rowModel.getRow(viewIndex) as T | undefined);
        if (row !== undefined) {
          return { status: 'shown', rowKey, viewIndex, sourceIndex: rowModel.getSourceIndex(viewIndex) ?? viewIndex, row };
        }
        // 読み込んだ行の中に無い(取り直しの間か、取り直しに失敗したか、並びから外れたか、消えたか)。
        const status = current.isLoading?.() ? 'loading' : loadFailed ? 'unloaded' : 'gone';
        return known && { status, rowKey, viewIndex: -1, sourceIndex: -1, row: known.row };
      }
      if (known === null) {
        const viewIndex = findViewIndex(rowModel, rowKey);
        if (viewIndex < 0) {
          return null;
        }
        const sourceIndex = rowModel.getSourceIndex(viewIndex);
        const row = rows[sourceIndex];
        return row === undefined ? null : { status: 'shown', rowKey, viewIndex, sourceIndex, row };
      }
      const sourceIndex = findRowDraftSourceIndex(rows, rowModel, current.rowKeyGetter, {
        rowKey,
        viewRow: known.viewIndex,
        lastRow: known.row,
        sourceIndex: known.sourceIndex,
        rowsLength: known.rowsLength,
      });
      if (sourceIndex < 0) {
        return { status: 'gone', rowKey, viewIndex: -1, sourceIndex: -1, row: known.row };
      }
      // rowKeyGetter の無い表は、行のキーが rows の番号(上に行が増えたら変わる)。
      const nowKey = current.rowKeyGetter === undefined ? sourceIndex : rowKey;
      const viewIndex =
        known.viewIndex >= 0 && rowModel.getSourceIndex(known.viewIndex) === sourceIndex ? known.viewIndex : findViewIndex(rowModel, nowKey);
      return { status: viewIndex < 0 ? 'filtered' : 'shown', rowKey: nowKey, viewIndex, sourceIndex, row: rows[sourceIndex] };
    };
    const result = resolve();
    located = { model: rowModel, rows, rowKey, loadFailed, result };
    return result;
  };

  // 所在を覚えます(update から。描くときには覚えない)。
  const remember = (current: CardFormControllerArgs<T>, rowKey: GridRowKey) => {
    const location = locate(current, rowKey);
    if (location === null || (location.status !== 'shown' && location.status !== 'filtered')) {
      return;
    }
    last = {
      rowKey,
      // 並びから外れたら、最後の番号を残します(前後へ送る位置)。
      viewIndex: location.viewIndex >= 0 ? location.viewIndex : (last?.viewIndex ?? -1),
      sourceIndex: location.sourceIndex,
      row: location.row,
      rowsLength: current.rows.length,
    };
  };

  // 前後の行。並びから外れた後は、同じ位置に次の行が来ています。
  const neighborsOf = (current: CardFormControllerArgs<T>, location: CardFormLocation<T>) => {
    const at = location.viewIndex >= 0 ? location.viewIndex : Math.min(last?.viewIndex ?? 0, current.rowModel.getRowCount());
    return {
      previous: findNeighbor(current.rowModel, at, -1),
      next: findNeighbor(current.rowModel, location.viewIndex >= 0 ? at : at - 1, 1),
    };
  };

  const locateNow = (): { current: CardFormControllerArgs<T>; state: CardFormState<T>; location: CardFormLocation<T> } | null => {
    if (args === null || disposed) {
      return null;
    }
    const state = store.getSnapshot();
    const location = locate(args, state.rowKey);
    return location && { current: args, state, location };
  };

  const columnOf = (current: CardFormControllerArgs<T>, columnKey: string): GridColumn<T> | undefined =>
    current.visibleColumns.find((column) => column.key === columnKey);

  const stopPicker = () => {
    if (pickerTimer !== null) {
      clearTimeout(pickerTimer);
      pickerTimer = null;
    }
    pickerRequest?.abort();
    pickerRequest = null;
  };

  // 欄を触ったら消える案内を外します(この行の保存の失敗は、保存し直すまで残す)。
  const keepFailed = (notice: CardFormState<T>['notice']) => (notice !== null && typeof notice === 'object' && 'failed' in notice ? notice : null);

  // 保存を待っている間にほかの操作をしたら、待つのをやめます(確かめに答える前や、打っている途中のまま保存しない)。
  const cancelWaiting = () => {
    if (waiting !== null) {
      waiting = null;
      patch({ notice: null });
    }
  };

  // アプリが別の行を開こうとしていた(閉じようとしていた)のに離れられなかったら、この行のままにします。
  const holdRow = () => {
    const { rowKey } = store.getSnapshot();
    if (args !== null && !Object.is(args.requestedKey, rowKey)) {
      args.setOpenCard(rowKey);
    }
  };

  // 前の行を見せたままか(打った文字は、今の行ではなく見えている前の行へのもの)。
  const isStale = () => drawnKey !== null && !Object.is(drawnKey, store.getSnapshot().rowKey);
  const refuseStale = (): boolean => {
    const stale = isStale();
    if (stale) {
      patch({ notice: 'canceled' });
    }
    return stale;
  };

  // 別の行を開く。前に保存が失敗した行なら、そのとき直した欄を戻して知らせます。
  const show = (rowKey: GridRowKey) => {
    stopPicker();
    waiting = null;
    located = null;
    last = null;
    const { failed } = store.getSnapshot();
    const mine = failed.find((entry) => Object.is(entry.rowKey, rowKey));
    store.setSnapshot({
      ...createCardFormState<T>(rowKey),
      ...(mine && { ops: mine.ops, notice: { failed: mine.title } }),
      failed: failed.filter((entry) => entry !== mine),
    });
    if (args !== null) {
      remember(args, rowKey);
    }
  };

  // サーバーへの保存が後から失敗しました。グリッドは値を元へ戻しているので、直した欄は編集画面が持っておきます(この行をまだ開いて
  //   いれば、ここで戻す。その後に直した欄はそのまま)。
  const keepFailedSave = (rowKey: GridRowKey, title: string, ops: CardFormState<T>['ops']) => {
    const state = store.getSnapshot();
    if (Object.is(state.rowKey, rowKey)) {
      patch({ ops: mergeCardOps(ops, state.ops), notice: { failed: title } });
      return;
    }
    const before = state.failed.find((entry) => Object.is(entry.rowKey, rowKey));
    patch({
      failed: [
        ...state.failed.filter((entry) => entry !== before),
        { rowKey, title, ops: before ? mergeCardOps(before.ops, ops) : ops },
      ],
    });
  };

  const goTo = (move: CardFormMove, target: CardNeighbor) => {
    if (args === null) {
      return;
    }
    const { setOpenCard } = args;
    // 次の行を読み込めなかった。保存だけして、この行に留まります(「再試行」を出している)。
    if (target === 'loading') {
      patch({ asking: null });
      return;
    }
    if (move.to !== 'row' && target === null) {
      const close = () => setOpenCard(null);
      if (effects === null) {
        close();
      } else {
        effects.leave(close);
      }
      return;
    }
    const rowKey = move.to === 'row' ? move.rowKey : (target as { rowKey: GridRowKey }).rowKey;
    show(rowKey);
    setOpenCard(rowKey);
    effects?.showTop();
  };

  // 行き先が決まるのを待つか(この行か次の行を読み込んでいる・この行を読み込めていない)。
  const mustWait = (current: CardFormControllerArgs<T>, location: CardFormLocation<T>, target: CardNeighbor): boolean =>
    current.saveLocked ||
    location.status === 'loading' ||
    location.status === 'unloaded' ||
    (target === 'loading' && current.isLoading?.() === true);

  const targetOf = (now: NonNullable<ReturnType<typeof locateNow>>, move: CardFormMove): CardNeighbor =>
    move.to === 'previous' || move.to === 'next' ? neighborsOf(now.current, now.location)[move.to] : null;

  // 下書きを保存します。
  const save = (move: CardFormMove): boolean => {
    const now = locateNow();
    if (now === null) {
      return false;
    }
    const { current, state, location } = now;
    const target = targetOf(now, move);
    if (countCardChanges(location.row, state.ops) === 0) {
      goTo(move, target);
      return true;
    }
    if (location.status === 'gone' || current.readOnly) {
      patch({ asking: null });
      holdRow();
      return false;
    }
    const cardDraft = resolveCardDraft(location.row, state.ops, current.localeTexts);
    const locked = findLockedCardOps(current, location, cardDraft.draft, state.ops);
    if (locked.length > 0) {
      stopPicker();
      patch({
        ops: dropCardOps(state.ops, locked),
        texts: new Map(),
        asking: null,
        picker: null,
        customKey: null,
        notice: { reverted: locked.map((column) => column.title ?? column.key).join(' / ') },
      });
      pressedAt = Date.now();
      holdRow();
      return false;
    }
    const errors = resolveCardErrors(cardDraft, current.validateRow);
    if (errors !== null) {
      patch({ asking: null, picker: null, customKey: null, validated: true, texts: new Map(), notice: null });
      const bad = current.visibleColumns.find((column) => errors.fields.has(column.key));
      if (bad !== undefined) {
        effects?.focusField(bad.key);
      }
      holdRow();
      return false;
    }
    if (mustWait(current, location, target)) {
      // 受け付けない間が終わったら保存します(update)。
      waiting = move;
      patch({ asking: null, texts: new Map(), notice: 'waiting' });
      holdRow();
      return false;
    }
    waiting = null;
    // 行き先の行を先に決めてから書きます(書くと、並べ替えや絞り込みでこの行の位置が変わる)。
    const title = resolveCardFormView(state, location, current).title;
    patch({ ops: new Map(), texts: new Map(), touched: new Set(), validated: false, asking: null, notice: null });
    const restore = (notice: CardFormState<T>['notice']) => store.setSnapshot({ ...state, asking: null, notice });
    try {
      if (!commit(current, state, location, cardDraft.draft, title)) {
        restore({ failed: title });
        holdRow();
        return false;
      }
    } catch (error) {
      // 書く処理(onRowsChange など)が投げたら、打った内容を残します。
      restore(null);
      holdRow();
      throw error;
    }
    pressedAt = Date.now();
    goTo(move, target);
    return true;
  };

  // 行 1 つを差し替えます(受け付けられなければ false)。
  const commit = (
    current: CardFormControllerArgs<T>,
    state: CardFormState<T>,
    location: CardFormLocation<T>,
    draft: T,
    title: string,
  ): boolean => {
    if (current.applyServerSideCellEdits !== undefined) {
      const edits = Array.from(state.ops.values(), (op) => ({
        viewIndex: location.viewIndex,
        column: op.kind === 'column' ? op.column : toFillRowColumn<T>(op.key),
        value: op.value,
      }));
      const accepted = current.applyServerSideCellEdits(edits, (saved) => {
        if (!saved && !disposed) {
          keepFailedSave(state.rowKey, title, state.ops);
        }
      });
      return accepted > 0;
    }
    if (current.commitRows !== undefined) {
      const next = current.rows.slice();
      next[location.sourceIndex] = draft;
      current.commitRows(next);
    }
    return true;
  };

  const move = (next: CardFormMove) => {
    cancelWaiting();
    const now = locateNow();
    if (now === null) {
      goTo(next, null);
      return;
    }
    if (countCardChanges(now.location.row, now.state.ops) > 0) {
      stopPicker();
      patch({ asking: next, picker: null, customKey: null });
      return;
    }
    goTo(next, targetOf(now, next));
  };

  // 画面のボタンからの前へ・次へ・保存。描き終わっていない間と、二度押しの 2 回目は受けません。
  const canPress = () => !isStale() && Date.now() - pressedAt >= DOUBLE_PRESS_MS;

  // 欄の値を下書きへ入れます(元の行の値へ戻したら直しを消す)。
  const write = (columnKey: string, committed: unknown, option: GridSelectEditorOption | undefined, rest: Partial<CardFormState<T>>) => {
    const now = locateNow();
    const column = now && columnOf(now.current, columnKey);
    if (!now || !column) {
      return;
    }
    waiting = null;
    pressedAt = -Infinity;
    const { current, state, location } = now;
    const { localeTexts } = current;
    const { row } = location;
    const { draft } = resolveCardDraft(row, state.ops, localeTexts);
    const ops = new Map(state.ops);
    const put = (op: RowDraftOp<T>) => {
      const id = rowDraftOpId(op);
      // 後から書いたものが勝つように、最後へ入れ直します。
      ops.delete(id);
      ops.set(id, op);
    };
    // この欄の直しを除いた行の値と同じなら、直しを消します(fillRow が書いた項目があれば、その値と比べる)。
    ops.delete(columnOpId(columnKey));
    const without = applyRowDraftOps(row, ops.values());
    if (!isUnchangedEditorCommit(column, getCellValue(without, column), committed, without)) {
      put({ kind: 'column', column, value: parseCommittedValue(column, committed, draft, localeTexts.multiSelectSeparator) });
    }
    // 候補を選び替えたら、ほかの項目も書きます(元の候補へ戻したときも、その候補の値に)。
    if (option !== undefined && !Object.is(getCellValue(draft, column), committed)) {
      const filled = resolveSelectFillRow(column, draft, location.rowKey, option, current.columns, localeTexts);
      for (const [key, value] of Object.entries(filled ?? {})) {
        put({ kind: 'field', key, value, from: columnKey });
      }
    }
    patch({ ...rest, ops, notice: keepFailed(state.notice) });
  };

  const change = (columnKey: string, value: unknown, option?: GridSelectEditorOption): EditorCommitResult => {
    if (refuseStale()) {
      return { status: 'noop' };
    }
    const { texts, touched } = store.getSnapshot();
    const nextTexts = new Map(texts);
    nextTexts.delete(columnKey);
    write(columnKey, value, option, { texts: nextTexts, touched: new Set(touched).add(columnKey), customKey: null });
    // custom エディタの ctx.commit の結果(通らない値は欄に残り、文を出す)。
    const now = locateNow();
    const message = now && resolveCardDraft(now.location.row, now.state.ops, now.current.localeTexts).rejected.get(columnKey);
    return message === undefined || message === null ? { status: 'committed' } : { status: 'rejected', message };
  };

  // ── 候補を選ぶ画面 ──
  const pickerColumn = (current: CardFormControllerArgs<T>, picker: CardPickerState, location: CardFormLocation<T>, state: CardFormState<T>) => {
    const column = columnOf(current, picker.columnKey);
    if (column === undefined) {
      return null;
    }
    const { draft } = resolveCardDraft(location.row, state.ops, current.localeTexts);
    const editor = resolveColumnEditor(column, draft);
    return editor?.type === 'select' ? { column, editor, draft } : null;
  };

  const requestOptions = (delay: number) => {
    stopPicker();
    const now = locateNow();
    const picker = now?.state.picker;
    const target = now && picker && pickerColumn(now.current, picker, now.location, now.state);
    if (!now || !target || target.editor.loadOptions === undefined) {
      return;
    }
    const { loadOptions } = target.editor;
    const request = new AbortController();
    pickerRequest = request;
    patch({ picker: { ...picker!, status: 'loading', errorMessage: null } });
    const settle = (next: Partial<CardPickerState>) => {
      const latest = store.getSnapshot().picker;
      if (pickerRequest === request && latest !== null) {
        pickerRequest = null;
        patch({ picker: { ...latest, ...next } });
      }
    };
    const fail = (reason: unknown) =>
      settle({ status: 'error', errorMessage: reason instanceof Error ? reason.message : typeof reason === 'string' ? reason : null });
    const run = () => {
      pickerTimer = null;
      const params: GridSelectLoadOptionsParams<T> = {
        query: store.getSnapshot().picker?.query ?? '',
        row: target.draft,
        rowKey: now.location.rowKey,
        column: target.column,
        signal: request.signal,
      };
      try {
        loadOptions(params).then((loaded) => settle({ loaded, status: 'idle' }), fail);
      } catch (error) {
        fail(error);
      }
    };
    if (delay === 0) {
      run();
    } else {
      pickerTimer = setTimeout(run, delay);
    }
  };

  const search = (options: readonly GridSelectEditorOption[], query: string): readonly SelectSearchResult[] => {
    if (searchCache === null || searchCache.options !== options || searchCache.query !== query) {
      searchCache = { options, query, results: searchSelectOptions(options, query) };
    }
    return searchCache.results;
  };

  const resolvePicker = (
    state: CardFormState<T>,
    location: CardFormLocation<T>,
    current: CardFormControllerArgs<T>,
  ): CardPickerView | null => {
    const { picker } = state;
    const target = picker && pickerColumn(current, picker, location, state);
    if (!picker || !target) {
      return null;
    }
    const { column, editor, draft } = target;
    const multiple = isMultiSelectEditor(editor);
    const typed = picker.query.trim();
    const results =
      editor.loadOptions === undefined
        ? search(resolveSelectEditorOptions(editor, draft), foldSearchQuery(picker.query))
        : search(picker.loaded ?? resolveSelectEditorOptions(editor, draft), '');
    return {
      columnKey: column.key,
      title: column.title ?? column.key,
      multiple,
      search: editor.search ?? (editor.loadOptions !== undefined || editor.allowFreeText === true),
      text: picker.text,
      results,
      selected: toSelectedValues(multiple, getCellValue(draft, column)),
      freeText:
        !multiple && editor.allowFreeText === true && typed !== '' && !results.some(({ option }) => (option.label ?? option.value) === typed)
          ? typed
          : null,
      status: picker.status,
      errorMessage: picker.errorMessage,
    };
  };

  const hasCustomField = (view: CardFormView<T>, columnKey: string): boolean =>
    view.groups.some((group) => group.fields.some((field) => field.key === columnKey && field.kind === 'custom'));

  // 開いている小さな画面の列が消えた・その欄が別の種類になったら、閉じます。
  const closeLostPanels = (current: CardFormControllerArgs<T>) => {
    const state = store.getSnapshot();
    const location = state.picker === null && state.customKey === null ? null : locate(current, state.rowKey);
    if (location === null) {
      return;
    }
    if (state.picker !== null && resolvePicker(state, location, current) === null) {
      stopPicker();
      patch({ picker: null });
    }
    if (state.customKey !== null && !hasCustomField(resolveCardFormView(state, location, current), state.customKey)) {
      patch({ customKey: null });
    }
  };

  const answer = (choice: 'save' | 'discard' | 'keep') => {
    const { asking } = store.getSnapshot();
    if (asking === null) {
      return;
    }
    if (choice === 'save') {
      save(asking);
      return;
    }
    if (choice === 'keep') {
      patch({ asking: null });
      holdRow();
      return;
    }
    const now = locateNow();
    patch({ asking: null, ops: new Map(), texts: new Map(), validated: false });
    goTo(asking, now && targetOf(now, asking));
  };

  const back = () => {
    const { asking, picker, customKey } = store.getSnapshot();
    if (asking !== null) {
      answer('keep');
    } else if (picker !== null) {
      stopPicker();
      patch({ picker: null });
    } else if (customKey !== null) {
      patch({ customKey: null });
    } else {
      move({ to: 'list' });
    }
  };

  return {
    getState: store.getSnapshot,
    subscribe: store.subscribe,
    resolveView: (state, current) => {
      const location = locate(current, state.rowKey);
      if (location === null) {
        return null;
      }
      const { labelViewIndexes, rowModel } = current;
      // 行のグループの表では何件目かを出しません(見出しの行を除いて数えるには、すべての行を見ることになる)。
      const position =
        location.viewIndex < 0 || rowModel.getGroupRow !== undefined
          ? null
          : {
              index: labelViewIndexes ? resolveDataRowNumber(labelViewIndexes, location.viewIndex) : location.viewIndex + 1,
              count: rowModel.getRowCount() - (labelViewIndexes?.length ?? 0),
            };
      const view = resolveCardFormView(state, location, current);
      const picker = resolvePicker(state, location, current);
      const customOpen = state.customKey !== null && hasCustomField(view, state.customKey);
      const neighbors = neighborsOf(current, location);
      return {
        ...view,
        openKey: state.rowKey,
        position,
        ...neighbors,
        picker,
        canRetryLoad:
          current.loadFailed === true &&
          current.retryLoad !== undefined &&
          (location.status === 'unloaded' || (neighbors.next === 'loading' && !current.isLoading?.())),
        failed: state.failed.map(({ rowKey, title }) => ({ rowKey, title, canOpen: findViewIndex(rowModel, rowKey) >= 0 })),
        panel: state.asking !== null ? 'asking' : picker !== null ? 'picker' : customOpen ? 'custom' : null,
      };
    },
    update: (next) => {
      args = next;
      // 開発時の StrictMode は、片付けた後に同じコントローラをもう一度つなぎます。
      disposed = false;
      const state = store.getSnapshot();
      remember(next, state.rowKey);
      if (!Object.is(next.requestedKey, requestedKey)) {
        requestedKey = next.requestedKey;
        if (requestedKey === null) {
          move({ to: 'list' });
          return;
        }
        if (!Object.is(requestedKey, state.rowKey)) {
          move({ to: 'row', rowKey: requestedKey });
          return;
        }
      }
      // 開いた行が一度も見つからない(もう無い行のキーで開いた)。
      if (locate(next, state.rowKey) === null) {
        next.setOpenCard(null);
        return;
      }
      closeLostPanels(next);
      const now = waiting && locateNow();
      if (waiting !== null && now && !mustWait(next, now.location, targetOf(now, waiting))) {
        const target = waiting;
        waiting = null;
        patch({ notice: null });
        save(target);
      }
    },
    connect: (next) => {
      effects = next;
    },
    drawn: (rowKey) => {
      drawnKey = rowKey;
    },
    input: (columnKey, text) => {
      if (refuseStale()) {
        return;
      }
      write(columnKey, text, undefined, { texts: new Map(store.getSnapshot().texts).set(columnKey, text) });
    },
    change,
    blur: (columnKey) => {
      const { texts, touched } = store.getSnapshot();
      if (isStale() || (!texts.has(columnKey) && touched.has(columnKey))) {
        return;
      }
      const nextTexts = new Map(texts);
      nextTexts.delete(columnKey);
      patch({ texts: nextTexts, touched: new Set(touched).add(columnKey) });
    },
    openCustom: (columnKey) => {
      if (columnKey === null) {
        patch({ customKey: null });
      } else if (!refuseStale()) {
        cancelWaiting();
        patch({ customKey: columnKey });
      }
    },
    back,
    leave: () => move({ to: 'list' }),
    move: (next) => {
      if (canPress()) {
        move(next);
      }
    },
    submit: (next) => canPress() && save(next),
    answer,
    dismissFailed: (rowKey) => patch({ failed: store.getSnapshot().failed.filter((entry) => !Object.is(entry.rowKey, rowKey)) }),
    openPicker: (columnKey) => {
      if (refuseStale()) {
        return;
      }
      cancelWaiting();
      searchCache = null;
      patch({ picker: { columnKey, text: '', query: '', loaded: null, status: 'idle', errorMessage: null } });
      requestOptions(0);
    },
    closePicker: () => {
      stopPicker();
      const { picker, touched } = store.getSnapshot();
      if (picker !== null) {
        patch({ picker: null, touched: new Set(touched).add(picker.columnKey) });
      }
    },
    searchPicker: (text, composing) => {
      const { picker } = store.getSnapshot();
      if (picker === null) {
        return;
      }
      const changed = !composing && text !== picker.query;
      patch({ picker: { ...picker, text, query: composing ? picker.query : text } });
      if (changed) {
        requestOptions(PICKER_DEBOUNCE_MS);
      }
    },
    retryPicker: () => requestOptions(0),
    pick: (option) => {
      const now = locateNow();
      const picker = now?.state.picker;
      const target = now && picker && pickerColumn(now.current, picker, now.location, now.state);
      if (!target) {
        return;
      }
      if (!isMultiSelectEditor(target.editor)) {
        stopPicker();
        patch({ picker: null });
        change(target.column.key, option.value, option);
        return;
      }
      const values = toMultiSelectValues(getCellValue(target.draft, target.column));
      const next = values.includes(option.value) ? values.filter((value) => value !== option.value) : [...values, option.value];
      change(target.column.key, orderMultiSelectValues(next, resolveSelectEditorOptions(target.editor, target.draft)));
    },
    pickFreeText: (text) => {
      const { picker } = store.getSnapshot();
      if (picker !== null) {
        stopPicker();
        patch({ picker: null });
        change(picker.columnKey, text);
      }
    },
    dispose: () => {
      disposed = true;
      stopPicker();
    },
  };
};