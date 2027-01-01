// 追加(後から読む入口 2026-12-17): 全部入りと同じ props で書いたグリッドが、使う機能だけを後から読むための判定と読み込みです
//   (React 版・Solid 版の入口 `/lazy`。フレームワークに依存しない)。
//   - LAZY_FEATURE_NAMES: 後から読む機能(入口が最初から持つのは、同期で値を返す export だけ)。
//     変更(2026-12-28): 書かなくても効くほかの 9 つの機能(フィルター・列メニュー・Excel のキー・集計など)も後から読みます。
//     変更(段 4): 呼ぶ順番の決まったフックの 4 つの機能(fillHandle / rowDrag / contextMenu / serverSide)も後から読みます。入口は
//     フックだけを最初から持ち(中身が無い間は何もしない)、読み込んだ中身を同じフックへ渡します(表を作り直さない)。
//   - resolveNeededLazyFeatures(props): 全部入りでその props がその機能を使うか(使うかもしれないものは使うとみなす)。
//     開発時の警告の表(React 版 hooks/useUnregisteredFeatureWarnings / Solid 版 devWarnings)と違い、全部入りで効くかどうかで
//     決めます(例: picker を書かない date の列もカレンダーを使う、行ごとのエディタの列はどのエディタにもなりうる)。
//   - createLazyFeatureLoader(loaders): 機能ごとの動的 import の読み込みの状態(購読できる。React は useSyncExternalStore、
//     Solid は購読から signal を作る)。読み込み中の重複は同じ Promise、失敗したら次に読み直せる(lazyModule と同じ)。
import { hasRowEditor, isDateTimeEditor, resolveStaticColumnEditor } from './columnEditor';
import { isMultiSelectEditor } from './multiSelect';
import { isSearchSelectEditor } from './selectEditorState';
import { createValueStore } from './valueStore';

export const LAZY_FEATURE_NAMES = [
  'find',
  'findReplace',
  'richCopy',
  'scrollHint',
  'totalRow',
  'pinnedRows',
  'columnGroups',
  'headerFilters',
  'imeDirectInput',
  'selectSearch',
  'dateTimeEditors',
  'multiSelect',
  'changeTracking',
  'diffView',
  'rangeDecorations',
  'newRow',
  'pagination',
  'cellSpan',
  'rowEdit',
  'advancedFilter',
  'print',
  'standardContextMenu',
  'cellNotes',
  'touch',
  'cardView',
  'conditionalFormat',
  'autoHeight',
  'rowHeights',
  'labelRow',
  'grouping',
  'treeData',
  // 追加(段 4): フックの 4 つの機能(入口が最初から持つのはフックだけ)。
  'fillHandle',
  'rowDrag',
  'contextMenu',
  'serverSide',
  'excelShortcuts',
  'multiRangeSelection',
  'motionExtras',
  'filtering',
  'columnMenu',
  'columnAutosize',
  'columnReorder',
  'selectionAggregates',
  'toolPanel',
  // 追加(2027-01-01): どの表でも使う基本の部品のうち、表を描いた後でよいもの(下の isLazyBasePart)。
  'clipboard',
  'cellEditor',
] as const;

export type LazyFeatureName = (typeof LAZY_FEATURE_NAMES)[number];

// 基本の部品(コピーと貼り付け・エディタの画面)です。/lite で選ぶ機能ではないので機能セットには入れず、シェルへ別に渡します
//   (届く前の操作は controllers/lateClipboardController と controllers/editorWaitController が控える)。
export type LazyBasePartName = 'clipboard' | 'cellEditor';
export const isLazyBasePart = (name: LazyFeatureName): name is LazyBasePartName =>
  name === 'clipboard' || name === 'cellEditor';

// 判定に読む列の項目です(React 版・Solid 版の GridColumn をそのまま渡せる形)。
type NeedColumn = {
  editor?: unknown;
  editorForRow?: ((row: never) => unknown) | undefined;
  spanRows?: unknown;
  colSpan?: unknown;
  conditionalFormat?: unknown;
  rowGroup?: unknown;
  resizable?: boolean | undefined;
};

