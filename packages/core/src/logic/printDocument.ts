// 追加(1.21.0 / 印刷): 印刷の表と、隠した枠に書く印刷用のページです(機能 print の部品。React 版・Solid 版で共通)。
//   - 表は書式つきのコピー(logic/clipboardHtml)と同じ作り: 画面と同じ文字(valueFormatter / エディタの種類で決まる文字)・
//     罫線・寄せ・条件付き書式のカラースケールと状態チップの色・結合。見出しは <thead> に入れて各ページに繰り返します。
//   - 画面に出ているほかの行も入れます: ラベル行(1 つの文字なら表の幅いっぱいの帯)・行グルーピングの小計の行・固定行・
//     合計行(どれも太字か薄い地)。ツリーデータの木の列は深さぶん字下げします。
//   - 色はライトの色(表がダークでも。紙は白い)で、印刷でも地の色を出します(print-color-adjust: exact。ユーザー判断 8 A)。
//   - 紙の幅に収める(ユーザー判断 6 A): 文字の列は折り返し、数・日付は折り返さない。それでも入らなければ文字を小さくする
//     (controllers/printController が測る)。
import type {
  CellStyleContext,
  GridColumn,
  GridExportCellSpan,
  GridFilterState,
  GridRowKey,
  TotalRowCellKind,
} from '../model/gridTypes.unbound';
import type { GridLocaleText } from '../model/gridTypes.core';
import { describeAdvancedFilter, type AdvancedFilterSummaryLocaleText } from './advancedFilterSummary';
import { isActiveColumnFilterValue } from './filtering';
import { createColumnFilterDescribeOptions, describeColumnFilterValue } from './filterSummary';
import { formatLocaleText } from './localeTextFilters';
import {
  buildClipboardBodyRow,
  buildClipboardHeaderRows,
  createClipboardTableStyle,
  type ClipboardHtmlColors,
  type ClipboardHtmlRow,
  type ClipboardHtmlSpan,
} from './clipboardHtml';
import type { ColumnGroupTree } from './columnGroupCells';
import type { ConditionalFormatStatsMap } from './conditionalFormatStats';
import {
  formatTotalRowCellText,
  resolveTotalRowCaption,
  type TotalRowCaptionLocaleText,
  type TotalRowCells,
} from './totalRow';
import { resolveClipboardHeaderLayout } from '../utils/clipboard';

// 印刷の表の元の 1 行(engine/exportCommands の buildPrintSource が作る)。
//   - data  : データの行(index は範囲の解決の番号 = 結合・チップの文脈に使う。level / aggregates はツリーデータの深さと親の集計)。
//   - pinned: 固定行(行のオブジェクト。条件付き書式は付けない = 画面と同じ)。
//   - label : ラベル行(full なら表の幅いっぱいの帯で texts[0])。
//   - group : 行グルーピングの小計の行(texts はエクスポートと同じ文字、aggregates は集計の列の生の値 = 画面のグループ行と
//     同じ書式で書く。集計の無い列は undefined)。
//   - total : 合計行(列の key → 集計。label は合計行の見出し)。
export type PrintSourceRow<T> =
  | {
      kind: 'data';
      row: T;
      index: number;
      rowKey: GridRowKey | null;
      level: number | null;
      aggregates: Record<string, unknown> | undefined;
    }
  | { kind: 'pinned'; row: T }
  | { kind: 'label'; texts: string[]; full: boolean }
  | { kind: 'group'; texts: string[]; aggregates?: readonly unknown[] | undefined }
  | { kind: 'total'; cells: TotalRowCells; label: string };

export type PrintSource<T extends object> = {
  columns: GridColumn<T>[];
  rows: PrintSourceRow<T>[];
  // 結合(rows と columns の中の位置。データの行どうしだけ)。
  cellSpans: GridExportCellSpan[];
  // serverSide で読み込んでいないために入れなかった行の数。
  unloadedRows: number;
  // ページ送りの今のページの先頭の通し番号('page' / 'selection' の index に足すと表の行の番号)。
  rowIndexOffset: number;
};

