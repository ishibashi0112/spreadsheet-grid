// 追加(1.15.0 / ページ送り): ページ送り(pagination)のコントローラです(機能の部品。/lite の paginationFeature。無い構成では
//   エンジンが代役を使い、ページを区切りません)。
//   - 今のページは store の uiState(page / pageSize)に持ち、描くたびに resolveWindow で「今のページ」(PageWindow)を決めます
//     (ページは範囲の中へ寄せる。pagination.pageSize を後から変えた・自動の大きさが変わったときは、前の先頭の行が入るページへ)。
//   - wrapRowModel が区切る前の行モデルを今のページだけの行モデルにします(グリッドの中はページの中の番号で動く)。
//   - 公開の座標(ハンドル・通知)は全ページの通し番号です。reveal はほかのページの行を指したときにページを替えます。
//   - 変更(2.0.0 / Solid の流儀 SI-2): 寄せたページ・先頭の行のページ・pageSize の戻し・ページが変わらないまま先頭の行がずれた
//     (自動の大きさ・後から変えた pageSize・行が減って寄せた)ときのアクティブセルの付け替え・入力行で行にしてページを超えたときの
//     次のページへの移動は、描くときに導く値(align。engine/gridStateAlignment の行の並びより前の段)へ移しました(これまでは
//     描いた後の update から store へ書き戻し、もう 1 回描いていた)。update(描いた後)は、利用側が替えたページの先頭へスクロールを
//     戻すだけです(DOM の処理)。
//   - notify(passive)で onPageChange(ページか 1 ページの行の数が変わったときだけ。最初の描画では呼ばない)。
//   - 追加(2.2.0 / 機能の配線を core へ): pagination prop の読み方・自動の大きさ・今のページとその行モデル・下部バーへ渡す今の
//     ページ(setup / derive)と、ハンドルが使うページの行モデル(pageView)もここに置きます(これまでは React 版と Solid 版の
//     シェルが機能の部品の関数を呼んで組み立てていた。機能の無い表は代役の 1 行だけになる)。
import { gridActions, type GridUiAction } from '../model/gridActions';
import type { HistoryRowLocator } from '../controllers/historyController';
import type {
  CellCoord,
  GridPageInfo,
  GridPaginationContext,
  GridPaginationOptions,
  GridUiState,
  RowModel,
} from '../model/gridTypes.unbound';
import { wrapRowModelForPage, type PageWindow } from '../logic/pagination';
import {
  isSamePageWindow,
  normalizePageSize,
  resolveAutoPageSize,
  resolvePageWindow,
  resolvePaginationOptions,
  toGridPageInfo,
  type ResolvedPaginationOptions,
} from '../logic/paginationFeatureParts';

// 型だけの宣言です(ブラウザに process は無く、利用側のバンドラが process.env.NODE_ENV を文字列へ置き換える)。
declare const process: { env: { NODE_ENV?: string } };

// 追加(2.2.0 / 機能の配線を core へ): 描くときに最初に決める設定(pagination prop を読んだ値と自動の大きさ)。ページ送りが無い
//   (pagination を書いていない・機能が無い)表は options が null。中身が同じ間は同じ参照です。
export type PageSetup = {
  options: ResolvedPaginationOptions | null;
  // 本体の見える高さに収まる行の数(autoPageSize のときだけ。決まらない間と autoHeight の表は null = pageSize を使う)。
  autoPageSize: number | null;
};

// 追加(2.2.0): 描くときに導く今のページ。window は今のページ(ページ送りが無ければ null)、rowModel は今のページだけの行モデル
//   (無ければ区切る前の行モデルのまま)、context は下部バー(既定のページ送りの部品と renderBottomBar の ctx.pagination)へ渡す
//   今のページと操作(無ければ null)。中身が同じ間は同じ参照です。
export type PageFrame<T extends object> = {
  window: PageWindow | null;
  rowModel: RowModel<T>;
  context: GridPaginationContext | null;
};

// 追加(2.2.0): ハンドル(core engine/gridApi)が使う今のページの行モデル(ほかのページへ替えた直後でも store の今のページで)。
//   rows は入力行を含めたページの中の行の数。
export type PageView<T extends object> = {
  model: RowModel<T>;
  rows: number;
};

export type PaginationInputs = {
  // ページ送りが効いているか(pagination prop と機能がある)。
  active: boolean;
  options: ResolvedPaginationOptions | null;
  // 区切る前の行の数(入力行は数えない)。
  rowCount: number;
  // store の uiState.page / pageSize。
  page: number | undefined;
  pageSize: number | undefined;
  // 自動の大きさ(本体の見える高さに収まる行の数。決まらない間は null = pageSize を使う)。
  autoPageSize: number | null;
};

