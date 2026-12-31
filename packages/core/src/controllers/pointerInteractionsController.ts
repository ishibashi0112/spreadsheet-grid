// 追加(非依存化 ③-17): セル / 行ヘッダー / 列ヘッダーのポインタ操作(クリック選択・ドラッグ範囲選択・
//   端 auto-scroll・タッチのタップ確定 / ダブルタップ・Shift+クリックの複数ソート)のコントローラです
//   (React 非依存。旧 hooks/useGridPointerInteractions の本体を移設)。
//   - window の pointermove / pointerup / pointercancel は最初の update で付け、dispose で外します
//     (仮想化 DOM 上のドラッグは要素直付けにしない作法。CLAUDE.md 参照)。
//   - 範囲選択ドラッグ中(dragState.type === 'selection')だけ端 auto-scroll の rAF ループを回します
//     (update で dragState の遷移を検出して開始 / 停止)。ガター行選択ドラッグは別ループ。
//   - 引数の ref(スクロール要素 / ポインタ位置 / rAF id / ダブルクリックのコールバック)は本体と共有する
//     latest-ref のため { current } の構造的型で受けます。イベントも構造的型(React 合成イベントを
//     そのまま渡せます)。
import { gridActions, type GridUiAction } from '../model/gridActions';
import type { CellCoord, GridColumn, GridSelection, GridUiState } from '../model/gridTypes.unbound';
import { nextSortEntries } from '../logic/sorting';
import { refreshEscapeClaims } from './escapeClaimController';
import { readLiveUiState } from './liveUiState';
import { isInsideNestedGridOf, isSyntheticColumnKey } from '../logic/detailRow';
import { mayHaveEditorType } from '../logic/columnEditor';
import {
  clamp,
  findLogicalIndexFromPaneOffset,
  type GridPaneLayout,
} from '../logic/geometry';
import { clientYToRowIndex, type RowMetrics } from '../logic/verticalGeometry';
import { resolveElementScale } from '../logic/elementScale';
import {
  AUTO_SCROLL_EDGE_THRESHOLD,
  clampClientYAboveFooter,
  clampClientYBelowHeader,
  computeNextScrollPosition,
  createAutoScrollGate,
  resolveTopAutoScrollStart,
  resolveScrollContentBox,
  type AutoScrollGate,
} from '../logic/autoScrollGeometry';

// タッチのタップ確定: pointerdown から pointerup までの許容移動量(px)と、ダブルタップ判定の間隔(ms)。
export const TOUCH_TAP_SLOP_PX = 10;
export const TOUCH_DOUBLE_TAP_MS = 300;

// 追加(2.12.0): 範囲の終わりを押すのを待っている間、器(.ssg-root)に付ける印。
export const RANGE_PICK_ATTRIBUTE = 'data-ssg-range-pick';

type MutableRef<V> = { current: V };
type ReadonlyRef<V> = { readonly current: V };

export type GridPointerEventLike = {
  button: number;
  pointerType: string;
  pointerId: number;
  clientX: number;
  clientY: number;
  shiftKey: boolean;
  // 追加(1.19.0 / 複数の範囲): Ctrl / ⌘ で範囲を足す(multiRangeSelection の表だけ。addsSelectionRange が読む)。
  ctrlKey?: boolean | undefined;
  metaKey?: boolean | undefined;
  // 追加(2.10.0 / タッチ操作): 最初の指か(前の指を離した合図が届かなかったのを見分ける)。
  isPrimary?: boolean | undefined;
  // 追加(2.9.0 の見直し / V4-05): 押した要素。中に置いた別のグリッドを押したときに反応しないために見ます。
  target?: EventTarget | null | undefined;
  preventDefault: () => void;
};

type PendingTouchTap = {
  pointerId: number;
  x: number;
  y: number;
  target:
    | { kind: 'cell'; cell: CellCoord }
    | { kind: 'row'; rowIndex: number }
    // 変更(1.6.0 / 列見出しの多段化): lastColIndex = 列のグループの見出し(最初の列から最後の列までを選ぶ)。
    | { kind: 'col'; colIndex: number; lastColIndex?: number };
};

export type PointerInteractionsArgs<T extends object> = {
  gridRootRef: ReadonlyRef<HTMLElement | null>;
  bodyScrollRef: ReadonlyRef<HTMLElement | null>;
  scrollContainerRef: ReadonlyRef<HTMLElement | null>;
  leftPaneScrollRef: ReadonlyRef<HTMLElement | null>;
  rightPaneScrollRef: ReadonlyRef<HTMLElement | null>;
  // 本体と共有する最新ポインタ位置 / auto-scroll の rAF id。
  pointerClientRef: MutableRef<{ x: number; y: number } | null>;
  autoScrollFrameRef: MutableRef<number | null>;
  uiState: GridUiState;
  // 追加(Solid 版 段階 0-1): イベントの時点の状態(store の getState。controllers/liveUiState)。省略は uiState。
  getUiState?: (() => GridUiState) | undefined;
  dispatch: (action: GridUiAction) => void;
  enableRangeSelection: boolean;
  enableSorting: boolean;
  orderedColumns: GridColumn<T>[];
  // 追加(段階 2 の確かめ直し S-N3): 最初のデータのセル(ラベル行と操作用の合成列を飛ばす)。アクティブセルが無いときに行番号 /
  //   列見出しを押したときのアクティブセルの列 / 行に使います(これまでは 0 で、枠が展開トグル列やラベル行に乗っていた)。
  resolveFirstDataCell?: () => CellCoord;
  filteredRowsLength: number;
  visibleColumnsLength: number;
  paneLayout: GridPaneLayout<T>;
  leftLeadingWidth: number;
  centerLeadingWidth: number;
  rightLeadingWidth: number;
  headerHeight: number;
  // 追加(合計行 3A): 下端に固定する行(合計行)の高さ。端の自動スクロールの下の帯をその上端へ寄せ、ヒットテストは
  //   合計行の上を本体の見えている最後の行として扱います。既定 0(従来どおり)。
  footerHeight?: number;
  // 追加(1.1.0 / 固定行): 上端に固定する高さ(列見出し + 上の固定行)。上の固定行があるときだけ渡します(既定 0 = 従来どおり)。
  //   ヒットテストは固定行の上を本体の見えている最初の行として扱い、上の自動スクロールの帯を本体の行が見え始める位置まで広げます。
  stickyTopHeight?: number;
  rowMetrics: RowMetrics;
  verticalScaleFactor: number;
  setHoveredRowIndex: (value: number | null) => void;
  setHoveredColumnIndex: (value: number | null) => void;
  enableRowHover: boolean;
  enableColumnHeaderHover: boolean;
  // 追加(motion-5 / M-6): 本体セルのホバーで列もホバー扱いにする(hoverHighlight='cross')。既定 false(ヘッダー
  //   3 ペインが列をまたぐたびに再レンダーされるため、クロスヘアのときだけ)。
  enableColumnHover?: boolean;
  enableRowSelection: boolean;
  onGutterRowSelect: (viewIndex: number, opts: { shiftKey: boolean }) => void;
  onGutterRowSelectDrag: (viewIndex: number) => void;
  // 追加(2.12.0 / WCAG 2.5.2): その行のキー。行のチェックは離したときに変えるので、押している間に行が動いて別の行になっていたら
  //   何もしません。省略は比べません。
  resolveGutterRowKey?: ((viewIndex: number) => unknown) | undefined;
  // 変更(G-1): ダブルクリック元のイベント(mouse = dblclick / touch = ダブルタップを離した pointerup)も渡します
  //   (onCellDoubleClick の params.event)。
  onCellDoubleClickRef: ReadonlyRef<(cell: CellCoord, event: MouseEvent) => void>;
  // 追加(1.4.1 / 2026-11-09 実アプリの総点検 AP-11): セル・行番号・列見出しを押してフォーカスをルートへ移した直後に呼びます
  //   (core editController の endEditLeftOpen。開いたままの custom エディタの編集を終える)。省略は何もしない。
  endEditLeftOpen?: (() => void) | undefined;
  // 追加(1.19.0 / 複数の範囲): 押したイベントが範囲を足す操作か(Windows / Linux は Ctrl、Mac は ⌘)。multiRangeSelection の表だけ
  //   渡します(無い = 範囲は 1 つ = 今までどおり)。渡したときは Shift で広げても足した範囲を残します。
  addsSelectionRange?: ((event: GridPointerEventLike) => 'add' | 'menu' | undefined) | undefined;
};