export type PrintDataRow<T> = Extract<PrintSourceRow<T>, { kind: 'data' }>;

export type PrintTableInput<T extends object> = {
  source: PrintSource<T>;
  // 列のグループ(見出しの段。無ければ列の名前の段だけ)。
  columnGroupTree: ColumnGroupTree | null | undefined;
  // 条件付き書式の機能があるときだけ(無ければ画面も素の表示なので色を書かない)。
  conditionalFormat?:
    | {
        stats: ConditionalFormatStatsMap;
        chipContext: (row: PrintDataRow<T>, column: GridColumn<T>, value: unknown) => CellStyleContext<T>;
      }
    | undefined;
  // ツリーデータの木の列の key(深さぶん字下げ)。
  treeColumnKey?: string | undefined;
  separator?: string | undefined;
  colors: ClipboardHtmlColors;
  texts: TotalRowCaptionLocaleText;
};

const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const cellHtml = (text: string): string => escapeHtml(text).replace(/\r\n?|\n/g, '<br>');

// 印刷の表の行の目印(印刷用のページの <style> が太字と地の色を当てる)。
export const PRINT_ROW_CLASS = {
  pinned: 'ssg-print-pinned',
  label: 'ssg-print-label',
  group: 'ssg-print-group',
  total: 'ssg-print-total',
} as const;

const withRowClass = (rowHtml: string, className: string): string => rowHtml.replace(/^<tr>/, `<tr class="${className}">`);

// 印刷の結合の縦の長さの上限(行)。長い結合は上限ごとに分け、分けた所でも値を書きます。
//   ブラウザは結合した行を 1 つの塊として扱い、ページに入らないと塊ごと次のページへ送るので、1 ページ目が空になったり、
//   続きのページの結合のセルが空になったりしていた(AF3-01)。
export const PRINT_ROW_SPAN_CHUNK = 8;
// 紙の幅に収めるときに測る見本の表の、先頭から入れる行の数(ほかに列ごとに一番長い文字の行を入れる)。
export const PRINT_SAMPLE_HEAD_ROWS = 20;