// 追加(2.0.0): 描くときの合わせ直し(align)の入力。ページと 1 ページの行の数は合わせ直している途中の値から読みます。
export type PageAlignInputs = Omit<PaginationInputs, 'page' | 'pageSize'> & {
  // 入力行(newRow)を出しているか(最後のページの後ろに出る)。入力行で行にしてページの行の数を超えたら、新しい最後のページの
  //   入力行へ移ります(引き継ぎ仕様の 6)。
  hasNewRow: boolean;
};

// 追加(2.0.0): 合わせ直しの途中の値(engine/stateAlignment の GridAlignmentContext と同じ形)。
export type PageAlignContext = {
  getUiState: () => GridUiState;
  dispatch: (action: GridUiAction) => void;
};

export type PaginationControllerArgs = {
  // 今の描画のページ(ページ送りが無ければ null)。
  window: PageWindow | null;
  options: ResolvedPaginationOptions | null;
  dispatch: (action: GridUiAction) => void;
  getUiState: () => GridUiState;
  // ページを替えたときに先頭へ戻す、縦にスクロールする要素。
  scrollContainerRef: { readonly current: HTMLElement | null };
  // 命令的なスクロールの印(onScroll の source: 'api')。
  markApiScroll?: (() => void) | undefined;
  onPageChange?: ((info: GridPageInfo) => void) | undefined;
};

export type PaginationController<T extends object> = {
  // 追加(2.2.0 / 機能の配線を core へ): 描くたびに最初に呼びます(pagination prop を読み、autoPageSize なら本体の見える高さに
  //   収まる行の数を決める)。bodyHeight は autoPageSize のときだけ読みます(Solid 版で見える高さの変化を追わないように)。
  //   行の高さが変わる表(autoHeight)では自動の大きさを使わず pageSize で区切ります(開発時に 1 回警告)。
  setup: (
    pagination: boolean | GridPaginationOptions | null | undefined,
    autoHeight: boolean,
    bodyHeight: () => number,
    rowHeight: number,
  ) => PageSetup;
  // 追加(2.2.0): 今のページ(resolveWindow と wrapRowModel)と下部バーへ渡す今のページと操作。page / pageSize は合わせ直した
  //   後(alignPageState)の値、handle はページを替える操作(ハンドルと同じ = 編集中ならエディタを確定してから替える)。
  derive: (
    setup: PageSetup,
    base: RowModel<T>,
    page: number | undefined,
    pageSize: number | undefined,
    handle: Pick<GridPaginationContext, 'setPage' | 'setPageSize'>,
  ) => PageFrame<T>;
  // 追加(2.2.0): store の今のページの行モデルと行の数(ハンドルの範囲の選択)。ページ送りが無ければ null。
  pageView: (full: RowModel<T>, hasNewRow: boolean) => PageView<T> | null;
  // 追加(2.2.0): 元に戻すの位置の引き方(locator は区切る前の行モデルで作ったもの = 通し番号)。記録する位置はページの中の番号
  //   なのでページの先頭の行を足して行のキーを引き、戻すときはその行のページへ替えて(reveal)ページの中の番号を返します。
  //   window は今の描画のページ(null ならそのまま)。これまでの controllers/historyController の pageHistoryRowLocator。
  historyLocator: (locator: HistoryRowLocator, window: PageWindow | null) => HistoryRowLocator;
  // 描くたびに呼びます(ページ送りが無ければ null)。中身が同じ間は同じ参照を返します。
  resolveWindow: (inputs: PaginationInputs) => PageWindow | null;
  // 今のページだけの行モデル(window が null なら base のまま)。同じ base と同じページの間は同じ参照。
  wrapRowModel: (base: RowModel<T>, window: PageWindow | null) => RowModel<T>;
  // 追加(2.0.0): 描くときの合わせ直し(寄せたページ・先頭の行のページ・アクティブセルの付け替え・入力行の次のページ)。
  //   dispatch は合わせ直している途中の値へ当たります。noteRowKept はアクティブセルを同じ行のまま動かしたことを、並びに付いていく
  //   仕組み(controllers/activeRowFollowController)へ教えます(行の並びより前の段で動かすので、教えないと「アクティブセルと
  //   並びが同時に変わった」とみなして前の並びのその位置の別の行へ付いていく)。
  align: (context: PageAlignContext, inputs: PageAlignInputs, noteRowKept?: (cell: CellCoord) => void) => void;
  // 追加(2.0.0): 合わせ直しの中の reveal(元に戻した行に付いていくとき。ほかのページの行なら途中の値のページを替えます)。
  revealIn: (context: PageAlignContext, inputs: PageAlignInputs, absRow: number) => number;
  // 描いた後: 利用側が替えたページの先頭へスクロールを戻します。
  update: (args: PaginationControllerArgs) => void;
  // passive: onPageChange。
  notify: () => void;
  // ページを替える(0 始まり。範囲の外は端へ寄せる)。
  setPage: (page: number) => void;
  // 1 ページの行の数を替える(今のページの先頭の行が入るページへ)。
  setPageSize: (pageSize: number) => void;
  // applyState のページと 1 ページの行の数(渡したものだけ。pageSize だけなら今のページの先頭の行が入るページへ。編集は終えない)。
  applyState: (page: number | undefined, pageSize: number | undefined) => void;
  // 今のページ(store の今の値で。ページ送りが無ければ null)。
  getPageInfo: () => GridPageInfo | null;
  // 今のページ(store の今の値で決めた PageWindow。ページ送りが無ければ null)。
  currentWindow: () => PageWindow | null;
  // 通し番号の行 → 今のページの中の番号。ほかのページの行ならそのページへ替えます(アクティブセルはその行へ)。行の数以上は最後の
  //   ページ(入力行)。負は -1。ページ送りが無ければそのまま。
  reveal: (absRow: number) => number;
  // ページの中の番号 → 通し番号(store の今のページで)。ページ送りが無ければそのまま。
  toAbsolute: (row: number) => number;
  dispose: () => void;
};

