// 追加(本体分解 E-4c): 行選択(チェックボックス選択)のコマンド群です(React 非依存。旧 SpreadsheetGrid.tsx の
//   「行選択(チェックボックス選択)」セクションの useCallback 群 + latest-ref 群 + controlled 同期 effect を移設)。
//   - commitRowSelection: uncontrolled は reducer 反映 + onChange 通知、controlled は onChange のみ(親が prop を
//     更新 → update の同期で reducer 反映)。両モードで変化時に onChange 発火。
//   - handleGutterRowSelect: single = 単一選択 / multiple = トグル、shift = アンカーから範囲。SSRM 未ロード行は無視。
//   - handleGutterRowSelectDrag: ガタードラッグ中の範囲更新(multiple)。single はポインタ下の行を単一選択。
//   - handleToggleSelectAllRows: 全選択済みなら解除、そうでなければ全選択(総数は leaf 行数)。
//     変更(1.0.1 / 実アプリの総点検 AP-03): clientSide のフィルターで行が隠れている間は、見えている行だけを選ぶ /
//     外す(全選択 = exclude のモデルのままだと、フィルターを外したときに見えなかった行まで選ばれていた)。
//   - align: controlled の記述子が変わったとき選択へ同期します(差分時のみ。旧 useEffect と同じ deps)。
//     追加(1.3.0 / Solid 版の品質の段 2 S4-09): 選んだ行が rows から消えたら、そのキーを選択から外します(clientSide)。
//     変更(2.0.0 / Solid の流儀 SI-2): 同期と外すのは描くときに導く値にしました(engine/gridStateAlignment の段)。これまでは
//     描いた後の update の中で store へ書き戻していました。onRowSelectionChange の知らせは今までどおり描いた後の update で。
//   shift / ドラッグ範囲のアンカー(view index)は揮発 UI 状態としてコントローラ内に持ちます。
import { notifySafely } from '../utils/notifySafely';
import type { GridRowKey, RowModel, RowSelectionModel, RowSelectionState } from '../model/gridTypes.unbound';
import { gridActions, type GridUiAction } from '../model/gridActions';
import type { RowOrder } from '../logic/filtering';
import {
  addRowRange,
  clearRowSelection,
  countSelectedRows,
  countSelectedRowsInOrder,
  getSelectAllState,
  rowSelectionFromModel,
  removeRowKeys,
  resolveIsRowSelected,
  rowSelectionStateEquals,
  rowSelectionToModel,
  selectAllRows,
  selectRowRange,
  selectSingleRow,
  toggleRowKey,
} from '../logic/rowSelection';
import { createDetailKeysPruner, findKeysIn } from '../logic/detailRow';

export type RowSelectionCommandsArgs<T extends object> = {
  rowModel: RowModel<T>;
  // 追加(1.15.0 / ページ送り): ページの最初の行の通し番号。行番号の列から受け取る番号はページの中の番号で、rowModel が
  //   区切る前の行モデルのときに足して通し番号にします(Shift で選ぶ範囲の起点がページをまたいでも同じ行を指すように)。
  rowOffset?: number | undefined;
  // 現在の行選択状態(reducer が単一の作業状態)。
  rowSelectionState: RowSelectionState;
  rowSelectionMode: 'single' | 'multiple';
  onRowSelectionChange: ((model: RowSelectionModel) => void) | undefined;
  // controlled の記述子(undefined = uncontrolled)。
  controlledRowSelectionModel: RowSelectionModel | undefined;
  // グループ行を除くデータ行数(全選択トグルの総数)。
  leafRowCount: number;
  // 追加(1.0.1 / AP-03): clientSide のフィルターで隠れている行があるときの、フィルター後のデータ行(order は元 rows の
  //   index)。null / 省略 = 隠れている行が無い(または serverSide)= 全選択は従来どおり exclude のモデル。
  filteredDataRows?: FilteredDataRows<T> | null;
  dispatch: (action: GridUiAction) => void;
};

export type SourceRows<T> = {
  rows: readonly T[];
  rowKeyGetter: (row: T, index: number) => GridRowKey;
};

const NO_ROWS: readonly never[] = [];
const indexKey = (_row: unknown, index: number): GridRowKey => index;

export type RowSelectionAlignContext = {
  getUiState: () => { rowSelection: RowSelectionState };
  dispatch: (action: GridUiAction) => void;
};

export type FilteredDataRows<T> = {
  rows: readonly T[];
  order: RowOrder;
  rowKeyGetter: (row: T, index: number) => GridRowKey;
};