// セルの中身(エスケープした文字と <br>)の幅の見積もり: 行に分けて一番長い行の、全角を 2・ほかを 1 と数えた長さ。
const estimateCellWidth = (inner: string): number => {
  let max = 0;
  for (const line of inner.split('<br>')) {
    let width = 0;
    for (const char of line.replace(/&(?:#\d+|\w+);/g, '_')) {
      width += (char.codePointAt(0) ?? 0) >= 0x2e80 ? 2 : 1;
    }
    if (width > max) {
      max = width;
    }
  }
  return max;
};

const TD_PATTERN = /<td([^>]*)>([^<]*(?:<br>[^<]*)*)<\/td>/g;

export type PrintTable = {
  // 印刷する表。
  html: string;
  // 紙の幅に収めるときに測る見本の表(見出し + 先頭の行 + 列ごとに一番長い文字の行。結合は縦に結ばない)。
  //   行の多い表の全体を何度も測ると画面が止まるので、見本で文字の大きさを決める(AF1-02)。
  sample: string;
};

// 印刷の表(<table> 1 つ)と、測る見本の表。
export const buildPrintTable = <T extends object,>(input: PrintTableInput<T>): PrintTable => {
  const { source, columnGroupTree, conditionalFormat, treeColumnKey, separator, colors, texts } = input;
  const { columns, rows } = source;
  const width = columns.length;
  const style = createClipboardTableStyle(colors, true);
  const header = resolveClipboardHeaderLayout(columnGroupTree, columns);
  const head = buildClipboardHeaderRows(header, columns, (key) => columnGroupTree?.groups.get(key)?.definition.headerAlign, style);
  const thead = head.length > 0 ? `<thead>${head.join('')}</thead>` : '';

  // 結合(rows の中の位置)。左上のセルは rowspan / colspan、隠れたセルは書かない。縦の結合は PRINT_ROW_SPAN_CHUNK 行ごとに
  //   分ける(分けた所の左上のセルにその行の値。spanRows の結合は値が同じ)。見本は 1 行ずつ(縦に結ばない)。
  let spans: ((rowIndex: number, colIndex: number) => ClipboardHtmlSpan) | undefined;
  let sampleSpans: ((rowIndex: number, colIndex: number) => ClipboardHtmlSpan) | undefined;
  if (source.cellSpans.length > 0) {
    const cells = new Map<number, ClipboardHtmlSpan>();
    const flat = new Map<number, ClipboardHtmlSpan>();
    for (const span of source.cellSpans) {
      const end = span.row + span.rowSpan;
      for (let row = span.row; row < end; row += 1) {
        for (let col = span.col; col < span.col + span.colSpan; col += 1) {
          cells.set(row * width + col, 'covered');
          flat.set(row * width + col, 'covered');
        }
        if ((row - span.row) % PRINT_ROW_SPAN_CHUNK === 0) {
          const rowSpan = Math.min(PRINT_ROW_SPAN_CHUNK, end - row);
          cells.set(row * width + span.col, rowSpan > 1 || span.colSpan > 1 ? { rowSpan, colSpan: span.colSpan } : null);
        }
        flat.set(row * width + span.col, span.colSpan > 1 ? { rowSpan: 1, colSpan: span.colSpan } : null);
      }
    }
    spans = (rowIndex, colIndex) => cells.get(rowIndex * width + colIndex) ?? null;
    sampleSpans = (rowIndex, colIndex) => flat.get(rowIndex * width + colIndex) ?? null;
  }

  // データの行の ClipboardHtmlRow から印刷の行を引く(チップの文脈と字下げ)。
  const dataByEntry = new Map<ClipboardHtmlRow<T>, PrintDataRow<T>>();
  const dataInput = {
    columns,
    separator,
    spans,
    colors,
    conditionalFormat: conditionalFormat
      ? {
          stats: conditionalFormat.stats,
          chipContext: (entry: ClipboardHtmlRow<T>, column: GridColumn<T>, value: unknown) =>
            conditionalFormat.chipContext(dataByEntry.get(entry)!, column, value),
        }
      : undefined,
    indent:
      treeColumnKey === undefined
        ? undefined
        : (entry: ClipboardHtmlRow<T>, column: GridColumn<T>) =>
            column.key === treeColumnKey ? (dataByEntry.get(entry)?.level ?? 0) : 0,
  };
  const dataRowHtml = (item: PrintDataRow<T>, rowIndex: number, rowSpans: typeof spans) => {
    const entry: ClipboardHtmlRow<T> = { row: item.row, viewIndex: item.index, aggregates: item.aggregates };
    dataByEntry.set(entry, item);
    const html = buildClipboardBodyRow({ ...dataInput, spans: rowSpans }, style, entry, rowIndex);
    dataByEntry.delete(entry);
    return html;
  };
  const plainInput = { columns, separator, colors };
  const pad = 'padding:4px 8px;';
  // 集計のセル(合計行・小計の行)は数のセルと同じく折り返さない(AF1-01)。
  const NO_WRAP = 'white-space:nowrap;';
  const cell = (text: string, align: string, attrs = '', extraStyle = '') =>
    `<td${attrs} style='${pad}${style.borderStyle}${extraStyle}text-align:${align};'>${cellHtml(text)}</td>`;
  // 集計のセル(合計行・小計の行。画面と同じ書式で、合計以外は種類を前に付ける)。
  const aggregateText = (column: GridColumn<T>, value: unknown, kind: TotalRowCellKind) => {
    const caption = resolveTotalRowCaption(kind, texts);
    const text = formatTotalRowCellText(column, { value, kind });
    return caption === undefined || text === '' ? text : `${caption} ${text}`;
  };

  // 見本に入れる行: 列ごとに一番長い文字の行(セルの文字から見積もる)と、表の幅いっぱいの一番長いラベル行。
  const bestWidth: number[] = new Array<number>(width).fill(-1);
  const bestRow: number[] = new Array<number>(width).fill(-1);
  let longestLabel = -1;
  let longestLabelWidth = -1;
  const measureRow = (rowHtml: string, rowIndex: number, rowSpans: typeof spans) => {
    TD_PATTERN.lastIndex = 0;
    let col = 0;
    let match: RegExpExecArray | null;
    while ((match = TD_PATTERN.exec(rowHtml)) !== null) {
      while (col < width && rowSpans?.(rowIndex, col) === 'covered') {
        col += 1;
      }
      if (col >= width) {
        break;
      }
      const cellWidth = estimateCellWidth(match[2] ?? '');
      if (cellWidth > bestWidth[col]!) {
        bestWidth[col] = cellWidth;
        bestRow[col] = rowIndex;
      }
      const colSpan = /colspan="(\d+)"/.exec(match[1] ?? '');
      col += colSpan ? Number(colSpan[1]) : 1;
    }
  };

  const body: string[] = [];
  rows.forEach((item, rowIndex) => {
    let rowHtml: string;
    switch (item.kind) {
      case 'data':
        rowHtml = dataRowHtml(item, rowIndex, spans);
        measureRow(rowHtml, rowIndex, spans);
        break;
      case 'pinned':
        rowHtml = withRowClass(
          buildClipboardBodyRow(plainInput, style, { row: item.row, viewIndex: rowIndex }, rowIndex),
          PRINT_ROW_CLASS.pinned,
        );
        measureRow(rowHtml, rowIndex, undefined);
        break;
      case 'label':
        if (item.full) {
          rowHtml = `<tr class="${PRINT_ROW_CLASS.label}">${cell(item.texts[0] ?? '', 'left', columns.length > 1 ? ` colspan="${columns.length}"` : '')}</tr>`;
          const labelWidth = estimateCellWidth(cellHtml(item.texts[0] ?? ''));
          if (labelWidth > longestLabelWidth) {
            longestLabelWidth = labelWidth;
            longestLabel = rowIndex;
          }
        } else {
          rowHtml = `<tr class="${PRINT_ROW_CLASS.label}">${columns.map((column, col) => cell(item.texts[col] ?? '', column.align ?? 'left')).join('')}</tr>`;
          measureRow(rowHtml, rowIndex, undefined);
        }
        break;
      case 'group':
        rowHtml = `<tr class="${PRINT_ROW_CLASS.group}">${columns
          .map((column, col) => {
            const aggregate = item.aggregates?.[col];
            return aggregate === undefined
              ? cell(item.texts[col] ?? '', column.align ?? 'left')
              : cell(
                  aggregateText(column, aggregate, typeof column.aggFunc === 'string' ? column.aggFunc : 'custom'),
                  column.align ?? 'right',
                  '',
                  NO_WRAP,
                );
          })
          .join('')}</tr>`;
        measureRow(rowHtml, rowIndex, undefined);
        break;
      case 'total': {
        const first = columns[0];
        // 上の太線はセルの style に書きます(罫線を style に書くので、<style> の規則では上書きできない)。
        const thick = 'border-top-width:2px;';
        const cells = columns.map((column) => {
          const total = item.cells.get(column.key);
          if (!total) {
            return cell(column === first ? item.label : '', column === first ? 'left' : (column.align ?? 'left'), '', thick);
          }
          return cell(aggregateText(column, total.value, total.kind), column.align ?? 'right', '', thick + NO_WRAP);
        });
        rowHtml = `<tr class="${PRINT_ROW_CLASS.total}">${cells.join('')}</tr>`;
        measureRow(rowHtml, rowIndex, undefined);
        break;
      }
    }
    body.push(rowHtml);
  });

  const picked = new Set<number>();
  for (let index = 0; index < Math.min(PRINT_SAMPLE_HEAD_ROWS, rows.length); index += 1) {
    picked.add(index);
  }
  for (const index of bestRow) {
    if (index >= 0) {
      picked.add(index);
    }
  }
  if (longestLabel >= 0) {
    picked.add(longestLabel);
  }
  const sampleRows: string[] = [];
  for (const index of [...picked].sort((a, b) => a - b)) {
    const item = rows[index]!;
    // データの行は縦に結ばずに書き直す(見本の行どうしは隣り合わないので、縦の結合を残すと列がずれる)。
    sampleRows.push(item.kind === 'data' && sampleSpans ? dataRowHtml(item, index, sampleSpans) : body[index]!);
  }
  return {
    html: `<table class="ssg-print-table">${thead}<tbody>${body.join('')}</tbody></table>`,
    sample: `<table class="ssg-print-table">${thead}<tbody>${sampleRows.join('')}</tbody></table>`,
  };
};

// 印刷の表だけ(<table> 1 つ)。
export const buildPrintTableHtml = <T extends object,>(input: PrintTableInput<T>): string => buildPrintTable(input).html;

// ── ページ ──────────────────────────────────────────

// 紙の幅に収めるときの、印刷できる幅の見積もり(CSS の px = 1/96 インチ。余白 10mm ずつ)。A4 と Letter の狭い方。
//   縦: A4 190mm ≒ 718px(Letter 740px)/ 横: Letter 259mm ≒ 980px(A4 1047px)。
export const PRINT_CONTENT_WIDTH_PX = { portrait: 718, landscape: 980 } as const;
// 文字の大きさ(px)。最初は 12px で、入らなければ 1px ずつ 7px まで小さくする(controllers/printController)。
export const PRINT_FONT_SIZES = [12, 11, 10, 9, 8, 7] as const;

export type PrintDocumentInput = {
  table: string;
  title?: string | undefined;
  summary?: string | undefined;
  orientation: 'portrait' | 'landscape';
  lang?: string | undefined;
  // 表と同じ字体(グリッドの font-family。無ければ既定の字体)。
  fontFamily?: string | undefined;
  // 地と文字の色(ライト)・薄い地(固定行・小計の行・ラベル行)・要約の文字の色。#rrggbb か null。
  colors: { text: string | null; muted: string | null; faint: string | null };
};

// 印刷用のページ(<!DOCTYPE html> から)。
export const buildPrintDocument = (input: PrintDocumentInput): string => {
  const { table, title, summary, orientation, lang, fontFamily, colors } = input;
  const font = fontFamily && !/[<>{}]/.test(fontFamily) ? fontFamily : 'system-ui, sans-serif';
  const muted = colors.muted ?? '#f1f5f9';
  const css = [
    `@page { size: ${orientation}; margin: 10mm; }`,
    '* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }',
    `html, body { margin: 0; padding: 0; background: #ffffff; color: ${colors.text ?? '#0f172a'}; }`,
    `body { font-family: ${font}; font-size: ${PRINT_FONT_SIZES[0]}px; line-height: 1.4; }`,
    '.ssg-print-title { font-size: 1.5em; font-weight: bold; margin: 0 0 4px; }',
    `.ssg-print-summary { font-size: 0.9em; margin: 0 0 8px; color: ${colors.faint ?? '#475569'}; }`,
    '.ssg-print-table { border-collapse: collapse; width: auto; max-width: 100%; font-size: inherit; }',
    '.ssg-print-table thead { display: table-header-group; }',
    '.ssg-print-table tr { break-inside: avoid; page-break-inside: avoid; }',
    // 長い語だけを途中で折る(anywhere は最小の幅も細くするので、英語の語が途中で切れ、字を小さくする前に折り返した。AF2-02)。
    '.ssg-print-table td, .ssg-print-table th { overflow-wrap: break-word; }',
    `.${PRINT_ROW_CLASS.pinned} td, .${PRINT_ROW_CLASS.group} td, .${PRINT_ROW_CLASS.label} td { background: ${muted}; }`,
    `.${PRINT_ROW_CLASS.group} td, .${PRINT_ROW_CLASS.label} td, .${PRINT_ROW_CLASS.total} td { font-weight: bold; }`,
  ].join('\n');
  return (
    `<!DOCTYPE html><html${lang ? ` lang="${escapeHtml(lang)}"` : ''}><head><meta charset="utf-8">` +
    `<title>${escapeHtml(title ?? '')}</title><style>${css}</style></head><body>` +
    (title ? `<h1 class="ssg-print-title">${escapeHtml(title)}</h1>` : '') +
    (summary ? `<p class="ssg-print-summary">${escapeHtml(summary)}</p>` : '') +
    `${table}</body></html>`
  );
};

// ── 要約の行 ──────────────────────────────────────────

export type PrintSummaryLocaleText = Readonly<
  Pick<
    GridLocaleText,
    | 'printSummaryRows'
    | 'printSummaryFilter'
    | 'printSummarySearch'
    | 'printSummaryPrinted'
    | 'printSummarySeparator'
    | 'printUnloaded'
  >
>;

// 印刷した日時(YYYY-MM-DD HH:mm。言語によらず読める形)。
export const formatPrintDate = (date: Date): string => {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

export type PrintSummaryInput<T extends object> = {
  filters: GridFilterState;
  // 列の名前と書き方(条件の列を引く。見えていない列も)。
  columns: readonly GridColumn<T>[];
  // 全体の検索が効く表か(enableGlobalFilter と機能)。
  globalFilter: boolean;
  // 詳細フィルターが効く表か(機能 advancedFilter)。
  advancedFilter: boolean;
  // 表の本体のデータの行の数(固定行・合計行・ラベル行・小計の行は数えない)と、読み込んでいないために入れなかった行の数。
  rowCount: number;
  unloadedRows: number;
  now: Date;
  texts: PrintSummaryLocaleText & AdvancedFilterSummaryLocaleText & Readonly<Pick<GridLocaleText, 'advancedFilterChipName'>>;
};

// 題名の下の要約の行(「絞り込み: 地域: "東京" を含む かつ 詳細: (…)・検索: "佐藤"・120 行・印刷 2026-12-14 10:30」)。
//   条件はチップと同じ文(列フィルター → 詳細フィルター。すべて「かつ」= ユーザー判断 1 A)。
export const buildPrintSummary = <T extends object,>(input: PrintSummaryInput<T>): string => {
  const { filters, columns, texts } = input;
  const byKey = new Map(columns.map((column) => [column.key, column]));
  const conditions: string[] = [];
  for (const [key, value] of Object.entries(filters.columnFilters)) {
    const column = byKey.get(key);
    if (!column || !isActiveColumnFilterValue(value)) {
      continue;
    }
    conditions.push(
      formatLocaleText(texts.advancedFilterCondition, {
        column: column.title || column.key,
        condition: describeColumnFilterValue(value, createColumnFilterDescribeOptions(column, texts)),
      }),
    );
  }
  if (input.advancedFilter) {
    const advanced = describeAdvancedFilter(filters.advancedFilter, columns, texts);
    if (advanced !== '') {
      conditions.push(
        `${texts.advancedFilterChipName}: ${conditions.length > 0 ? formatLocaleText(texts.conditionGrouped, { condition: advanced }) : advanced}`,
      );
    }
  }
  const parts: string[] = [];
  if (conditions.length > 0) {
    parts.push(
      formatLocaleText(texts.printSummaryFilter, {
        summary: conditions.reduce((first, second) => formatLocaleText(texts.conditionAnd, { first, second })),
      }),
    );
  }
  const search = input.globalFilter ? filters.globalText.trim() : '';
  if (search !== '') {
    parts.push(formatLocaleText(texts.printSummarySearch, { text: search }));
  }
  // 件数は 3 桁で区切った文字にして渡す(groupRowCount と同じ。英語の表も同じ文字を受け取る)。
  parts.push(formatLocaleText(texts.printSummaryRows, { count: input.rowCount.toLocaleString() }));
  if (input.unloadedRows > 0) {
    parts.push(formatLocaleText(texts.printUnloaded, { count: input.unloadedRows.toLocaleString() }));
  }
  parts.push(formatLocaleText(texts.printSummaryPrinted, { date: formatPrintDate(input.now) }));
  return parts.join(texts.printSummarySeparator);
};