export const createPaginationController = <T extends object,>(): PaginationController<T> => {
  let args: PaginationControllerArgs | null = null;
  // resolveWindow の前回(同じなら同じ参照を返す。大きさだけ変わったときの先頭の行に使う)。
  let prevWindow: PageWindow | null = null;
  let prevStatePage = 0;
  let prevStatePageSize: number | undefined;
  let prevOptionPageSize: number | null = null;
  // resolveWindow が決めた、store へ書き戻す値(寄せたページ・先頭の行のページ・pageSize を pagination.pageSize へ戻す)。
  type PageFix = { page: number; pageSize: number | undefined };
  let pendingFix: PageFix | null = null;
  // 追加(1.15.0 の実アプリの点検 PG2-01 / PG3-01): 自動の大きさ(autoPageSize)が変わるときの基準の行(通し番号)。表の高さが
  //   変わり始めたときの先頭の行を、利用側がページを替えるまで保ちます(高さが変わるたびに「今の先頭の行」で数え直していたので、
  //   切り捨てが積み重なって、同じ高さへ戻しても前のページへずれていた)。
  let autoAnchor: number | null = null;
  // 寄せたページを store へ書き戻した値(次の描画で、利用側がページを替えたのか書き戻しなのかを見分ける)。
  let fixedPage: number | null = null;
  // 前の描画のアクティブセルの行(通し番号。今のページの中にあったときだけ)。自動の大きさが変わったとき、この行が入るページを選ぶ。
  let drawnActiveRow: number | null = null;
  // update で見た前の描画のページと store の値(先頭の行がずれたかと、利用側が替えたかの判定)。
  let drawnWindow: PageWindow | null = null;
  let drawnStatePage: number | undefined;
  let drawnStatePageSize: number | undefined;
  // 前の描画で、最後のページの入力行にアクティブセルがあったか(Solid 版は表示行数の詰めが先に走ってアクティブセルを入力行から
  //   外すので、描いた時点の値を控えておく)。
  let drawnOnEntryRow = false;
  // reveal でページを替えた(行へスクロールするので先頭へ戻さない)。
  let revealing = false;
  // 追加(2.0.0): 利用側がページを替えた描画(align が決め、描いた後の update で先頭へスクロールを戻す)。
  let scrollResetPending = false;
  // onPageChange で最後に知らせた(最初の描画の値で始める = 最初は呼ばない)。provisional = 仮のページで控えた。
  let notified: { page: number; pageSize: number; provisional: boolean } | null = null;
  let wrapped: { base: RowModel<T>; window: PageWindow; model: RowModel<T> } | null = null;
  // 前回の入力と結果(同じ入力ならそのまま返す。React の StrictMode などで同じ描画が 2 回走っても、2 回目に「pageSize を後から
  //   変えた」「大きさだけ変わった」を見失わないように)。
  let lastInputs: PaginationInputs | null = null;
  let lastResult: { window: PageWindow | null; fix: PageFix | null } | null = null;

  const sameInputs = (a: PaginationInputs, b: PaginationInputs) =>
    a.active === b.active &&
    a.rowCount === b.rowCount &&
    a.page === b.page &&
    a.pageSize === b.pageSize &&
    a.autoPageSize === b.autoPageSize &&
    (a.options === b.options ||
      (a.options !== null &&
        b.options !== null &&
        a.options.pageSize === b.options.pageSize &&
        a.options.autoPageSize === b.options.autoPageSize));

  const resolveWindow = (inputs: PaginationInputs): PageWindow | null => {
    if (lastInputs !== null && lastResult !== null && sameInputs(lastInputs, inputs)) {
      pendingFix = lastResult.fix;
      return lastResult.window;
    }
    const window = computeWindow(inputs);
    lastInputs = inputs;
    lastResult = { window, fix: pendingFix };
    return window;
  };

  // 行が 0 のときは store に残すページを控えます(見せるページは 0)。
  const keepPage = (window: PageWindow, page: number): PageWindow =>
    window.rowCount === 0 && Number.isFinite(page) && Math.max(Math.floor(page), 0) !== window.page
      ? { ...window, keptPage: Math.max(Math.floor(page), 0) }
      : window;

  const computeWindow = (inputs: PaginationInputs): PageWindow | null => {
    const options = inputs.options;
    if (!inputs.active || options === null) {
      prevWindow = null;
      prevOptionPageSize = null;
      pendingFix = null;
      return null;
    }
    const statePage = inputs.page ?? 0;
    // pagination.pageSize を後から変えたら、選んだ表示件数を捨ててその値へ(引き継ぎ仕様の 5)。
    const resetPageSize = prevOptionPageSize !== null && options.pageSize !== prevOptionPageSize;
    prevOptionPageSize = options.pageSize;
    const statePageSize = resetPageSize ? undefined : inputs.pageSize;
    // 変更(1.15.0 のレビュー): 自動の大きさがまだ決まらない(最初の描画で本体を測る前)間は、pagination.pageSize で区切った仮の
    //   ページにします。先頭の行の控え・寄せたページの書き戻しはしません(決まったときに initialState のページが前の先頭の行の
    //   ページへ動いていた)。
    if (options.autoPageSize && inputs.autoPageSize === null) {
      pendingFix = resetPageSize ? { page: statePage, pageSize: undefined } : null;
      return { ...keepPage(resolvePageWindow(inputs.rowCount, statePage, options.pageSize), statePage), provisional: true };
    }
    const size = options.autoPageSize
      ? (inputs.autoPageSize ?? options.pageSize)
      : normalizePageSize(statePageSize ?? options.pageSize, options.pageSize);
    let page = statePage;
    // 利用側がページを替えた(書き戻した値でなく)ら、自動の大きさの基準の行を捨てます。
    const ownFix = fixedPage !== null && statePage === fixedPage;
    fixedPage = null;
    if (statePage !== prevStatePage && !ownFix) {
      autoAnchor = null;
    }
    // 大きさだけが変わった(ページは store のまま)ときは、前の先頭の行が入るページへ(引き継ぎ仕様の 4 / 5、autoPageSize)。
    // 変更(1.15.0 のレビュー): 大きさが替わったのが自動の大きさか pagination.pageSize のときだけ。store の pageSize を替えた
    //   (表示件数・setPageSize・applyState)ときは、そこで渡したページのまま(applyState({ page: 3, pageSize: 20 }) が別の
    //   ページになっていた)。
    // 変更(1.15.0 の実アプリの点検): 前のページに行が無かった(読み込み前)ときは寄せません(initialState のページを残す)。
    if (
      prevWindow !== null &&
      prevWindow.rowCount > 0 &&
      size !== prevWindow.pageSize &&
      (statePage === prevStatePage || ownFix) &&
      (resetPageSize || options.autoPageSize || inputs.pageSize === prevStatePageSize)
    ) {
      if (options.autoPageSize && !resetPageSize) {
        // 変更(1.15.0 の実アプリの点検 PG2-01 / PG3-01): 自動の大きさは、高さが変わり始めたときの先頭の行(基準)が入るページへ。
        //   アクティブセルの行がそのページに無ければ、アクティブセルの行が入るページへ(見ていた行と打っていた行を失わない)。
        const anchor = autoAnchor ?? prevWindow.firstRow;
        autoAnchor = anchor;
        page = Math.floor(anchor / size);
        if (drawnActiveRow !== null && (drawnActiveRow < page * size || drawnActiveRow >= (page + 1) * size)) {
          page = Math.floor(drawnActiveRow / size);
        }
      } else {
        page = Math.floor(prevWindow.firstRow / size);
      }
    }
    const next = keepPage(resolvePageWindow(inputs.rowCount, page, size), page);
    // 行があるときは寄せたページを store へ(行が 0 のときは寄せない = 読み込み前の initialState のページを残す)。
    const desiredPage = inputs.rowCount > 0 ? next.page : page;
    pendingFix =
      desiredPage !== statePage || resetPageSize ? { page: desiredPage, pageSize: statePageSize } : null;
    if (pendingFix !== null) {
      fixedPage = pendingFix.page;
    }
    prevStatePage = statePage;
    prevStatePageSize = inputs.pageSize;
    if (isSamePageWindow(prevWindow, next)) {
      return prevWindow;
    }
    prevWindow = next;
    return next;
  };

  const wrapRowModel = (base: RowModel<T>, window: PageWindow | null): RowModel<T> => {
    if (window === null) {
      wrapped = null;
      return base;
    }
    if (wrapped !== null && wrapped.base === base && wrapped.window === window) {
      return wrapped.model;
    }
    const model = wrapRowModelForPage(base, window);
    wrapped = { base, window, model };
    return model;
  };

  // 追加(1.15.0 の実アプリの点検 PG5-05): 外したとき(dispose)の今のページ。外したグリッドのハンドルの読むメソッド
  //   (getState / getPageInfo)は外したときの値を返します(Solid 版の onCleanup で getState() を保存する書き方)。
  let detachedWindow: PageWindow | null = null;

  // store の今の値で決めた今のページ(描いたページの行の数を使う)。
  const currentWindow = (): PageWindow | null => {
    const s = args;
    if (!s) {
      return detachedWindow;
    }
    const drawn = s.window;
    if (drawn === null || s.options === null) {
      return null;
    }
    const ui = s.getUiState();
    const size = s.options.autoPageSize
      ? drawn.pageSize
      : normalizePageSize(ui.pageSize ?? s.options.pageSize, s.options.pageSize);
    return keepPage(resolvePageWindow(drawn.rowCount, ui.page ?? 0, size), ui.page ?? 0);
  };

  // アクティブセルを今のページの中の row へ(選択はその 1 セル)。
  const placeActive = (context: PageAlignContext, row: number) => {
    const active = context.getUiState().activeCell;
    if (active === null || active.row === row) {
      return;
    }
    const cell = { row, col: active.col };
    context.dispatch(gridActions.startSelection(cell));
    context.dispatch(gridActions.endSelection());
  };

  // 変更(2.0.0 / Solid の流儀 SI-2): これまで描いた後の update でしていた寄せ・付け替えを、描くときに導く値へ。中身は 1.21 の
  //   update と同じ順で、dispatch は合わせ直している途中の値へ当たり、書き戻した後の 2 回目のまわり(engine/stateAlignment)が
  //   これまでの「次の描画」にあたります。
  const align = (
    context: PageAlignContext,
    inputs: PageAlignInputs,
    noteRowKept?: (cell: CellCoord) => void,
  ) => {
    const ui = context.getUiState();
    const statePage = ui.page;
    const statePageSize = ui.pageSize;
    const window = resolveWindow({
      active: inputs.active,
      options: inputs.options,
      rowCount: inputs.rowCount,
      page: statePage,
      pageSize: statePageSize,
      autoPageSize: inputs.autoPageSize,
    });
    if (window === null) {
      drawnWindow = null;
      drawnOnEntryRow = false;
      drawnActiveRow = null;
      autoAnchor = null;
      revealing = false;
      pendingFix = null;
      return;
    }
    // 仮のページ(自動の大きさが決まる前)は控えません(決まったページを最初の描画として扱う)。
    // 変更(1.15.0 の実アプリの点検): 行が無かったページ(読み込み前)も控えません(行が届いて initialState のページへ移ったのを
    //   「先頭の行がずれた」と取り違えない)。
    const before =
      drawnWindow !== null && (drawnWindow.provisional === true || drawnWindow.rowCount === 0) ? null : drawnWindow;
    const stateChanged = before !== null && (statePage !== drawnStatePage || statePageSize !== drawnStatePageSize);
    const wasOnEntryRow = drawnOnEntryRow;
    const activeNow = ui.activeCell;
    drawnOnEntryRow =
      inputs.hasNewRow && window.page === window.pageCount - 1 && activeNow !== null && activeNow.row === window.count;
    // 先頭の行だけがずれた描画(自動の大きさ・寄せた)では、アクティブセルはまだ前のページの中の番号(下で同じ行へ付け替える)。
    const activeBase = before !== null && !stateChanged && before.firstRow !== window.firstRow ? before : window;
    drawnActiveRow =
      activeNow !== null && window.provisional !== true && activeNow.row >= 0 && activeNow.row < activeBase.count
        ? activeBase.firstRow + activeNow.row
        : null;
    drawnWindow = window;
    drawnStatePage = statePage;
    drawnStatePageSize = statePageSize;
    const fix = pendingFix;
    pendingFix = null;
    // 付け替えたアクティブセル(並びに付いていく仕組みへ教える)。
    const noteMoved = () => {
      const moved = context.getUiState().activeCell;
      if (moved !== null && moved !== activeNow) {
        noteRowKept?.(moved);
      }
    };
    if (fix !== null) {
      // 寄せたページ / 先頭の行のページ / pageSize の戻し。アクティブセルは下の付け替えで同じ行へ(reducer は先頭へ置くので、先に
      //   書いてから付け替える)。
      // 変更(1.15.0 のレビュー): 編集は終えません(editController が行のキーで付いていく / ほかのページへ出たら打ちかけを確定する)。
      context.dispatch(gridActions.setPage(fix.page, fix.pageSize, ui.activeCell?.row, true));
      drawnStatePage = fix.page;
      drawnStatePageSize = fix.pageSize;
    }
    // 入力行で行にしてページの行の数を超えた(最後のページの入力行にいて、行が増えて最後のページが次へずれた): 新しい最後のページの
    //   入力行へ移り、続けて打てるようにします(引き継ぎ仕様の 6)。
    // 変更(1.15.0 のレビュー): 入力行にいたかは前の描画で控えた値で見ます(Solid 版は表示行数の詰めが先に走り、今のアクティブ
    //   セルはもう入力行に無かった)。
    if (
      inputs.hasNewRow &&
      fix === null &&
      before !== null &&
      !stateChanged &&
      wasOnEntryRow &&
      before.page === before.pageCount - 1 &&
      window.page === before.page &&
      window.pageCount > before.pageCount &&
      context.getUiState().activeCell !== null
    ) {
      const lastPage = window.pageCount - 1;
      context.dispatch(gridActions.setPage(lastPage, ui.pageSize, window.rowCount - lastPage * window.pageSize));
      drawnOnEntryRow = true;
      revealing = false;
      noteMoved();
      return;
    }
    if (before === null || before.firstRow === window.firstRow) {
      revealing = false;
      noteMoved();
      return;
    }
    if (stateChanged) {
      // 利用側(ページ送りの部品・ハンドル・applyState・絞り込みで 1 ページ目)が替えた: 先頭へ戻す(描いた後の update。reveal は
      //   行へ動かすので戻さない)。
      if (!revealing) {
        scrollResetPending = true;
      }
      revealing = false;
      return;
    }
    // ページが変わらないまま先頭の行がずれた(自動の大きさ・後から変えた pageSize・行が減って寄せた): アクティブセルを同じ行へ
    //   (新しいページに無ければ先頭の行)。
    const active = context.getUiState().activeCell;
    if (active !== null) {
      const absolute = before.firstRow + active.row;
      const local = absolute - window.firstRow;
      placeActive(context, local >= 0 && local < window.count ? local : 0);
    }
    noteMoved();
  };

  // 追加(2.0.0): 合わせ直しの途中の値の今のページ(currentWindow と同じ決め方。store ではなく途中の値のページで)。
  const draftWindow = (context: PageAlignContext, inputs: PageAlignInputs): PageWindow | null => {
    const options = inputs.options;
    if (!inputs.active || options === null) {
      return null;
    }
    const ui = context.getUiState();
    const size = options.autoPageSize
      ? (inputs.autoPageSize ?? drawnWindow?.pageSize ?? options.pageSize)
      : normalizePageSize(ui.pageSize ?? options.pageSize, options.pageSize);
    return keepPage(resolvePageWindow(inputs.rowCount, ui.page ?? 0, size), ui.page ?? 0);
  };

  const revealIn = (context: PageAlignContext, inputs: PageAlignInputs, absRow: number): number => {
    const current = draftWindow(context, inputs);
    if (current === null) {
      return absRow;
    }
    if (!Number.isFinite(absRow) || absRow < 0) {
      return -1;
    }
    const page =
      absRow >= current.rowCount ? current.pageCount - 1 : Math.min(Math.floor(absRow / current.pageSize), current.pageCount - 1);
    const local = absRow - page * current.pageSize;
    if (page !== current.page) {
      revealing = true;
      context.dispatch(gridActions.setPage(page, context.getUiState().pageSize, local));
    }
    return local;
  };

  const update = (next: PaginationControllerArgs) => {
    args = next;
    detachedWindow = null;
    if (next.window === null) {
      scrollResetPending = false;
      return;
    }
    if (scrollResetPending) {
      scrollResetPending = false;
      const el = next.scrollContainerRef.current;
      if (el && el.scrollTop !== 0) {
        next.markApiScroll?.();
        el.scrollTop = 0;
      }
    }
  };

  const notify = () => {
    const window = args?.window ?? null;
    if (window === null) {
      notified = null;
      return;
    }
    const provisional = window.provisional === true;
    // 変更(1.15.0 の実アプリの点検): 行が 0 の間は store に残しているページで数えます(読み込みの間に 0 ページ目と数えて、行が
    //   届いて initialState のページへ移ったときに onPageChange を呼んでいた)。
    const page = window.keptPage ?? window.page;
    // 最初の描画と、仮のページから決まったページへ移ったとき(自動の大きさを測った)は控えるだけ。
    if (notified === null || (notified.provisional && !provisional)) {
      notified = { page, pageSize: window.pageSize, provisional };
      return;
    }
    if (notified.page === page && notified.pageSize === window.pageSize) {
      return;
    }
    notified = { page, pageSize: window.pageSize, provisional };
    // 行が 0 の間に store のページだけが変わった(読み込み中の applyState)ときは控えるだけ(見せるページは 0 のまま)。
    if (window.keptPage !== undefined) {
      return;
    }
    args?.onPageChange?.(toGridPageInfo(window));
  };

  const setPage = (page: number) => {
    const s = args;
    const current = currentWindow();
    if (!s || current === null || !Number.isFinite(page)) {
      return;
    }
    const target = Math.min(Math.max(Math.floor(page), 0), current.pageCount - 1);
    s.dispatch(gridActions.setPage(target, s.getUiState().pageSize));
  };

  const setPageSize = (pageSize: number) => {
    const s = args;
    const current = currentWindow();
    if (!s || current === null || s.options === null || s.options.autoPageSize) {
      return;
    }
    const size = normalizePageSize(pageSize, current.pageSize);
    const page = Math.floor(current.firstRow / size);
    // 今のアクティブセルの行が新しいページにあれば、その行のまま(無ければ先頭の行)。
    const active = s.getUiState().activeCell;
    const absolute = active === null ? -1 : current.firstRow + active.row;
    const local = absolute - page * size;
    s.dispatch(gridActions.setPage(page, size, local >= 0 && local < size ? local : 0));
  };

  const applyState = (page: number | undefined, pageSize: number | undefined) => {
    const s = args;
    if (!s || (page === undefined && pageSize === undefined)) {
      return;
    }
    const ui = s.getUiState();
    let nextPage = page ?? ui.page ?? 0;
    // pageSize だけのときは、今のページの先頭の行が入るページへ(表示件数を選んだときと同じ)。自動の大きさのときは pageSize を
    //   使わないので、ページはそのまま。
    const current = currentWindow();
    if (page === undefined && pageSize !== undefined && current !== null && s.options !== null && !s.options.autoPageSize) {
      nextPage = Math.floor(current.firstRow / normalizePageSize(pageSize, current.pageSize));
    }
    s.dispatch(gridActions.setPage(nextPage, pageSize ?? ui.pageSize, undefined, true));
  };

  const reveal = (absRow: number): number => {
    const s = args;
    const current = currentWindow();
    if (!s || current === null) {
      return absRow;
    }
    if (!Number.isFinite(absRow) || absRow < 0) {
      return -1;
    }
    // 行の数以上(入力行)は最後のページ。
    const page =
      absRow >= current.rowCount ? current.pageCount - 1 : Math.min(Math.floor(absRow / current.pageSize), current.pageCount - 1);
    const local = absRow - page * current.pageSize;
    if (page !== current.page) {
      revealing = true;
      s.dispatch(gridActions.setPage(page, s.getUiState().pageSize, local));
    }
    return local;
  };

  const toAbsolute = (row: number): number => {
    const current = currentWindow();
    return current === null ? row : current.firstRow + row;
  };

  // ── 追加(2.2.0 / 機能の配線を core へ)──
  // setup の前回(pagination prop は参照で比べる = これまでのシェルの useMemo / createMemo と同じ)。
  let setupProp: boolean | GridPaginationOptions | null | undefined;
  let lastSetup: PageSetup = { options: null, autoPageSize: null };
  // 開発時の警告(autoPageSize + autoHeight)を出したか(グリッド 1 つで 1 回)。
  let warnedAutoHeight = false;
  const setup: PaginationController<T>['setup'] = (pagination, autoHeight, bodyHeight, rowHeight) => {
    const options = pagination === setupProp ? lastSetup.options : resolvePaginationOptions(pagination);
    setupProp = pagination;
    const autoWanted = options?.autoPageSize === true;
    if (process.env.NODE_ENV !== 'production' && autoWanted && autoHeight && !warnedAutoHeight) {
      warnedAutoHeight = true;
      console.warn(
        '[SpreadsheetGrid] pagination の autoPageSize は autoHeight(行の高さが変わる表)では使えません。pageSize で区切ります。\n' +
          '[SpreadsheetGrid] pagination.autoPageSize does not work with autoHeight (rows of varying height). The grid uses pageSize instead.',
      );
    }
    const autoPageSize = autoWanted && !autoHeight ? resolveAutoPageSize(bodyHeight(), rowHeight) : null;
    if (options !== lastSetup.options || autoPageSize !== lastSetup.autoPageSize) {
      lastSetup = { options, autoPageSize };
    }
    return lastSetup;
  };

  // derive の前回(window・行モデル・下部バーの今のページが同じなら同じ参照)。
  let lastFrame: PageFrame<T> | null = null;
  const derive: PaginationController<T>['derive'] = (pageSetup, base, page, pageSize, handle) => {
    const options = pageSetup.options;
    const window = resolveWindow({
      active: options !== null,
      options,
      rowCount: base.getRowCount(),
      page,
      pageSize,
      autoPageSize: pageSetup.autoPageSize,
    });
    const rowModel = wrapRowModel(base, window);
    const prev = lastFrame;
    const context =
      window === null || options === null
        ? null
        : prev?.context &&
            prev.window === window &&
            prev.context.pageSizeOptions === options.pageSizeOptions &&
            prev.context.setPage === handle.setPage &&
            prev.context.setPageSize === handle.setPageSize
          ? prev.context
          : {
              page: window.page,
              pageCount: window.pageCount,
              pageSize: window.pageSize,
              rowCount: window.rowCount,
              firstRow: window.firstRow,
              pageSizeOptions: options.pageSizeOptions,
              // ハンドルと同じ(編集中ならエディタを確定してから替える)。
              setPage: handle.setPage,
              setPageSize: handle.setPageSize,
            };
    if (prev !== null && prev.window === window && prev.rowModel === rowModel && prev.context === context) {
      return prev;
    }
    lastFrame = { window, rowModel, context };
    return lastFrame;
  };

  // ハンドルの範囲の選択が使う今のページの行モデル(描いた行モデルの控えは使わない = 描く前にページを替えた直後も今のページで)。
  const pageView = (full: RowModel<T>, hasNewRow: boolean): PageView<T> | null => {
    const window = currentWindow();
    return window === null
      ? null
      : {
          model: wrapRowModelForPage(full, window),
          rows: window.count + (hasNewRow && window.page === window.pageCount - 1 ? 1 : 0),
        };
  };

  const historyLocator = (locator: HistoryRowLocator, window: PageWindow | null): HistoryRowLocator => {
    if (window === null) {
      return locator;
    }
    const pageStart = window.firstRow;
    return {
      getRowKey: (viewIndex) => (viewIndex < 0 ? undefined : locator.getRowKey(viewIndex + pageStart)),
      viewIndexOf: (rowKey) => {
        const absolute = locator.viewIndexOf(rowKey);
        return absolute < 0 ? -1 : reveal(absolute);
      },
    };
  };

  return {
    setup,
    derive,
    pageView,
    historyLocator,
    resolveWindow,
    wrapRowModel,
    align,
    revealIn,
    update,
    notify,
    setPage,
    setPageSize,
    applyState,
    getPageInfo: () => {
      const current = currentWindow();
      return current === null ? null : toGridPageInfo(current);
    },
    currentWindow,
    reveal,
    toAbsolute,
    dispose: () => {
      detachedWindow = currentWindow();
      args = null;
    },
  };
};