export type PointerInteractionsController<T extends object> = {
  update: (args: PointerInteractionsArgs<T>) => void;
  // 追加(フィルハンドル 1A): クライアント座標 → セル座標(3 ペインのヒットテスト。表が空なら null)。
  getCellCoordFromClientPoint: (clientX: number, clientY: number) => CellCoord | null;
  // 表の中でポインタが動いた(シェルが捕捉で受ける)。範囲のつまみを引いている間は、引いている指だけを見ます。
  handleGridPointerMove: (event: GridPointerEventLike) => void;
  handleCellPointerDown: (cell: CellCoord, event: GridPointerEventLike) => void;
  handleCellDoubleClick: (cell: CellCoord, event: MouseEvent) => void;
  handleCellPointerEnter: (cell: CellCoord, event: GridPointerEventLike) => void;
  handleNativeDragStart: (event: { preventDefault: () => void }) => void;
  handleRowHeaderPointerDown: (rowIndex: number, event: GridPointerEventLike) => void;
  handleRowHeaderPointerEnter: (rowIndex: number, event: GridPointerEventLike) => void;
  handleColumnHeaderPointerDown: (colIndex: number, event: GridPointerEventLike) => void;
  handleColumnHeaderPointerEnter: (colIndex: number, event: GridPointerEventLike) => void;
  // 追加(1.6.0 / 列見出しの多段化): 列のグループの見出し(中の列 firstCol〜lastCol を選ぶ。Shift で今の列の選択から広げる)。
  handleColumnGroupHeaderPointerDown: (firstCol: number, lastCol: number, event: GridPointerEventLike) => void;
  // 追加(タッチの操作 touch): 範囲のつまみ(controllers/touchController)からのドラッグを始めます。anchor = 引いていないほうの角
  //   (アクティブセルになる)、focus = 引いている角。offset = 指の位置から「つまみが指している点」を引いた差で、当たり判定からだけ
  //   引きます(端の自動スクロールの判定は指の位置のまま)。始めた後の移動と終わりは、ほかの範囲のドラッグと同じ window のリスナー。
  startHandleDrag: (drag: SelectionHandleDrag) => void;
  // 追加(タッチの操作 touch): 控えているタップを捨てます(長押しが効いたとき。離しても選び直さない)。
  cancelPendingTouchTap: () => void;
  // 追加(2.10.0 / タッチ操作): 表を最後に押したのが指か。
  wasTouched: () => boolean;
  // 追加(2.12.0 / WCAG 2.5.7): 次に押したセル(行番号・列見出し)まで選びます(引かずに範囲を選ぶ。右クリックの
  //   「ここから範囲を選ぶ」)。押すか、選択が動くか、編集を始めると終わります。
  startRangePick: () => void;
  // 待っていたらやめて true(Escape)。
  cancelRangePick: () => boolean;
  // 待っているか(その間の Escape はこの表が使う)。
  isPickingRange: () => boolean;
  // この click が、範囲の終わりを押したものか(チェックボックスの列の値を変えない)。detail が 0 の click(支援技術)は違います。
  isRangeEndClick: (event: { detail: number }) => boolean;
  dispose: () => void;
};

export type SelectionHandleDrag = {
  pointerId: number;
  anchor: CellCoord;
  focus: CellCoord;
  clientX: number;
  clientY: number;
  offsetX: number;
  offsetY: number;
};