// 判定に読む props です(React 版・Solid 版の SpreadsheetGridProps をそのまま渡せる形)。
export type LazyFeatureNeedProps = {
  columns: readonly NeedColumn[];
  find?: unknown;
  copyFormat?: unknown;
  scrollHint?: unknown;
  totalRow?: unknown;
  pinnedTopRows?: readonly unknown[] | null | undefined;
  pinnedBottomRows?: readonly unknown[] | null | undefined;
  columnGroups?: readonly unknown[] | null | undefined;
  headerFilters?: unknown;
  enableColumnFilter?: boolean | undefined;
  imeDirectInput?: boolean | undefined;
  trackChanges?: unknown;
  onChangesChange?: unknown;
  rangeDecorations?: readonly unknown[] | null | undefined;
  newRow?: unknown;
  pagination?: unknown;
  editMode?: unknown;
  validateRow?: unknown;
  onRowEditStart?: unknown;
  onRowEditStop?: unknown;
  enableAdvancedFilter?: boolean | undefined;
  printShortcut?: boolean | undefined;
  enableContextMenu?: unknown;
  fillHandle?: unknown;
  enableRowDrag?: boolean | undefined;
  getContextMenuItems?: unknown;
  cellNotes?: unknown;
  onCellNotesChange?: unknown;
  touch?: boolean | undefined;
  view?: unknown;
  autoHeight?: boolean | undefined;
  getRowHeight?: unknown;
  labelRow?: unknown;
  treeData?: unknown;
  onTreeRowOpenChange?: unknown;
  dataSource?: unknown;
  // 書かなくても効く機能の判定に使う props。
  excelShortcuts?: unknown;
  multiRangeSelection?: boolean | undefined;
  enableRangeSelection?: boolean | undefined;
  enableGlobalFilter?: boolean | undefined;
  enableColumnMenu?: boolean | undefined;
  enableSorting?: boolean | undefined;
  enableColumnResize?: boolean | undefined;
  autoSizeColumns?: unknown;
  onColumnsChange?: unknown;
  showSelectionAggregates?: boolean | undefined;
  showTopBar?: boolean | undefined;
  showBottomBar?: boolean | undefined;
  renderTopBar?: unknown;
  showCopyRange?: boolean | undefined;
  hoverHighlight?: unknown;
  highlightChanges?: unknown;
  showFilterChipBar?: boolean | undefined;
  initialState?: unknown;
  readOnly?: boolean | undefined;
};

const isSet = (value: unknown): boolean => value !== undefined && value !== null && value !== false;
const hasItems = (value: readonly unknown[] | null | undefined): boolean => (value?.length ?? 0) > 0;
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
// 行ごとのエディタ(editorForRow)の列は、どの行でどのエディタになるか描く前に分からないので、エディタの機能をどれも使うとみなす。
const someEditor = (props: LazyFeatureNeedProps, test: (editor: never) => boolean): boolean =>
  props.columns.some((column) => hasRowEditor(column) || test(resolveStaticColumnEditor(column) as never));