// 追加(2.0.0 / Solid の流儀 SI-2): 同期と外すのを導くための見え方(engine/gridStateAlignment の入力から)。
export type RowSelectionAlignView<T> = {
  controlledRowSelectionModel: RowSelectionModel | undefined;
  // 追加(1.3.0 / Solid 版の品質の段 2 S4-09): 元の rows と行キー(clientSide のとき。serverSide は rows がすべての行では
  //   ないので undefined)。選んだ行を消した後も選択のキーが残り、getSelectedRowKeys() / getSelectedRowCount() が
  //   getSelectedRowData() と食い違っていた(見出しのチェックボックスも残ったキーを数えていた)。
  sourceRows: SourceRows<T> | undefined;
};

export type RowSelectionCommands<T extends object> = {
  update: (args: RowSelectionCommandsArgs<T>) => void;
  // 追加(2.0.0): 描くときの合わせ直し(dispatch は導いている途中の値へ当たる)。知らせは次の update で。
  align: (context: RowSelectionAlignContext, view: RowSelectionAlignView<T>) => void;
  commitRowSelection: (next: RowSelectionState) => void;
  // 追加(1.0.2 / 2026-11-09 実アプリの総点検 H-07): onRowSelectionChange を呼んでいる間の新しい選択(それ以外は null)。
  //   命令的 API の読み取り(getSelectedRowCount など)がコールバックの中でも新しい値を返すのに使います。
  pendingRowSelection: () => RowSelectionState | null;
  handleGutterRowSelect: (viewIndex: number, opts: { shiftKey: boolean }) => void;
  handleGutterRowSelectDrag: (viewIndex: number) => void;
  // 追加(2.12.0): その行のキー(離したときに同じ行かを見る。controllers/pointerInteractionsController)。
  resolveGutterRowKey: (viewIndex: number) => GridRowKey | undefined;
  handleToggleSelectAllRows: () => void;
  // 追加(2.12.0 / WCAG 2.1.1): キーで行のチェックを付け外しします(行ごと選んで Space。controllers/keyboardController)。
  //   'all' は見出しのチェックと同じ、行の範囲は「すべて付いていれば外す、そうでなければすべて付ける」です。single は今の行を
  //   選びます(押したときと同じ)。付け外しできる行が無ければ何もせず null。
  toggleChecks: (target: RowCheckTarget, activeRow: number | null) => { checked: boolean; count: number } | null;
};

export type RowCheckTarget = 'all' | readonly { startRow: number; endRow: number }[];

