// 追加(1.21.0 / 印刷): ハンドルの print() の実体です(機能 print の部品。React 版・Solid 版で共通)。
//   - 表の元はエクスポートと同じ範囲の解決(engine/exportCommands の buildPrintSource)。'view' = 絞り込み・並べ替えの後のすべての行
//     (ツリーと行グルーピングはすべて開いた形)、'selection' = 選んだ範囲、'page' = 今のページ。
//   - 5,000 行を超えたら確かめてから(グリッドの上の小さな画面)、50,000 行を超えたら印刷せずにセルの近くの案内。
//   - 印刷用のページを見えない枠に書いて、ブラウザの印刷の画面を開きます(PDF に保存もその画面から)。開けたら 'opened'
//     (印刷したかどうかはブラウザが教えないので分からない)。
import type { GridPrintOptions, GridPrintResult } from '../model/gridTypes.core';
import type { CellStyleContext, GridColumn } from '../model/gridTypes.unbound';
import type { GridApiArgs } from './gridApi';
import type { GroupingFeature } from './features';
import type { MultiRangeSelectionCore } from './multiRangeSelection';
import { createExportCommands } from './exportCommands';
import { createClipboardColorResolver } from '../logic/clipboardHtml';
import { DEFAULT_GRID_LOCALE_TEXT, formatLocaleText } from '../logic/localeText';
import { DEFAULT_ADVANCED_FILTER_LOCALE_TEXT, DEFAULT_PRINT_LOCALE_TEXT } from '../logic/localeTextOptionalFeatures';
import {
  PRINT_CONTENT_WIDTH_PX,
  buildPrintDocument,
  buildPrintSummary,
  buildPrintTable,
  type PrintDataRow,
} from '../logic/printDocument';
import { hideGridNotice, showGridNotice } from '../controllers/gridNotice';
import { openPrintConfirm, openPrintFrame, type PrintConfirm, type PrintFrame } from '../controllers/printController';

// この数を超えたら確かめてから印刷します(ユーザー判断の計画どおり)。
export const PRINT_CONFIRM_ROWS = 5_000;
// この数を超えたら印刷しません(ブラウザの印刷の画面が固まるため。CSV を勧める)。
export const PRINT_MAX_ROWS = 50_000;

// 次の描画の後(案内を画面に出してから重い処理へ進む)。
const nextPaint = (view: Window | null): Promise<void> =>
  new Promise((resolve) => {
    if (view && typeof view.requestAnimationFrame === 'function') {
      view.requestAnimationFrame(() => setTimeout(resolve, 0));
    } else {
      setTimeout(resolve, 0);
    }
  });

// 行の数の文字(3 桁区切り。案内と確かめの画面)。
const formatPrintCount = (count: number): string => count.toLocaleString();

export type PrintCommands = {
  print: (options?: GridPrintOptions) => Promise<GridPrintResult>;
  // グリッドを外したとき(開いている確認の画面を閉じ、枠を外す)。
  dispose: () => void;
};

export type PrintCommandsDeps = {
  grouping?: GroupingFeature | undefined;
  multiRange?: Pick<MultiRangeSelectionCore, 'planRangeJoin'> | undefined;
  // 詳細フィルターの機能があるか(要約の行に詳細フィルターの条件を書く)。
  advancedFilter?: boolean | undefined;
};