const NEEDS: { [K in LazyFeatureName]: (props: LazyFeatureNeedProps) => boolean } = {
  find: (props) => isSet(props.find),
  findReplace: (props) => isObject(props.find) && props.find.replace === true,
  richCopy: (props) => props.copyFormat === 'rich',
  scrollHint: (props) => isSet(props.scrollHint),
  totalRow: (props) => isSet(props.totalRow),
  pinnedRows: (props) => hasItems(props.pinnedTopRows) || hasItems(props.pinnedBottomRows),
  columnGroups: (props) => hasItems(props.columnGroups),
  // 見出しのフィルター欄。enableColumnFilter={false} の表でも読む(欄は出しませんが、その組み合わせの開発時の注意は
  //   機能の部品が出すので、全部入りと同じに知らせるため)。
  headerFilters: (props) => isSet(props.headerFilters),
  imeDirectInput: (props) => props.imeDirectInput === true,
  selectSearch: (props) => someEditor(props, isSearchSelectEditor),
  // date の既定はカレンダー(2.0.0 / DC-1)なので、picker: 'native' でない date の列も使う。
  dateTimeEditors: (props) => someEditor(props, isDateTimeEditor),
  // 複数選択はセルの描き方(チップ)にも効く。
  multiSelect: (props) => someEditor(props, isMultiSelectEditor),
  changeTracking: (props) => isSet(props.trackChanges) || props.onChangesChange !== undefined,
  diffView: (props) => isObject(props.trackChanges) && props.trackChanges.baseline !== undefined,
  rangeDecorations: (props) => hasItems(props.rangeDecorations),
  newRow: (props) => isSet(props.newRow),
  pagination: (props) => isSet(props.pagination),
  cellSpan: (props) => props.columns.some((column) => isSet(column.spanRows) || typeof column.colSpan === 'function'),
  // validateRow はセル単位の表のまとめて書く操作でも見る(1.20.0)。
  rowEdit: (props) =>
    props.editMode === 'row' ||
    props.validateRow !== undefined ||
    props.onRowEditStart !== undefined ||
    props.onRowEditStop !== undefined,
  advancedFilter: (props) => props.enableAdvancedFilter === true,
  // ハンドルの print() は呼ばれたときに読む(入口が受ける)。ここは Ctrl+P の印刷だけ。
  print: (props) => props.printShortcut === true,
  // getContextMenuItems は標準の項目の名前を返せるので、自分の項目の表でも使うとみなす(戻り値は描く前に分からない)。
  //   タッチ操作(touch)の長押しのメニューの切り取り・コピー・貼り付け・消すも、中身は標準の項目。
  standardContextMenu: (props) =>
    props.enableContextMenu === 'standard' ||
    (props.enableContextMenu === true && props.getContextMenuItems !== undefined) ||
    props.touch === true,
  cellNotes: (props) => props.cellNotes !== undefined || props.onCellNotesChange !== undefined,
  touch: (props) => props.touch === true,
  cardView: (props) => props.view === 'cards',
  conditionalFormat: (props) => props.columns.some((column) => column.conditionalFormat !== undefined),
  autoHeight: (props) => props.autoHeight === true,
  rowHeights: (props) => props.getRowHeight !== undefined,
  labelRow: (props) => props.labelRow !== undefined,
  // 列メニューのグループ化の入口は rowGroup を書いた列(false を含む)があれば出る(シェルと同じ)。serverSide では効かない。
  grouping: (props) => props.dataSource == null && props.columns.some((column) => column.rowGroup !== undefined),
  treeData: (props) => props.treeData !== undefined || props.onTreeRowOpenChange !== undefined,
  fillHandle: (props) => isSet(props.fillHandle),
  rowDrag: (props) => props.enableRowDrag === true,
  // 標準の項目('standard')もメニューの窓はこの機能。タッチ操作(touch)の長押しのメニューも、開閉はこの機能。
  contextMenu: (props) => isSet(props.enableContextMenu) || props.touch === true,
  serverSide: (props) => props.dataSource != null,
  // 書かなくても効く機能: 既定が有効なので、切った props があるときだけ読みません。
  excelShortcuts: (props) => props.excelShortcuts !== false,
  multiRangeSelection: (props) => props.multiRangeSelection !== false && props.enableRangeSelection !== false,
  motionExtras: (props) =>
    props.showCopyRange !== false || props.hoverHighlight === 'cross' || isSet(props.highlightChanges),
  filtering: (props) => props.enableColumnFilter !== false || props.enableGlobalFilter !== false,
  columnMenu: (props) => props.enableColumnMenu !== false,
  // 自動調整の入口は、列の境界のダブルクリック・列メニュー・autoSizeColumns です。
  columnAutosize: (props) =>
    props.enableColumnResize !== false ||
    props.enableColumnMenu !== false ||
    isSet(props.autoSizeColumns) ||
    props.columns.some((column) => column.resizable === true),
  columnReorder: (props) => props.onColumnsChange !== undefined,
  selectionAggregates: (props) =>
    props.showSelectionAggregates !== false &&
    (props.showBottomBar !== false || (props.showTopBar !== false && props.renderTopBar !== undefined)),
  // 開けるタブ(フィルター・列・並び替え)が 1 つも無ければ読みません。
  toolPanel: (props) =>
    props.enableColumnFilter !== false || props.enableColumnMenu !== false || props.enableSorting !== false,
  clipboard: () => true,
  // 編集できる列があるかはセルごとの関数でも決まるので、表が読み取り専用のときだけ読みません。
  cellEditor: (props) => props.readOnly !== true,
};