export const createRowSelectionCommands = <T extends object,>(): RowSelectionCommands<T> => {
  let args: RowSelectionCommandsArgs<T> | null = null;
  let anchorIndex: number | null = null;
  let lastSyncedModel: RowSelectionModel | undefined;
  let synced = false;

  const requireArgs = (): RowSelectionCommandsArgs<T> => {
    if (args === null) {
      throw new Error('[SpreadsheetGrid] rowSelectionCommands は update 前に呼べません。');
    }
    return args;
  };

  // 変更(1.0.2 / 2026-11-09 実アプリの総点検 H-07): uncontrolled は先に反映してから通知し、通知の間は新しい選択を
  //   pendingRowSelection で見せます(コールバックの中でハンドルの getSelectedRowCount / getSelectedRowKeys を読むと、
  //   1 つ前の値が返っていた。controlled は親が prop を変えるまで反映しないので、通知の間だけ新しい値を見せる)。
  let pending: RowSelectionState | null = null;
  const notify = (onRowSelectionChange: ((model: RowSelectionModel) => void) | undefined, next: RowSelectionState) => {
    if (!onRowSelectionChange) {
      return;
    }
    const previous = pending;
    pending = next;
    try {
      onRowSelectionChange(rowSelectionToModel(next));
    } finally {
      pending = previous;
    }
  };
  const commitRowSelection = (next: RowSelectionState) => {
    // 全選択をし直したら、消した行の除いた印は捨てます(戻した行も選ばれた状態にする)。
    if (next.mode === 'exclude' && next.keys.size === 0) {
      excludedTombstones.clear();
    }
    const { rowSelectionState, onRowSelectionChange, controlledRowSelectionModel, dispatch } = requireArgs();
    const changed = !rowSelectionStateEquals(rowSelectionState, next);
    if (controlledRowSelectionModel === undefined) {
      dispatch(gridActions.setRowSelectionState(next));
    }
    if (changed) {
      notify(onRowSelectionChange, next);
    }
  };
  // 追加(1.3.0 / S4-09): 消えた行のキーを外す処理は、展開行の DF-25 と同じもの(前の rows にあって今の rows に無いキーだけを
  //   外す。行を読み込む前に setRowSelection / selectedRowKeys で渡したキーは残す。rows が変わったときだけ見て、編集では前に
  //   見つけた位置で確かめる)。exclude(全選択)の除いたキーも同じく外します(総数 − 除いた数 が合うように)。
  const keysPruner = createDetailKeysPruner<T>();
  // 追加(1.3.0 の別視点のレビュー): 全選択(exclude)で除いていた行を消したときに外したキーです。その行が戻ったら(元に戻す)
  //   除いたまま戻します(外したままだと、除いていた行が選ばれた状態で戻っていた)。全選択で選ばれていた行は、除いたキーに
  //   無いので選ばれたまま戻ります(どちらも消す前の状態)。exclude の間だけ持ちます。
  const excludedTombstones = new Set<GridRowKey>();
  let tombstoneRows: readonly unknown[] | null = null;

  // view index 範囲 → 行キー配列(SSRM 未ロードはスキップ)。
  const resolveRowKeysBetween = (rowModel: RowModel<T>, aIndex: number, bIndex: number): GridRowKey[] => {
    const start = Math.min(aIndex, bIndex);
    const end = Math.max(aIndex, bIndex);
    const keys: GridRowKey[] = [];
    for (let i = start; i <= end; i += 1) {
      const row = rowModel.getRow(i);
      if (!row) {
        continue;
      }
      keys.push(rowModel.getRowKey(i) ?? i);
    }
    return keys;
  };

  const handleGutterRowSelect = (pageIndex: number, opts: { shiftKey: boolean }) => {
    const { rowModel, rowSelectionMode, rowSelectionState, rowOffset = 0 } = requireArgs();
    const viewIndex = pageIndex + rowOffset;
    const row = rowModel.getRow(viewIndex);
    if (!row) {
      return;
    }
    const rowKey = rowModel.getRowKey(viewIndex) ?? viewIndex;
    if (rowSelectionMode === 'single') {
      anchorIndex = viewIndex;
      commitRowSelection(selectSingleRow(rowKey));
      return;
    }
    if (opts.shiftKey && anchorIndex !== null) {
      commitRowSelection(selectRowRange(resolveRowKeysBetween(rowModel, anchorIndex, viewIndex)));
      return;
    }
    anchorIndex = viewIndex;
    commitRowSelection(toggleRowKey(rowSelectionState, rowKey));
  };

  const handleGutterRowSelectDrag = (pageIndex: number) => {
    const { rowModel, rowSelectionMode, rowOffset = 0 } = requireArgs();
    const viewIndex = pageIndex + rowOffset;
    const row = rowModel.getRow(viewIndex);
    if (!row) {
      return;
    }
    if (rowSelectionMode === 'single') {
      commitRowSelection(selectSingleRow(rowModel.getRowKey(viewIndex) ?? viewIndex));
      return;
    }
    if (anchorIndex === null) {
      return;
    }
    commitRowSelection(selectRowRange(resolveRowKeysBetween(rowModel, anchorIndex, viewIndex)));
  };

  const resolveGutterRowKey = (pageIndex: number): GridRowKey | undefined => {
    const { rowModel, rowOffset = 0 } = requireArgs();
    return rowModel.getRowKey(pageIndex + rowOffset) ?? undefined;
  };

  const resolveToggledAllRows = (): RowSelectionState => {
    const { rowSelectionState, leafRowCount, filteredDataRows } = requireArgs();
    if (filteredDataRows) {
      const { rows, order, rowKeyGetter } = filteredDataRows;
      const visibleKeys: GridRowKey[] = [];
      for (let i = 0; i < order.length; i += 1) {
        const sourceIndex = order[i];
        visibleKeys.push(rowKeyGetter(rows[sourceIndex], sourceIndex));
      }
      const selectedCount = countSelectedRowsInOrder(rowSelectionState, rows, order, rowKeyGetter);
      const allVisibleSelected = visibleKeys.length > 0 && selectedCount >= visibleKeys.length;
      return allVisibleSelected
        ? removeRowKeys(rowSelectionState, visibleKeys)
        : addRowRange(rowSelectionState, visibleKeys);
    }
    const current = getSelectAllState(rowSelectionState, leafRowCount);
    return current === 'all' ? clearRowSelection() : selectAllRows();
  };
  const handleToggleSelectAllRows = () => commitRowSelection(resolveToggledAllRows());

  const toggleChecks: RowSelectionCommands<T>['toggleChecks'] = (target, activeRow) => {
    const { rowModel, rowSelectionMode, rowSelectionState, rowOffset = 0, leafRowCount } = requireArgs();
    if (target === 'all') {
      const next = resolveToggledAllRows();
      const count = countSelectedRows(next, leafRowCount);
      const checked = count > countSelectedRows(rowSelectionState, leafRowCount);
      commitRowSelection(next);
      return { checked, count };
    }
    const keys: GridRowKey[] = [];
    let activeKey: GridRowKey | undefined;
    for (const { startRow, endRow } of target) {
      for (let row = Math.min(startRow, endRow); row <= Math.max(startRow, endRow); row += 1) {
        const viewIndex = row + rowOffset;
        // グループ行・入力行・まだ読み込んでいない行は getRow が無い。ラベル行(と差分の削除の行)にはチェックボックスが無い。
        if (rowModel.getRow(viewIndex) && !rowModel.getLabelRow?.(viewIndex)) {
          const key = rowModel.getRowKey(viewIndex) ?? viewIndex;
          keys.push(key);
          if (row === activeRow || activeKey === undefined) {
            activeKey = key;
          }
        }
      }
    }
    if (activeKey === undefined) {
      return null;
    }
    if (activeRow !== null) {
      anchorIndex = activeRow + rowOffset;
    }
    const checked = rowSelectionMode === 'single' || !keys.every((key) => resolveIsRowSelected(rowSelectionState, key));
    const next =
      rowSelectionMode === 'single'
        ? selectSingleRow(activeKey)
        : checked
          ? addRowRange(rowSelectionState, keys)
          : removeRowKeys(rowSelectionState, keys);
    commitRowSelection(next);
    return { checked, count: countSelectedRows(next, leafRowCount) };
  };

  // 追加(2.0.0): 合わせ直しで変えた選択の知らせ(描いた後の update で onRowSelectionChange へ)。
  let notices: RowSelectionState[] = [];

  const align = (context: RowSelectionAlignContext, view: RowSelectionAlignView<T>) => {
    // controlled: prop の記述子が変わったら選択へ同期(差分時のみ。reducer 側も同値 no-op)。
    const model = view.controlledRowSelectionModel;
    let current = context.getUiState().rowSelection;
    if (!synced || !Object.is(model, lastSyncedModel)) {
      synced = true;
      lastSyncedModel = model;
      if (model !== undefined) {
        const resolved = rowSelectionFromModel(model);
        if (!rowSelectionStateEquals(current, resolved)) {
          context.dispatch(gridActions.setRowSelectionState(resolved));
          current = resolved;
        }
      }
    }
    // uncontrolled は導いている値へ当て、どちらも変わったら知らせます(controlled は親が prop を変えるまで反映しない)。
    const commitAligned = (next: RowSelectionState) => {
      const changed = !rowSelectionStateEquals(current, next);
      if (model === undefined) {
        context.dispatch(gridActions.setRowSelectionState(next));
      }
      if (changed) {
        notices.push(next);
      }
      current = next;
    };
    const source = view.sourceRows;
    const rows = source?.rows ?? NO_ROWS;
    const keyOf = source?.rowKeyGetter ?? indexKey;
    keysPruner.update({
      enabled: source !== undefined,
      rows,
      expandedKeys: current.keys,
      keyOf,
      setExpandedKeys: (keys) => {
        const pruned: RowSelectionState = { mode: current.mode, keys: new Set(keys) };
        if (current.mode === 'exclude') {
          for (const key of current.keys) {
            if (!pruned.keys.has(key)) {
              excludedTombstones.add(key);
            }
          }
          tombstoneRows = rows;
        }
        commitAligned(pruned);
      },
    });
    if (excludedTombstones.size > 0) {
      if (source === undefined || current.mode !== 'exclude') {
        excludedTombstones.clear();
        tombstoneRows = null;
      } else if (rows !== tombstoneRows) {
        tombstoneRows = rows;
        const found = new Map<GridRowKey, number>();
        findKeysIn(rows, keyOf, excludedTombstones, found);
        if (found.size > 0) {
          const keys = new Set(current.keys);
          for (const key of found.keys()) {
            keys.add(key);
            excludedTombstones.delete(key);
          }
          commitAligned({ mode: 'exclude', keys });
        }
      }
    }
  };

  return {
    update: (next) => {
      args = next;
      // 合わせ直しで変えた選択を知らせます(知らせの間は新しい選択を pendingRowSelection で見せる)。
      if (notices.length === 0) {
        return;
      }
      const queued = notices;
      notices = [];
      for (const selection of queued) {
        notifySafely(notify, next.onRowSelectionChange, selection);
      }
    },
    align,
    commitRowSelection,
    pendingRowSelection: () => pending,
    handleGutterRowSelect,
    handleGutterRowSelectDrag,
    resolveGutterRowKey,
    handleToggleSelectAllRows,
    toggleChecks,
  };
};