export const createPointerInteractionsController = <T extends object,>(): PointerInteractionsController<T> => {
  let args: PointerInteractionsArgs<T> | null = null;
  let listenersAttached = false;
  let rowSelectionDragging = false;
  let pendingTouchTap: PendingTouchTap | null = null;
  // 追加(2.12.0 / WCAG 2.5.2): 押しただけではまだ効かせない操作(行のチェックと、見出しの Shift+クリックの並べ替え)。同じ所で
  //   離したら効かせ、ほかへ外して離したら何もしません(押し間違えたときにやめられる)。
  let pendingPress: { pointerId: number; zone: Element | null; commit: () => void; rowIndex: number | null } | null = null;
  // 追加(2.12.0 / WCAG 2.5.7): 範囲の終わりを押すのを待っている間の、始めたときの選択(待っていなければ undefined)。選択が
  //   別のものに変わったか、表の外を押したら待つのを終えます。待っている間は器に印を付けます(style.css がポインタの形を変える)。
  let rangePickSelection: GridSelection | undefined;
  let stopWatchingOutsidePress: (() => void) | null = null;
  // 最後に押したのが範囲の終わりだったか(その click でチェックボックスの値を変えないため)。
  let pressedRangeEnd = false;
  const endRangePick = (): void => {
    if (rangePickSelection !== undefined) {
      rangePickSelection = undefined;
      stopWatchingOutsidePress?.();
      stopWatchingOutsidePress = null;
      args?.gridRootRef.current?.removeAttribute(RANGE_PICK_ATTRIBUTE);
      refreshEscapeClaims();
    }
  };
  const isPickingRange = (): boolean => {
    if (args === null || rangePickSelection === undefined) {
      return false;
    }
    const { selection, editingCell } = readLiveUiState(args);
    return selection === rangePickSelection && editingCell === null;
  };
  // 押したときに 1 回だけ読む(待っていたら終えて true)。
  const takeRangePick = (): boolean => {
    pressedRangeEnd = isPickingRange();
    endRangePick();
    return pressedRangeEnd;
  };
  let lastTouchTap: { cell: CellCoord; time: number } | null = null;
  let lastPointerType = 'mouse';
  let gutterAutoScrollFrame: number | null = null;
  // 変更(2.10.0): 自動スクロールは、引いた向きにだけ始めます(logic/autoScrollGeometry の createAutoScrollGate)。
  let autoScrollGate: AutoScrollGate | null = null;
  let selectionAutoScrollActive = false;
  // 追加(touch): 範囲のつまみを引いている間の指と、つまみが指している点とのずれ(ほかの指の移動 / 離すは見ない)。
  let handleDrag: { pointerId: number; offsetX: number; offsetY: number } | null = null;

  // 変更(Solid 版 段階 0-1): 状態はイベントの時点の store から読みます(getUiState が無いときは update で受けた値)。
  const dragState = () => (args === null ? null : readLiveUiState(args).dragState ?? null);
  // 追加(1.0.1 / AP-29): 列幅のドラッグの倍率(ドラッグの始めの dragState ごとに 1 回測る。pointermove ごとにレイアウトを読まない)。
  let resizeScale: { drag: object; x: number } | null = null;

  // 追加(合計行 3A): 合計行の上のポインタは、本体の見えている最後の位置として扱います(合計行が無ければそのまま)。
  //   変更(1.1.0 / 固定行): 上の固定行の上のポインタは、本体の見えている最初の位置として扱います(固定行が無ければそのまま)。
  const clampFooterClientY = (clientY: number): number => {
    const footerHeight = args?.footerHeight ?? 0;
    const stickyTopHeight = args?.stickyTopHeight ?? 0;
    const scrollElement = args?.scrollContainerRef.current ?? null;
    if ((footerHeight <= 0 && stickyTopHeight <= 0) || !scrollElement) {
      return clientY;
    }
    const rect = scrollElement.getBoundingClientRect();
    // 変更(1.0.1 / AP-29): 祖先の transform: scale() の中では、レイアウトの px を画面の px へ直して比べます。
    const scale = resolveElementScale(scrollElement, rect);
    return clampClientYBelowHeader(
      clampClientYAboveFooter(
        clientY,
        rect.top + (scrollElement.clientTop + scrollElement.clientHeight) * scale.y,
        footerHeight * scale.y,
      ),
      rect.top + scrollElement.clientTop * scale.y,
      stickyTopHeight * scale.y,
    );
  };

  // クライアント座標 → セル座標(3 ペインのヒットテスト。行は縦ジオメトリへ委譲)。
  const getCellCoordFromClientPoint = (clientX: number, clientY: number): CellCoord | null => {
    if (args === null) {
      return null;
    }
    const {
      bodyScrollRef,
      scrollContainerRef,
      leftPaneScrollRef,
      rightPaneScrollRef,
      filteredRowsLength,
      visibleColumnsLength,
      paneLayout,
      leftLeadingWidth,
      centerLeadingWidth,
      rightLeadingWidth,
      headerHeight,
      rowMetrics,
      verticalScaleFactor,
    } = args;
    const centerEl = bodyScrollRef.current;
    if (!centerEl || filteredRowsLength === 0 || visibleColumnsLength === 0) {
      return null;
    }
    const centerRect = centerEl.getBoundingClientRect();
    // 追加(1.0.1 / 2026-11-09 実アプリの総点検 AP-29): 祖先の transform: scale() の倍率で、画面の px をレイアウトの px へ戻す
    //   (ペインの中の位置は倍率で縮んでいるため。倍率 1 のときは今までどおり)。
    const scale = resolveElementScale(centerEl, centerRect);
    const y = centerEl.scrollTop + (clampFooterClientY(clientY) - centerRect.top) / scale.y - headerHeight;
    const row = clientYToRowIndex(
      y,
      scrollContainerRef.current?.scrollTop ?? 0,
      verticalScaleFactor,
      rowMetrics,
    );

    let col: number | null = null;
    const leftEl = leftPaneScrollRef.current;
    if (col === null && leftEl && paneLayout.left.entries.length > 0) {
      const leftRect = leftEl.getBoundingClientRect();
      if (clientX < leftRect.right) {
        const localX = (clientX - leftRect.left) / scale.x - leftLeadingWidth;
        col = findLogicalIndexFromPaneOffset(paneLayout.left, localX);
      }
    }
    const rightEl = rightPaneScrollRef.current;
    if (col === null && rightEl && paneLayout.right.entries.length > 0) {
      const rightRect = rightEl.getBoundingClientRect();
      if (clientX >= rightRect.left) {
        const localX = (clientX - rightRect.left) / scale.x - rightLeadingWidth;
        col = findLogicalIndexFromPaneOffset(paneLayout.right, localX);
      }
    }
    if (col === null && paneLayout.center.entries.length > 0) {
      // 変更(段階 2 DU-22): 行ヘッダーだけの左ペインの上は、その右端(見えている先頭の列)として扱います(横にスクロール
      //   した表で、行ヘッダーの下に隠れた列を拾わない)。左ペインは sticky; left: 0 なので右端は左端 + 行ヘッダーの幅。
      const visibleClientX =
        leftEl && paneLayout.left.entries.length === 0
          ? Math.max(clientX, leftEl.getBoundingClientRect().left + leftLeadingWidth * scale.x)
          : clientX;
      const localX = centerEl.scrollLeft + (visibleClientX - centerRect.left) / scale.x - centerLeadingWidth;
      col = findLogicalIndexFromPaneOffset(paneLayout.center, Math.max(localX, 0));
    }
    if (col === null) {
      return null;
    }
    return { row, col: clamp(col, 0, visibleColumnsLength - 1) };
  };

  // 追加(1.6.0 のレビュー): 列のグループの見出しを押して始めた列の選択(押したまま動かしても、グループの列は選んだままにする。
  //   これまでは動かすとポインタの下の 1 列まで縮んでいた)。lo..hi = グループの列、fixedAnchor = Shift で広げたときの起点
  //   (null = グループだけを選んだ = 起点はグループの外へ出た側と反対の端)。マウスで押したときだけ。
  let columnGroupSpan: { lo: number; hi: number; anchor: number; fixedAnchor: number | null } | null = null;
  // 追加(1.6.0 の実アプリの点検 G1-02): 最後に見出しを押して(Shift なしで)選んだグループの列。Shift で広げるとき、今の列の
  //   選択がこのグループを含み起点がその中にあれば、起点をこのグループ丸ごとにします。
  let columnGroupAnchorBlock: { lo: number; hi: number } | null = null;

  const updateColumnSelectionTo = (col: number) => {
    if (args === null) {
      return;
    }
    const span = columnGroupSpan;
    if (span === null) {
      args.dispatch(gridActions.updateColumnSelection(col));
      return;
    }
    const inGroup = col >= span.lo && col <= span.hi;
    if (span.fixedAnchor !== null) {
      const anchor = span.fixedAnchor;
      const farEnd = Math.abs(span.hi - anchor) >= Math.abs(span.lo - anchor) ? span.hi : span.lo;
      args.dispatch(gridActions.updateColumnSelection(inGroup ? farEnd : col));
      return;
    }
    // グループの外へ出たら、出た側と反対の端を起点にしてグループを含めたまま広げます(中へ戻ればグループだけ)。
    const anchor = col < span.lo ? span.hi : span.lo;
    if (anchor !== span.anchor) {
      span.anchor = anchor;
      args.dispatch(gridActions.startColumnSelection(anchor, args.resolveFirstDataCell?.().row));
    }
    args.dispatch(gridActions.updateColumnSelection(col < span.lo ? col : Math.max(span.hi, col)));
  };

  const updateSelectionFromPointer = (clientX: number, clientY: number) => {
    const current = dragState();
    if (args === null || !current || current.type !== 'selection') {
      return;
    }
    const cell = getCellCoordFromClientPoint(
      clientX - (handleDrag?.offsetX ?? 0),
      clientY - (handleDrag?.offsetY ?? 0),
    );
    if (!cell) {
      return;
    }
    if (current.selectionKind === 'cell') {
      args.dispatch(gridActions.updateSelection(cell));
      return;
    }
    if (current.selectionKind === 'row') {
      args.dispatch(gridActions.updateRowSelection(cell.row));
      return;
    }
    if (current.selectionKind === 'col') {
      updateColumnSelectionTo(cell.col);
    }
  };

  // タッチのタップ確定(pointerup 時)。同一セルの連続タップはダブルクリック相当。
  const commitTouchTap = (pending: PendingTouchTap, event: PointerEvent) => {
    const time = event.timeStamp;
    if (args === null) {
      return;
    }
    const {
      gridRootRef,
      dispatch,
      enableRangeSelection,
      enableRowSelection,
      onGutterRowSelect,
      onCellDoubleClickRef,
      resolveFirstDataCell,
    } = args;
    gridRootRef.current?.focus({ preventScroll: true });
    // 追加(1.4.1 / AP-11): タップでも、開いたままの custom エディタの編集を終えます(マウスの beginPointerDown と同じ)。
    args.endEditLeftOpen?.();
    const { target } = pending;
    if (target.kind === 'cell') {
      const last = lastTouchTap;
      if (
        last &&
        last.cell.row === target.cell.row &&
        last.cell.col === target.cell.col &&
        time - last.time < TOUCH_DOUBLE_TAP_MS
      ) {
        lastTouchTap = null;
        onCellDoubleClickRef.current(target.cell, event);
        return;
      }
      lastTouchTap = { cell: target.cell, time };
      if (takeRangePick() && enableRangeSelection) {
        extendToCell(target.cell);
        dispatch(gridActions.endSelection());
        return;
      }
      dispatch(gridActions.activateCell(target.cell));
      if (enableRangeSelection) {
        dispatch(gridActions.startSelection(target.cell));
        dispatch(gridActions.endSelection());
      } else {
        dispatch(gridActions.clearSelection());
      }
      return;
    }
    lastTouchTap = null;
    const picked = takeRangePick();
    if (target.kind === 'row') {
      if (enableRowSelection) {
        onGutterRowSelect(target.rowIndex, { shiftKey: picked });
        return;
      }
      if (picked && extendToRow(target.rowIndex)) {
        dispatch(gridActions.endSelection());
        return;
      }
      dispatch(gridActions.startRowSelection(target.rowIndex, resolveFirstDataCell?.().col));
      dispatch(gridActions.endSelection());
      return;
    }
    if (picked && extendToColumn(target.lastColIndex ?? target.colIndex)) {
      dispatch(gridActions.endSelection());
      return;
    }
    dispatch(gridActions.startColumnSelection(target.colIndex, resolveFirstDataCell?.().row));
    if (target.lastColIndex !== undefined) {
      dispatch(gridActions.updateColumnSelection(target.lastColIndex));
    }
    dispatch(gridActions.endSelection());
  };

  const endAllDrags = () => {
    if (args === null) {
      return;
    }
    rowSelectionDragging = false;
    columnGroupSpan = null;
    handleDrag = null;
    pendingPress = null;
    args.dispatch(gridActions.endSelection());
    args.dispatch(gridActions.endColumnResize());
  };
  // 範囲のつまみを引いている指とは別の指のイベントか。別の指が primary(最初の指)なら、引いていた指はもう離れています(指を離した
  //   合図が届かないことがある)ので、引くのを終えます。
  const isOtherPointerOfHandleDrag = (
    event: Pick<GridPointerEventLike, 'pointerId' | 'pointerType' | 'isPrimary'>,
  ): boolean => {
    if (handleDrag === null || event.pointerId === handleDrag.pointerId) {
      return false;
    }
    if (event.pointerType === 'touch' && event.isPrimary === true) {
      endAllDrags();
      return false;
    }
    return true;
  };

  const handleWindowPointerMove = (event: PointerEvent) => {
    if (args === null || isOtherPointerOfHandleDrag(event)) {
      return;
    }
    args.pointerClientRef.current = { x: event.clientX, y: event.clientY };
    if (handleDrag !== null) {
      updateSelectionFromPointer(event.clientX, event.clientY);
      return;
    }
    const drag = dragState();
    if (drag?.type === 'columnResize') {
      // 変更(1.0.1 / AP-29): 祖先の transform: scale() の中では、動かした量(画面の px)を倍率で割って列幅(レイアウトの px)に
      //   します(倍率 0.8 では 100px 引いても 80px しか広がらなかった)。倍率はドラッグの始めに 1 回だけ測ります。
      if (resizeScale === null || resizeScale.drag !== drag) {
        resizeScale = { drag, x: resolveElementScale(args.scrollContainerRef.current).x };
      }
      const clientX =
        resizeScale.x === 1 ? event.clientX : drag.startX + (event.clientX - drag.startX) / resizeScale.x;
      args.dispatch(gridActions.updateColumnResize(clientX));
    }
  };
  // 離した要素が分からない(テストで window に送ったイベントなど)ときは、同じ所で離したことにします。
  const isInsidePressZone = (zone: Element | null, event: PointerEvent): boolean => {
    const path = event.composedPath();
    return zone === null || !(path[0] instanceof Element) || path.includes(zone);
  };
  const pressZoneOf = (event: GridPointerEventLike): Element | null =>
    event.target instanceof Element ? event.target.closest('.ssg-row-header-cell, .ssg-header-cell') : null;
  // 行のチェックを引いてほかの行へ移ったら、押した行のチェックをそこで効かせてから広げます。
  const dragGutterRowSelection = (rowIndex: number) => {
    const press = pendingPress;
    if (press !== null) {
      if (press.rowIndex === rowIndex) {
        return;
      }
      pendingPress = null;
      press.commit();
    }
    args?.onGutterRowSelectDrag(rowIndex);
  };
  const handleWindowPointerUp = (event: PointerEvent) => {
    if (isOtherPointerOfHandleDrag(event)) {
      return;
    }
    const pending = pendingTouchTap;
    if (pending) {
      pendingTouchTap = null;
      if (
        event.pointerId === pending.pointerId &&
        Math.abs(event.clientX - pending.x) < TOUCH_TAP_SLOP_PX &&
        Math.abs(event.clientY - pending.y) < TOUCH_TAP_SLOP_PX
      ) {
        commitTouchTap(pending, event);
      }
    }
    const press = pendingPress;
    pendingPress = null;
    if (press !== null && press.pointerId === event.pointerId && isInsidePressZone(press.zone, event)) {
      press.commit();
    }
    endAllDrags();
  };
  const handleWindowPointerCancel = (event: PointerEvent) => {
    if (isOtherPointerOfHandleDrag(event)) {
      return;
    }
    pendingTouchTap = null;
    endAllDrags();
  };

  // 範囲のつまみを引いている間にほかのアプリへ移ったら、そこで終えます(戻ったあとに自動スクロールが続かないように)。
  const handleWindowBlur = () => {
    if (handleDrag !== null) {
      endAllDrags();
    }
  };

  const attachListeners = () => {
    if (listenersAttached) {
      return;
    }
    listenersAttached = true;
    window.addEventListener('pointermove', handleWindowPointerMove);
    window.addEventListener('pointerup', handleWindowPointerUp);
    window.addEventListener('pointercancel', handleWindowPointerCancel);
    window.addEventListener('blur', handleWindowBlur);
  };
  const detachListeners = () => {
    if (!listenersAttached) {
      return;
    }
    listenersAttached = false;
    window.removeEventListener('pointermove', handleWindowPointerMove);
    window.removeEventListener('pointerup', handleWindowPointerUp);
    window.removeEventListener('pointercancel', handleWindowPointerCancel);
    window.removeEventListener('blur', handleWindowBlur);
  };

  // 範囲選択ドラッグ中の端 auto-scroll(rAF ループ。押下位置から一定距離動くまで armed しない)。
  const stopSelectionAutoScroll = () => {
    selectionAutoScrollActive = false;
    if (args !== null && args.autoScrollFrameRef.current !== null) {
      cancelAnimationFrame(args.autoScrollFrameRef.current);
      args.autoScrollFrameRef.current = null;
    }
  };
  const selectionAutoScrollTick = () => {
    if (args === null || !selectionAutoScrollActive) {
      return;
    }
    const { scrollContainerRef, pointerClientRef, autoScrollFrameRef } = args;
    const scrollElement = scrollContainerRef.current;
    const pointer = pointerClientRef.current;
    if (!scrollElement || !pointer) {
      autoScrollFrameRef.current = requestAnimationFrame(selectionAutoScrollTick);
      return;
    }
    autoScrollGate ??= createAutoScrollGate(pointer);
    const rect = scrollElement.getBoundingClientRect();
    const scale = resolveElementScale(scrollElement, rect);
    const contentBox = resolveScrollContentBox({
      rectLeft: rect.left,
      rectTop: rect.top,
      clientLeft: scrollElement.clientLeft,
      clientTop: scrollElement.clientTop,
      clientWidth: scrollElement.clientWidth,
      clientHeight: scrollElement.clientHeight,
      scale,
    });
    const current = dragState();
    const isColumnSelection = current?.type === 'selection' && current.selectionKind === 'col';
    const isRowSelection = current?.type === 'selection' && current.selectionKind === 'row';
    // 変更(合計行 3A): 下の帯は合計行の上端から(既定 footerHeight 0 = 従来どおり)。
    //   変更(1.1.0 / 固定行): 上の固定行があるときは、上の帯を本体の行が見え始める位置まで広げます。
    const direction = autoScrollGate.resolve(pointer, {
      x: isRowSelection ? null : { start: contentBox.left, end: contentBox.right },
      y: isColumnSelection
        ? null
        : {
            start: resolveTopAutoScrollStart(contentBox.top, (args.stickyTopHeight ?? 0) * scale.y, AUTO_SCROLL_EDGE_THRESHOLD),
            end: contentBox.bottom - (args.footerHeight ?? 0),
          },
    });
    const nextScrollTop = computeNextScrollPosition(
      scrollElement.scrollTop,
      direction.y,
      autoScrollGate.step(),
      scrollElement.scrollHeight - scrollElement.clientHeight,
    );
    const nextScrollLeft = computeNextScrollPosition(
      scrollElement.scrollLeft,
      direction.x,
      autoScrollGate.step(),
      scrollElement.scrollWidth - scrollElement.clientWidth,
    );
    if (nextScrollTop !== scrollElement.scrollTop || nextScrollLeft !== scrollElement.scrollLeft) {
      scrollElement.scrollTo({ top: nextScrollTop, left: nextScrollLeft, behavior: 'auto' });
      updateSelectionFromPointer(pointer.x, pointer.y);
    }
    autoScrollFrameRef.current = requestAnimationFrame(selectionAutoScrollTick);
  };
  const syncSelectionAutoScroll = () => {
    const active = dragState()?.type === 'selection';
    if (active && !selectionAutoScrollActive) {
      selectionAutoScrollActive = true;
      if (args !== null) {
        args.autoScrollFrameRef.current = requestAnimationFrame(selectionAutoScrollTick);
      }
    } else if (!active && selectionAutoScrollActive) {
      stopSelectionAutoScroll();
    }
  };

  // ガター行選択ドラッグ中の縦 auto-scroll(別ループ。行選択ドラッグが終わると自己停止)。
  const startGutterRowSelectionAutoScroll = () => {
    if (gutterAutoScrollFrame !== null) {
      return;
    }
    const tick = () => {
      if (!rowSelectionDragging || args === null) {
        gutterAutoScrollFrame = null;
        return;
      }
      const { scrollContainerRef, pointerClientRef } = args;
      const scrollElement = scrollContainerRef.current;
      const pointer = pointerClientRef.current;
      if (!scrollElement || !pointer) {
        gutterAutoScrollFrame = requestAnimationFrame(tick);
        return;
      }
      autoScrollGate ??= createAutoScrollGate(pointer);
      const rect = scrollElement.getBoundingClientRect();
      const scale = resolveElementScale(scrollElement, rect);
      const contentBox = resolveScrollContentBox({
        rectLeft: rect.left,
        rectTop: rect.top,
        clientLeft: scrollElement.clientLeft,
        clientTop: scrollElement.clientTop,
        clientWidth: scrollElement.clientWidth,
        clientHeight: scrollElement.clientHeight,
        scale,
      });
      const direction = autoScrollGate.resolve(pointer, {
        x: null,
        y: {
          start: resolveTopAutoScrollStart(contentBox.top, (args.stickyTopHeight ?? 0) * scale.y, AUTO_SCROLL_EDGE_THRESHOLD),
          end: contentBox.bottom - (args.footerHeight ?? 0),
        },
      });
      const nextScrollTop = computeNextScrollPosition(
        scrollElement.scrollTop,
        direction.y,
        autoScrollGate.step(),
        scrollElement.scrollHeight - scrollElement.clientHeight,
      );
      if (nextScrollTop !== scrollElement.scrollTop) {
        scrollElement.scrollTo({ top: nextScrollTop, left: scrollElement.scrollLeft, behavior: 'auto' });
        const cell = getCellCoordFromClientPoint(pointer.x, pointer.y);
        if (cell) {
          dragGutterRowSelection(cell.row);
        }
      }
      gutterAutoScrollFrame = requestAnimationFrame(tick);
    };
    gutterAutoScrollFrame = requestAnimationFrame(tick);
  };

  // pointerdown 共通の前処理(主ボタンのみ / タッチはタップ保留 / フォーカスとポインタ位置の記録)。
  //   戻り値 false = 以降の処理を行わない。
  const beginPointerDown = (event: GridPointerEventLike, target: PendingTouchTap['target']): boolean => {
    // 追加(2.9.0 の見直し / V4-05): セルや展開行の中に置いた別のグリッドを押したときは何もしません(外側の表がフォーカスを
    //   取り、続けて打った文字が外側のセルへ入っていた)。
    const root = args?.gridRootRef.current ?? null;
    if (root !== null && isInsideNestedGridOf(root, event.target ?? null)) {
      return false;
    }
    event.preventDefault();
    // 追加(touch): 範囲のつまみを引いている間に、ほかの指(マウス)で押しても選択を変えません。
    if (isOtherPointerOfHandleDrag(event)) {
      return false;
    }
    if (handleDrag !== null) {
      endAllDrags();
    }
    // 追加(1.19.0 / 複数の範囲): Mac の Ctrl + クリック('menu')は右クリックと同じく選択を変えません(範囲を足せる表だけ。
    //   足した範囲を外してからメニューが開くと、メニューの操作が押したセルだけに効いていた)。
    if (args === null || event.button !== 0 || args.addsSelectionRange?.(event) === 'menu') {
      return false;
    }
    // 追加(1.4.1 / AP-11 のレビュー): custom エディタで編集中のセルそのもの(エディタの中身が覆わない余白)を押したときは
    //   何もしません(フォーカスもエディタに残す。押しただけで編集を終えて打ちかけを捨てない)。
    // 変更(1.11.0 / 行ごとのエディタ): editorForRow のある列も同じにします(組み込みのエディタは入力欄がセルを覆うので、セルそのものを
    //   押せるのは custom エディタのときだけ)。
    const editing = readLiveUiState(args).editingCell;
    if (
      target.kind === 'cell' &&
      editing !== null &&
      editing.row === target.cell.row &&
      editing.col === target.cell.col &&
      mayHaveEditorType(args.orderedColumns[editing.col] ?? {}, 'custom')
    ) {
      return false;
    }
    lastPointerType = event.pointerType;
    if (event.pointerType === 'touch') {
      pendingTouchTap = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, target };
      return false;
    }
    columnGroupSpan = null;
    args.gridRootRef.current?.focus({ preventScroll: true });
    // 追加(1.4.1 / AP-11): フォーカスを移した(エディタの blur の確定は済んだ)後も custom エディタが開いていれば終えます。
    args.endEditLeftOpen?.();
    args.pointerClientRef.current = { x: event.clientX, y: event.clientY };
    autoScrollGate = createAutoScrollGate({ x: event.clientX, y: event.clientY });
    return true;
  };

  // 追加(1.19.0 / 複数の範囲): 範囲を足すか('add')・Shift で最後の範囲を広げるときに足した範囲を残すか('keep')。範囲を足せない表
  //   (addsSelectionRange が無い)では undefined = 今までどおり。
  const addsRange = (event: GridPointerEventLike): 'add' | undefined =>
    args?.addsSelectionRange?.(event) === 'add' ? 'add' : undefined;
  const keepsRanges = (): 'keep' | undefined => (args?.addsSelectionRange ? 'keep' : undefined);

  // 今の選択の起点(無ければアクティブセル)から、押したセル / 行 / 列までを選びます(Shift+クリックと、2.12.0 の「ここから範囲を
  //   選ぶ」)。起点が無ければ false。
  const extendToCell = (cell: CellCoord): boolean => {
    if (args === null) {
      return false;
    }
    const { selection, activeCell } = readLiveUiState(args);
    const anchor = selection?.type === 'cell' ? selection.range.start : activeCell;
    if (!anchor) {
      return false;
    }
    args.dispatch(gridActions.startSelection(anchor, keepsRanges()));
    args.dispatch(gridActions.updateSelection(cell));
    return true;
  };
  const extendToRow = (rowIndex: number): boolean => {
    if (args === null) {
      return false;
    }
    const { selection, activeCell } = readLiveUiState(args);
    const anchorRow = selection?.type === 'row' ? selection.startRow : activeCell?.row;
    if (anchorRow === undefined) {
      return false;
    }
    args.dispatch(gridActions.startRowSelection(anchorRow, args.resolveFirstDataCell?.().col, keepsRanges()));
    args.dispatch(gridActions.updateRowSelection(rowIndex));
    return true;
  };
  const extendToColumn = (colIndex: number): boolean => {
    if (args === null) {
      return false;
    }
    const { selection, activeCell } = readLiveUiState(args);
    const anchorCol = selection?.type === 'col' ? selection.startCol : activeCell?.col;
    if (anchorCol === undefined) {
      return false;
    }
    args.dispatch(gridActions.startColumnSelection(anchorCol, args.resolveFirstDataCell?.().row, keepsRanges()));
    args.dispatch(gridActions.updateColumnSelection(colIndex));
    return true;
  };

  const handleCellPointerDown = (cell: CellCoord, event: GridPointerEventLike) => {
    if (!beginPointerDown(event, { kind: 'cell', cell }) || args === null) {
      return;
    }
    // 追加(dogfood DU-15): Shift+クリックは、今の範囲の起点(無ければアクティブセル)から押したセルまでを選びます
    //   (起点からそのセルまでドラッグしたのと同じ。そのまま動かせば範囲が広がる。Shift+矢印と同じ起点)。
    //   これまでは Shift を見ず、押したセルだけの選択になっていました。
    const picked = takeRangePick();
    if ((picked || event.shiftKey) && args.enableRangeSelection && extendToCell(cell)) {
      return;
    }
    args.dispatch(gridActions.activateCell(cell));
    if (args.enableRangeSelection) {
      args.dispatch(gridActions.startSelection(cell, addsRange(event)));
    } else {
      // 修正(2.8.1 / 総点検 A2-1): 範囲の選択の無い表でも、Ctrl+A・行番号・列見出し・Shift+矢印では範囲ができます。押したセルへ
      //   移っても残っていて、Delete が見えていない範囲ごと消していたので外します。
      args.dispatch(gridActions.clearSelection());
    }
  };

  const handleCellPointerEnter = (cell: CellCoord, event: GridPointerEventLike) => {
    if (args === null) {
      return;
    }
    if (args.enableRowHover) {
      args.setHoveredRowIndex(cell.row);
    }
    // 追加(motion-5 / M-6): クロスヘアでは本体セルの列もホバー列にする(列ヘッダー / 列の帯の描画元)。
    if (args.enableColumnHover) {
      args.setHoveredColumnIndex(cell.col);
    }
    // 範囲のつまみを引いている間は、別の指が触れたセルへ広げません(引いている指の位置は window の pointermove で読む)。
    if (!args.enableRangeSelection || handleDrag !== null) {
      return;
    }
    const current = dragState();
    if (current?.type !== 'selection' || current.selectionKind !== 'cell') {
      return;
    }
    args.pointerClientRef.current = { x: event.clientX, y: event.clientY };
    args.dispatch(gridActions.updateSelection(cell));
  };

  const handleRowHeaderPointerDown = (rowIndex: number, event: GridPointerEventLike) => {
    if (!beginPointerDown(event, { kind: 'row', rowIndex }) || args === null) {
      return;
    }
    if (args.enableRowSelection) {
      rowSelectionDragging = true;
      const shiftKey = takeRangePick() || event.shiftKey;
      const rowKey = args.resolveGutterRowKey?.(rowIndex);
      pendingPress = {
        pointerId: event.pointerId,
        zone: pressZoneOf(event),
        rowIndex,
        commit: () => {
          if (args !== null && Object.is(args.resolveGutterRowKey?.(rowIndex), rowKey)) {
            args.onGutterRowSelect(rowIndex, { shiftKey });
          }
        },
      };
      startGutterRowSelectionAutoScroll();
      return;
    }
    // 追加(段階 2 の確かめ直し): Shift+クリックは、今の行の範囲の起点(無ければアクティブセルの行)から押した行までを選びます
    //   (起点からドラッグしたのと同じ。セルの Shift+クリック = DU-15 と同じ考え方)。これまでは押した行だけでした。
    const picked = takeRangePick();
    if ((picked || event.shiftKey) && extendToRow(rowIndex)) {
      return;
    }
    args.dispatch(
      gridActions.startRowSelection(rowIndex, args.resolveFirstDataCell?.().col, event.shiftKey ? undefined : addsRange(event)),
    );
  };

  const handleRowHeaderPointerEnter = (rowIndex: number, event: GridPointerEventLike) => {
    if (args === null) {
      return;
    }
    if (args.enableRowHover) {
      args.setHoveredRowIndex(rowIndex);
    }
    if (rowSelectionDragging) {
      args.pointerClientRef.current = { x: event.clientX, y: event.clientY };
      dragGutterRowSelection(rowIndex);
      return;
    }
    const current = dragState();
    if (current?.type !== 'selection' || current.selectionKind !== 'row') {
      return;
    }
    args.pointerClientRef.current = { x: event.clientX, y: event.clientY };
    args.dispatch(gridActions.updateRowSelection(rowIndex));
  };

  const toggleSortLevel = (columnKey: string) => {
    if (args === null) {
      return;
    }
    const current = readLiveUiState(args).sort;
    const existingDir = current.find((entry) => entry.columnKey === columnKey)?.direction;
    const next = nextSortEntries(current, columnKey, existingDir ? 'desc' : 'asc', true);
    args.dispatch(next.length === 0 ? gridActions.clearSort() : gridActions.setSort(next));
  };

  const handleColumnHeaderPointerDown = (colIndex: number, event: GridPointerEventLike) => {
    if (!beginPointerDown(event, { kind: 'col', colIndex }) || args === null) {
      return;
    }
    if (takeRangePick() && extendToColumn(colIndex)) {
      return;
    }
    // Shift+クリックは複数ソートのトグル(合成列は対象外)。
    if (event.shiftKey && args.enableSorting) {
      const column = args.orderedColumns[colIndex];
      if (column && !isSyntheticColumnKey(column.key)) {
        pendingPress = {
          pointerId: event.pointerId,
          zone: pressZoneOf(event),
          rowIndex: null,
          commit: () => toggleSortLevel(column.key),
        };
      }
      return;
    }
    // 変更(1.19.0 / 複数の範囲): Ctrl / ⌘ + Shift も Shift の道(並べ替えの無い表では今までどおり押した列だけ)で、範囲は足しません。
    args.dispatch(
      gridActions.startColumnSelection(colIndex, args.resolveFirstDataCell?.().row, event.shiftKey ? undefined : addsRange(event)),
    );
  };

  const handleColumnGroupHeaderPointerDown = (firstCol: number, lastCol: number, event: GridPointerEventLike) => {
    if (!beginPointerDown(event, { kind: 'col', colIndex: firstCol, lastColIndex: lastCol }) || args === null) {
      return;
    }
    // Shift+クリックは、今の選択の起点からこのグループの遠い方の端まで(選択もアクティブセルも無ければグループだけ)。
    //   変更(1.6.0 の実アプリの点検 G1-02): 起点がグループの見出しで選んだグループなら、そのグループを丸ごと残します(左へ
    //   広げると起点のグループの残りの列が抜けていた)。セルの選択・アクティブセルからも、その列を起点に列の選択で広げます
    //   (これまではグループだけを選び直していた)。
    const { selection, activeCell } = readLiveUiState(args);
    const cellAnchor = selection?.type === 'cell' ? selection.range.start.col : (activeCell?.col ?? null);
    const picked = takeRangePick();
    if ((picked || event.shiftKey) && (selection?.type === 'col' || cellAnchor !== null)) {
      let anchorLo: number;
      let anchorHi: number;
      const block = columnGroupAnchorBlock;
      if (selection?.type === 'col') {
        const selectedLo = Math.min(selection.startCol, selection.endCol);
        const selectedHi = Math.max(selection.startCol, selection.endCol);
        const keepsBlock =
          block !== null &&
          selectedLo <= block.lo &&
          block.hi <= selectedHi &&
          selection.startCol >= block.lo &&
          selection.startCol <= block.hi;
        anchorLo = keepsBlock ? block.lo : selection.startCol;
        anchorHi = keepsBlock ? block.hi : selection.startCol;
      } else {
        columnGroupAnchorBlock = null;
        anchorLo = cellAnchor ?? firstCol;
        anchorHi = anchorLo;
      }
      const leftward = firstCol < anchorLo;
      const start = leftward ? Math.max(anchorHi, lastCol) : Math.min(anchorLo, firstCol);
      const end = leftward ? firstCol : Math.max(anchorHi, lastCol);
      columnGroupSpan = { lo: firstCol, hi: lastCol, anchor: start, fixedAnchor: start };
      args.dispatch(gridActions.startColumnSelection(start, args.resolveFirstDataCell?.().row, keepsRanges()));
      args.dispatch(gridActions.updateColumnSelection(end));
      return;
    }
    columnGroupAnchorBlock = { lo: firstCol, hi: lastCol };
    columnGroupSpan = { lo: firstCol, hi: lastCol, anchor: firstCol, fixedAnchor: null };
    args.dispatch(gridActions.startColumnSelection(firstCol, args.resolveFirstDataCell?.().row, addsRange(event)));
    args.dispatch(gridActions.updateColumnSelection(lastCol));
  };

  const handleColumnHeaderPointerEnter = (colIndex: number, event: GridPointerEventLike) => {
    if (args === null) {
      return;
    }
    args.setHoveredRowIndex(null);
    if (args.enableColumnHeaderHover) {
      args.setHoveredColumnIndex(colIndex);
    }
    const current = dragState();
    if (current?.type !== 'selection' || current.selectionKind !== 'col') {
      return;
    }
    args.pointerClientRef.current = { x: event.clientX, y: event.clientY };
    updateColumnSelectionTo(colIndex);
  };

  const handleCellDoubleClick = (cell: CellCoord, event: MouseEvent) => {
    // タッチ由来の native dblclick は無視(タップ確定側でダブルタップを処理済み)。
    if (lastPointerType === 'touch' || args === null) {
      return;
    }
    args.onCellDoubleClickRef.current(cell, event);
  };

  return {
    update: (next) => {
      args = next;
      attachListeners();
      syncSelectionAutoScroll();
      if (rangePickSelection !== undefined && !isPickingRange()) {
        endRangePick();
      }
    },
    getCellCoordFromClientPoint,
    handleGridPointerMove: (event) => {
      if (args === null || isOtherPointerOfHandleDrag(event)) {
        return;
      }
      args.pointerClientRef.current = { x: event.clientX, y: event.clientY };
      updateSelectionFromPointer(event.clientX, event.clientY);
    },
    handleCellPointerDown,
    handleCellDoubleClick,
    handleCellPointerEnter,
    handleNativeDragStart: (event) => {
      event.preventDefault();
    },
    handleRowHeaderPointerDown,
    handleRowHeaderPointerEnter,
    handleColumnHeaderPointerDown,
    handleColumnHeaderPointerEnter,
    handleColumnGroupHeaderPointerDown,
    startHandleDrag: (drag) => {
      if (args === null) {
        return;
      }
      pendingTouchTap = null;
      lastTouchTap = null;
      columnGroupSpan = null;
      lastPointerType = 'touch';
      handleDrag = { pointerId: drag.pointerId, offsetX: drag.offsetX, offsetY: drag.offsetY };
      args.pointerClientRef.current = { x: drag.clientX, y: drag.clientY };
      autoScrollGate = createAutoScrollGate({ x: drag.clientX, y: drag.clientY }, { isTouch: true });
      args.dispatch(gridActions.startSelection(drag.anchor, keepsRanges()));
      args.dispatch(gridActions.updateSelection(drag.focus));
    },
    cancelPendingTouchTap: () => {
      pendingTouchTap = null;
      lastTouchTap = null;
    },
    wasTouched: () => lastPointerType === 'touch',
    startRangePick: () => {
      if (args === null || !args.enableRangeSelection) {
        return;
      }
      endRangePick();
      rangePickSelection = readLiveUiState(args).selection;
      const root = args.gridRootRef.current;
      if (root !== null) {
        root.setAttribute(RANGE_PICK_ATTRIBUTE, '');
        const handlePressAnywhere = (event: PointerEvent) => {
          if (!event.composedPath().includes(root)) {
            endRangePick();
          }
        };
        window.addEventListener('pointerdown', handlePressAnywhere, true);
        stopWatchingOutsidePress = () => window.removeEventListener('pointerdown', handlePressAnywhere, true);
      }
      refreshEscapeClaims();
    },
    cancelRangePick: () => {
      const picking = isPickingRange();
      endRangePick();
      return picking;
    },
    isPickingRange,
    isRangeEndClick: (event) => event.detail !== 0 && pressedRangeEnd,
    dispose: () => {
      endRangePick();
      handleDrag = null;
      detachListeners();
      stopSelectionAutoScroll();
      if (gutterAutoScrollFrame !== null) {
        cancelAnimationFrame(gutterAutoScrollFrame);
        gutterAutoScrollFrame = null;
      }
    },
  };
};