// 追加(段 9 / D3-02): 後から読む機能の命令的 API のメソッドです。機能を読み終わるまでは何もしないので、入口 /lazy のハンドルは
//   読む前に呼ばれたら開発時に 1 回知らせます(engine/featureSwap の guardHandle)。機能が無いと自分で知らせるメソッド
//   (変更の追跡・ツリーデータ・列のグループ・差分の表示・詳細フィルター)も入れます(その知らせは /lite の機能セットの話で、
//   読み込み中であることは言わないため)。フックの 4 つの機能は入口が最初からフックを持つ(機能セットに部品がある)ので入れません。
export const LAZY_FEATURE_METHODS: Partial<Record<LazyFeatureName, readonly string[]>> = {
  find: ['openFind', 'closeFind', 'findNext', 'findPrev'],
  findReplace: ['replaceNext', 'replaceAll'],
  pagination: ['setPage', 'setPageSize', 'getPageInfo'],
  newRow: ['focusNewRow', 'commitNewRow'],
  rowEdit: ['stopRowEdit'],
  // 変更(2.2.0 の実アプリの点検 D4-04): getCellNotes / setCellNotes は入れません(メモを使わない表では [] / 何もしないのが正しい
  //   答えで、読み込みの案内が合わなかった。メモを使う表で読み終わる前に呼ぶと [] / 書かない = ドキュメント)。
  cellNotes: ['openCellNote'],
  advancedFilter: ['openAdvancedFilter'],
  cardView: ['openCard', 'closeCard'],
  changeTracking: ['getChanges', 'markChangesSaved', 'revertChanges'],
  diffView: ['goToNextChange', 'goToPrevChange'],
  columnGroups: ['setColumnGroupOpen'],
  grouping: ['setGroupCollapsed', 'expandAllGroups', 'collapseAllGroups', 'getGroupRows'],
  treeData: ['setTreeRowOpen', 'expandAllTreeRows', 'collapseAllTreeRows'],
};

// props が使う、後から読む機能(LAZY_FEATURE_NAMES の順)。
export const resolveNeededLazyFeatures = (props: LazyFeatureNeedProps): LazyFeatureName[] =>
  LAZY_FEATURE_NAMES.filter((name) => NEEDS[name](props));

// 追加(2.8.0 / 2.1〜2.7 の総点検 L1-02): 最初の描画に関係しない機能です(人が操作したときに初めて効く)。表はこれらを待たずに描き、
//   届いたら差し込みます(ref も最初の effect から使える)。
const BACKGROUND_FEATURES: ReadonlySet<LazyFeatureName> = /* @__PURE__ */ new Set<LazyFeatureName>([
  'find',
  'findReplace',
  'richCopy',
  'scrollHint',
  'imeDirectInput',
  'selectSearch',
  'dateTimeEditors',
  'print',
  'standardContextMenu',
  'touch',
  'fillHandle',
  'contextMenu',
  'excelShortcuts',
  'multiRangeSelection',
  'motionExtras',
  'filtering',
  'columnMenu',
  'columnAutosize',
  'columnReorder',
  'selectionAggregates',
  'toolPanel',
  'clipboard',
  'cellEditor',
]);

export type LazyFeatureWait = {
  // 届くまで表を描かない(表ができた後なら loading を立てる)か。
  blocked: boolean;
  // 検索(と置換)がまだ届いていないか(その間に呼ばれた openFind() は、届いたら開く)。
  findPending: boolean;
  // フィルターが届いていない(絞り込みが掛かっている間だけ、シェルが読み込み中として扱う)。
  filterPending: boolean;
  // 複数の範囲が届いていない(ハンドルの selectRanges を控える)。
  rangesPending: boolean;
};

// 表を作るときの状態(initialState)に絞り込みがあるか。
const hasInitialFilter = (initialState: unknown): boolean => {
  const filters = isObject(initialState) ? initialState.filters : undefined;
  if (!isObject(filters)) {
    return false;
  }
  return (
    (typeof filters.globalText === 'string' && filters.globalText.trim() !== '') ||
    (isObject(filters.columnFilters) && Object.keys(filters.columnFilters).length > 0) ||
    isSet(filters.advancedFilter)
  );
};