export const createPrintCommands = <T extends object,>(
  getArgs: () => GridApiArgs<T> | null,
  deps: PrintCommandsDeps = {},
): PrintCommands => {
  const exportCommands = createExportCommands<T>(getArgs, deps.grouping, deps.multiRange);
  let confirm: PrintConfirm | null = null;
  let frame: PrintFrame | null = null;
  let busy = false;

  const unavailable = (): GridPrintResult => ({ status: 'unavailable', rowCount: 0 });

  const run = async (options: GridPrintOptions | undefined): Promise<GridPrintResult> => {
    const s = getArgs();
    const shell = s?.scrollContainerRef.current?.closest<HTMLElement>('.ssg-shell') ?? null;
    if (!s || !shell || typeof window === 'undefined' || !exportCommands.buildPrintSource) {
      return unavailable();
    }
    const texts = { ...DEFAULT_ADVANCED_FILTER_LOCALE_TEXT, ...DEFAULT_PRINT_LOCALE_TEXT, ...(s.localeTexts ?? DEFAULT_GRID_LOCALE_TEXT) };
    const scope = options?.scope ?? 'view';
    const source = exportCommands.buildPrintSource({
      scope,
      columns: options?.columns,
      includeTotalRow: options?.includeTotalRow !== false,
      maxRows: PRINT_MAX_ROWS,
    });
    if (typeof source === 'number') {
      showGridNotice(
        shell,
        null,
        formatLocaleText(texts.printTooMany, { count: formatPrintCount(source), limit: formatPrintCount(PRINT_MAX_ROWS) }),
      );
      return { status: 'tooMany', rowCount: source };
    }
    // 行の数はデータの行だけ(固定行・合計行・ラベル行・小計の行は数えない)。データの行が無ければ印刷しない。
    const dataCount = source === null ? 0 : source.rows.reduce((count, row) => (row.kind === 'data' ? count + 1 : count), 0);
    if (source === null || source.columns.length === 0 || dataCount === 0) {
      showGridNotice(shell, null, texts.printEmpty);
      return { status: 'empty', rowCount: 0 };
    }
    hideGridNotice(shell);
    if (dataCount > PRINT_CONFIRM_ROWS) {
      confirm?.cancel();
      const current = openPrintConfirm(shell, texts, formatPrintCount(dataCount));
      confirm = current;
      const ok = await current.promise;
      if (confirm === current) {
        confirm = null;
      }
      if (!ok || getArgs() === null) {
        return { status: 'cancelled', rowCount: dataCount };
      }
      // 行の多い表は、印刷の画面が開くまでブラウザが表の全体を並べる間(数秒)画面が止まるので、先に案内を描かせる(AF1-02)。
      showGridNotice(shell, null, texts.printPreparing);
      await nextPaint(shell.ownerDocument.defaultView);
      hideGridNotice(shell);
      if (getArgs() === null) {
        return { status: 'cancelled', rowCount: dataCount };
      }
    }
    const colors = createClipboardColorResolver(shell);
    let html: string;
    try {
      const stats = s.print?.getConditionalFormatStats?.();
      const offset = source.rowIndexOffset;
      const table = buildPrintTable<T>({
        source,
        columnGroupTree: options?.includeColumnGroups === false ? null : s.columnGroupTree,
        conditionalFormat: stats
          ? {
              stats,
              chipContext: (row: PrintDataRow<T>, column: GridColumn<T>, value: unknown): CellStyleContext<T> => ({
                row: row.row,
                rowIndex: row.index + offset,
                sourceRowIndex: row.index,
                rowKey: row.rowKey ?? row.index,
                colIndex: source.columns.indexOf(column),
                value,
                column,
                isActive: false,
                isSelected: false,
                isEditing: false,
                readOnly: s.readOnly === true,
              }),
            }
          : undefined,
        treeColumnKey: s.treeData?.columnKey,
        separator: s.localeTexts?.multiSelectSeparator,
        colors,
        texts,
      });
      const uiState = s.getUiState?.() ?? s.uiState;
      const summary =
        options?.summary === false
          ? undefined
          : buildPrintSummary<T>({
              filters: uiState.filters,
              columns: s.columns,
              globalFilter: s.print?.globalFilter === true,
              advancedFilter: deps.advancedFilter === true && s.print?.advancedFilter === true,
              rowCount: dataCount,
              unloadedRows: source.unloadedRows,
              now: new Date(),
              texts,
            });
      const orientation = options?.orientation === 'landscape' ? 'landscape' : 'portrait';
      const doc = shell.ownerDocument;
      html = buildPrintDocument({
        table: table.html,
        title: options?.title,
        summary,
        orientation,
        lang: doc.documentElement.lang || undefined,
        fontFamily: doc.defaultView?.getComputedStyle(shell).fontFamily || undefined,
        colors: {
          text: colors.text('var(--ssg-cell-text)'),
          muted: colors.background('var(--ssg-header-bg)'),
          faint: colors.text('var(--ssg-header-text)'),
        },
      });
      frame?.remove();
      frame = openPrintFrame(doc, html, PRINT_CONTENT_WIDTH_PX[orientation], table.sample);
    } finally {
      colors.dispose();
    }
    return frame.opened ? { status: 'opened', rowCount: dataCount } : unavailable();
  };

  return {
    // 1 度に 1 つ(確かめている間の 2 回目は 'cancelled')。
    print: async (options) => {
      if (busy) {
        return { status: 'cancelled', rowCount: 0 };
      }
      busy = true;
      try {
        return await run(options);
      } finally {
        busy = false;
      }
    },
    dispose: () => {
      confirm?.cancel();
      confirm = null;
      frame?.remove();
      frame = null;
    },
  };
};