// 書かなくても効く機能のうち、最初の描画に出る使い方をしている間だけ待つもの。
const blocksFirstPaint = (name: LazyFeatureName, props: LazyFeatureNeedProps): boolean =>
  !BACKGROUND_FEATURES.has(name) ||
  (name === 'filtering' &&
    (props.showFilterChipBar === true || isSet(props.headerFilters) || hasInitialFilter(props.initialState))) ||
  (name === 'columnAutosize' && isSet(props.autoSizeColumns));

// 追加(2027-01-01): 届くまで画面を開けないエディタの機能です(無いまま開くと別のエディタになる)。編集の開始は止めず、基本の部品
//   'cellEditor' と同じに届くまで打った文字を控えます(両版の LateCellEditorLayer。それまでは編集の開始を止め、打った文字を捨てていた)。
export const resolveLateEditorFeature = (
  editor: Parameters<typeof isSearchSelectEditor>[0] & Parameters<typeof isDateTimeEditor>[0],
): 'selectSearch' | 'dateTimeEditors' | undefined =>
  isSearchSelectEditor(editor) ? 'selectSearch' : isDateTimeEditor(editor) ? 'dateTimeEditors' : undefined;

// 足りない機能を、待ち方に分けます。
export const resolveLazyFeatureWait = (
  missing: readonly LazyFeatureName[],
  props: LazyFeatureNeedProps,
): LazyFeatureWait => ({
  blocked: missing.some((name) => blocksFirstPaint(name, props)),
  findPending: missing.includes('find') || missing.includes('findReplace'),
  filterPending: missing.includes('filtering'),
  rangesPending: missing.includes('multiRangeSelection'),
});

// 追加(2.8.0 / L1-06・L2-04): 骨組みに出す行の数です(表ができたときに下の中身が動かないよう、出す行の数に合わせる)。行の数が
//   分からない(サーバーの行・まだ 0 行)ときは undefined = 本体の見える高さから決めます。
export const resolveLazyPlaceholderRowCount = (props: {
  rows?: readonly unknown[] | undefined;
  dataSource?: unknown;
  pagination?: unknown;
}): number | undefined => {
  const count = props.dataSource == null ? (props.rows?.length ?? 0) : 0;
  if (count === 0) {
    return undefined;
  }
  const options = props.pagination;
  if (!isSet(options)) {
    return count;
  }
  const pageSize = isObject(options) && typeof options.pageSize === 'number' ? options.pageSize : 50;
  return Math.min(count, Math.max(1, Math.floor(pageSize)));
};

// 追加(2.7.1 / 2.1〜2.7 の総点検 L1-01・L2-01): 読めないと書く値や書ける所の意味が変わる機能です(行の検査・未保存の追跡・ラベル行・
//   木の集計・結合した行への書き込み・配列や時刻の値のエディタ・サーバーの行)。どれかを読めなかった表は、その機能なしで値を
//   書かせず読み取り専用にします(これまでは検査や追跡が黙って外れた表をそのまま編集できた)。
const WRITE_GUARD_FEATURES: ReadonlySet<LazyFeatureName> = /* @__PURE__ */ new Set<LazyFeatureName>([
  'rowEdit',
  'changeTracking',
  'diffView',
  'labelRow',
  'treeData',
  'cellSpan',
  'multiSelect',
  'dateTimeEditors',
  'selectSearch',
  'serverSide',
  'cellEditor',
]);

// 読めなかった機能があるときに表をどう止めるか。サーバーの行を読む機能が無い表は、「表示する行がありません」と出すと行が無いように
//   見えるので、読み込み中のままにします。初めから絞り込みのある表がフィルターを読めなかったときも同じです(絞り込んでいない行を
//   正しい結果に見せない・その行へ書かない)。
export const resolveLostFeatureLock = (
  lost: readonly LazyFeatureName[],
  props: Pick<LazyFeatureNeedProps, 'initialState'>,
): { readOnly: boolean; loading: boolean } => ({
  readOnly: lost.some((name) => WRITE_GUARD_FEATURES.has(name)),
  loading: lost.includes('serverSide') || (lost.includes('filtering') && hasInitialFilter(props.initialState)),
});

// 読み込みの失敗の知らせです(本番でも出す。日本語の行と英語の行の 2 行)。
export const reportLazyFeatureLoadError = (names: readonly LazyFeatureName[], error: unknown): void => {
  const list = names.join(', ');
  const { readOnly } = resolveLostFeatureLock(names, {});
  console.error(
    `[SpreadsheetGrid] 機能を読み込めませんでした(${list})。この表はその機能なしで描きます${readOnly ? '(誤った値を書かないよう、読み取り専用にします)' : ''}。\n` +
      `[SpreadsheetGrid] Failed to load the feature(s) ${list}. This grid renders without them${readOnly ? ' and is read-only to avoid writing wrong values' : ''}.`,
    error,
  );
};

export type LazyFeatureLoader<N extends string, P> = {
  // 読み込んだ機能の部品(読み込むたびに新しいオブジェクト。読み込みが無ければ同じ参照)。
  getSnapshot: () => Readonly<Partial<Record<N, P>>>;
  subscribe: (listener: () => void) => () => void;
  // 名前の機能を読みます(読み込み済みは読まない)。失敗した機能は少し待って 1 回だけ読み直します。1 つでも失敗したら reject(読めたものは入る)。
  load: (names: readonly N[]) => Promise<void>;
};

export const createLazyFeatureLoader = <N extends string, P>(
  loaders: { readonly [K in N]: () => Promise<P> },
  retryDelayMs = 1000,
): LazyFeatureLoader<N, P> => {
  const store = createValueStore<Readonly<Partial<Record<N, P>>>>({} as Readonly<Partial<Record<N, P>>>);
  const pending = new Map<N, Promise<void>>();
  const loadOne = (name: N): Promise<void> => {
    if (store.getSnapshot()[name] !== undefined) {
      return Promise.resolve();
    }
    let promise = pending.get(name);
    if (promise === undefined) {
      promise = loaders[name]()
        // 追加(2.8.0): 一時的に通信が切れただけのことが多いので、少し待って 1 回だけ読み直します。
        .catch(async () => {
          await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
          return loaders[name]();
        })
        .then(
          (part) => {
            pending.delete(name);
            store.setSnapshot({ ...store.getSnapshot(), [name]: part });
          },
          (error: unknown) => {
            pending.delete(name);
            throw error;
          },
        );
      pending.set(name, promise);
    }
    return promise;
  };
  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    load: async (names) => {
      const results = await Promise.allSettled(names.map(loadOne));
      const failed = results.find((result): result is PromiseRejectedResult => result.status === 'rejected');
      if (failed !== undefined) {
        throw failed.reason;
      }
    },
  };
};

// 追加(2.9.0 / 2.8.0 の総点検 V1-04): 1 つの表が足りない機能を読む係です。いくつかの機能を同時に読んでいて 1 つが失敗している
//   とき、ほかの機能が届くたびに足りない機能が変わって描き直しになるので、そのたびに頼むと失敗した機能だけ何度も読み直して
//   いました(2 → 12 回)。この表がもう読み始めた機能は、結果が出るまで重ねて頼みません。
export type LazyFeatureRequests<N extends string> = {
  // 足りない機能を読みます。読めなかった機能があれば onLost を 1 回呼びます(表を外した後は呼ばない)。
  request: (names: readonly N[], onLost: (lost: N[], error: unknown) => void) => void;
  // 表につなぎます(戻り値で外す。StrictMode の付け直しで、もう一度つなげる)。
  connect: () => () => void;
};

export const createLazyFeatureRequests = <N extends string, P>(loader: LazyFeatureLoader<N, P>): LazyFeatureRequests<N> => {
  const requested = new Set<N>();
  let connected = false;
  return {
    request: (names, onLost) => {
      const fresh = names.filter((name) => !requested.has(name));
      if (fresh.length === 0) {
        return;
      }
      for (const name of fresh) {
        requested.add(name);
      }
      const settle = () => {
        for (const name of fresh) {
          requested.delete(name);
        }
      };
      loader.load(fresh).then(settle, (error: unknown) => {
        settle();
        const snapshot = loader.getSnapshot();
        const lost = fresh.filter((name) => snapshot[name] === undefined);
        if (connected && lost.length > 0) {
          onLost(lost, error);
        }
      });
    },
    connect: () => {
      connected = true;
      return () => {
        connected = false;
      };
    },
  };
};