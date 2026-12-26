// 追加(2.10.0 / タッチ操作 touch): セルの長押しで開くメニューの中身と置き場所を決めます(純ロジック。React 版・Solid 版の
//   view/TouchLayer と controllers/touchMenuPanels が使う)。
//   - 小さなバー: 選んだセルのすぐ上に「切り取り・コピー・貼り付け・消す」。残りの操作があれば最後に「›」で下からのシートへ。
//   - シート: 選んだセルの値と場所、同じ 4 つのボタン、右クリックのメニューの残りの項目、元に戻す / やり直す。
//   中身(文字・押せるか・押したときの処理)は右クリックの標準の項目(engine/standardContextMenu)と同じものを使います。
import type { GridColumn, GridContextMenuActionItem, GridContextMenuItem, GridContextMenuParams } from '../model/gridTypes.unbound';
import { isSyntheticColumnKey } from './detailRow';
import { collapseContextMenuSeparators } from './contextMenuItems';
import type { GridRowNumberer } from './gridBarSummary';
import { formatLocaleText } from './localeText';
import type { TouchLocaleText } from './localeTextTouch';
import { splitRangesIntoBands, toRangeRects } from './multiRangeSelection';

// バーに並べる 4 つの操作(この順)。名前は右クリックの標準の項目と同じ。
export const TOUCH_QUICK_NAMES = ['cut', 'copy', 'paste', 'clearContents'] as const;
export type TouchQuickName = (typeof TOUCH_QUICK_NAMES)[number];
export type TouchQuickAction = { name: TouchQuickName; item: GridContextMenuActionItem };

export type TouchMenuContent = {
  // 切り取り・コピー・貼り付け・消す(読み取り専用の表ではコピーだけ)。
  quick: readonly TouchQuickAction[];
  // 右クリックのメニューの残りの項目(quick と同じ操作は省く)。
  items: readonly GridContextMenuItem[];
  // 元に戻す / やり直す(スマホには Ctrl+Z が無い)。どちらもできないときは空。
  history: readonly GridContextMenuActionItem[];
  // シートの見出し(選んだセルの値か「12 セルを選択中」)と、その下の場所(「単価 ・ 3 行目」)。
  heading: string;
  detail: string;
};

// quick と同じ操作か(getContextMenuItems が標準の項目の名前や params.defaultItems を返したとき、シートに 2 つ並べない)。
const isSameAsQuick = (item: GridContextMenuItem, quick: readonly TouchQuickAction[]): boolean =>
  item.id !== undefined && quick.some((action) => action.item.id === item.id);

export const buildTouchMenu = (input: {
  quick: readonly TouchQuickAction[];
  items: readonly GridContextMenuItem[];
  history: { undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean } | null;
  heading: { heading: string; detail: string };
  texts: Pick<TouchLocaleText, 'touchUndo' | 'touchRedo'>;
}): TouchMenuContent | null => {
  const { quick, history, texts } = input;
  const items = collapseContextMenuSeparators(input.items.filter((item) => !isSameAsQuick(item, quick)));
  const historyItems: GridContextMenuActionItem[] =
    history !== null && (history.canUndo || history.canRedo)
      ? [
          { id: 'ssg-touch-undo', label: texts.touchUndo, disabled: !history.canUndo, onSelect: history.undo },
          { id: 'ssg-touch-redo', label: texts.touchRedo, disabled: !history.canRedo, onSelect: history.redo },
        ]
      : [];
  if (quick.length === 0 && items.length === 0 && historyItems.length === 0) {
    return null;
  }
  return { quick, items, history: historyItems, heading: input.heading.heading, detail: input.heading.detail };
};

// バーに出す操作(押せるものだけ。押せないものはシートに薄く出す)。
export const getTouchBarActions = (content: TouchMenuContent): TouchQuickAction[] =>
  content.quick.filter((action) => action.item.disabled !== true);

// バーとシートの線の絵(24 × 24 の path)。React 版と Solid 版で同じものを描きます。
export const TOUCH_ICON_PATHS = {
  cut: 'M8.2 15.6 17 4M15.8 15.6 7 4M9 18a2.6 2.6 0 1 1-5.2 0A2.6 2.6 0 0 1 9 18ZM20.2 18A2.6 2.6 0 1 1 15 18a2.6 2.6 0 0 1 5.2 0Z',
  copy: 'M9 8h9a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 18 21H9a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 9 8ZM16 5V4.5A1.5 1.5 0 0 0 14.5 3h-9A1.5 1.5 0 0 0 4 4.5v10A1.5 1.5 0 0 0 5.5 16',
  paste:
    'M9 4.5H6.5A1.5 1.5 0 0 0 5 6v13.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H15M9 3h6v3.5H9ZM8.5 11.5h7M8.5 15.5h5',
  clearContents: 'M8.5 6H20v12H8.5L3 12ZM11.5 9.5l5 5M16.5 9.5l-5 5',
  undo: 'M9 5 4 10l5 5M4.5 10H15a5 5 0 0 1 0 10h-3',
  redo: 'm15 5 5 5-5 5M19.5 10H9a5 5 0 0 0 0 10h3',
  more: 'm9 6 6 6-6 6',
  close: 'm7 7 10 10M17 7 7 17',
} as const;
export type TouchIconName = keyof typeof TOUCH_ICON_PATHS;

// 「›」を出すか(バーに出ない操作があるとき)。
export const hasMoreTouchActions = (content: TouchMenuContent): boolean =>
  content.items.length > 0 || content.history.length > 0;

// 区切りで分けた項目のまとまり(シートでは 1 つのまとまり = 1 枚の面)。
export const groupTouchMenuItems = <I extends { kind?: unknown }>(items: readonly I[]): I[][] => {
  const groups: I[][] = [];
  let current: I[] = [];
  for (const item of items) {
    if (item.kind === 'separator') {
      if (current.length > 0) {
        groups.push(current);
      }
      current = [];
      continue;
    }
    current.push(item);
  }
  if (current.length > 0) {
    groups.push(current);
  }
  return groups;
};

// ── シートの見出し ──

type HeadingTexts = Pick<
  TouchLocaleText,
  'touchEmptyCell' | 'touchSelectedCells' | 'touchRow' | 'touchRows' | 'touchColumns' | 'touchPosition'
>;

// 選んでいるものの名前。1 つのセルは値と場所、いくつかのセルは数と場所、行番号からは行の番号。
//   行の番号は行番号の列と同じ(ラベル行を飛ばした通し番号)、合成列(展開トグル・行の掴み手)は数えません。
export const describeTouchTarget = <T extends object,>(input: {
  params: GridContextMenuParams<T>;
  orderedColumns: readonly GridColumn<T>[];
  rowNumberer: GridRowNumberer;
  // 全体の行の数(列の選択のとき。全ページ)。
  rowCount: number;
  columnName: (column: GridColumn<T>) => string;
  // 押したセルの文字(画面に出ているもの)。
  cellText: string;
  texts: HeadingTexts;
}): { heading: string; detail: string } => {
  const { params, orderedColumns, rowNumberer, texts } = input;
  const { target } = params;
  const rowsText = (first: number, last: number) =>
    first === last ? formatLocaleText(texts.touchRow, { row: first }) : formatLocaleText(texts.touchRows, { first, last });
  const ownRow = rowNumberer.numberOf(target.rowIndex);
  const rects = params.isTargetSelected ? toRangeRects(params.selectionRanges, input.rowCount, orderedColumns.length) : [];
  const single = rects.length === 1 ? rects[0]! : null;
  if (target.type === 'rowHeader') {
    return {
      heading:
        single === null ? rowsText(ownRow, ownRow) : rowsText(rowNumberer.numberOf(single.r0), rowNumberer.lastNumberOf(single.r1)),
      detail: '',
    };
  }
  let count = 0;
  for (const band of splitRangesIntoBands(rects)) {
    let columns = 0;
    for (const [start, end] of band.cols) {
      for (let col = start; col <= end; col += 1) {
        columns += isSyntheticColumnKey(orderedColumns[col]?.key ?? '') ? 0 : 1;
      }
    }
    count += rowNumberer.countRows(band.r0, band.r1) * columns;
  }
  if (count <= 1) {
    return {
      heading: input.cellText === '' ? texts.touchEmptyCell : input.cellText,
      detail: formatLocaleText(texts.touchPosition, {
        columns: input.columnName(target.column),
        rows: rowsText(ownRow, ownRow),
      }),
    };
  }
  const heading = formatLocaleText(texts.touchSelectedCells, { count });
  if (single === null) {
    return { heading, detail: '' };
  }
  const columns = orderedColumns.slice(single.c0, single.c1 + 1).filter((column) => !isSyntheticColumnKey(column.key));
  const first = columns[0];
  const last = columns[columns.length - 1];
  const rows = rowsText(rowNumberer.numberOf(single.r0), rowNumberer.lastNumberOf(single.r1));
  if (first === undefined || last === undefined) {
    return { heading, detail: rows };
  }
  return {
    heading,
    detail: formatLocaleText(texts.touchPosition, {
      columns:
        first === last
          ? input.columnName(first)
          : formatLocaleText(texts.touchColumns, { first: input.columnName(first), last: input.columnName(last) }),
      rows,
    }),
  };
};

// ── 置き場所(すべて画面の座標 = getBoundingClientRect と同じ) ──

export type TouchRect = { left: number; top: number; right: number; bottom: number };

// 画面の端・選んだセルとのあき。
const SCREEN_MARGIN = 8;
// 上に出すときのあき(角の丸いつまみの半径 8px + 見やすさ)と、下に出すときのあき。
const BAR_GAP_ABOVE = 14;
const BAR_GAP_BELOW = 22;
const BAR_TIP_MARGIN = 18;

// バーの左上と、開くときに広がる元(選んだセルの中央)の x。上 → 下 → 選んだセルの見えている上端に重ねる、の順で決めます。
export const placeTouchBar = (
  anchor: TouchRect,
  bar: { width: number; height: number },
  screen: TouchRect,
): { left: number; top: number; tip: number; below: boolean } => {
  const middle = (Math.max(anchor.left, screen.left) + Math.min(anchor.right, screen.right)) / 2;
  const maxLeft = Math.max(screen.right - SCREEN_MARGIN - bar.width, screen.left + SCREEN_MARGIN);
  const left = Math.min(Math.max(middle - bar.width / 2, screen.left + SCREEN_MARGIN), maxLeft);
  const above = anchor.top - BAR_GAP_ABOVE - bar.height;
  const under = anchor.bottom + BAR_GAP_BELOW;
  const fitsAbove = above >= screen.top + SCREEN_MARGIN;
  const fitsBelow = under + bar.height <= screen.bottom - SCREEN_MARGIN;
  const below = !fitsAbove && fitsBelow;
  return {
    left,
    top: fitsAbove ? above : fitsBelow ? under : Math.max(anchor.top, screen.top) + SCREEN_MARGIN,
    tip: Math.max(BAR_TIP_MARGIN, Math.min(middle - left, bar.width - BAR_TIP_MARGIN)),
    below,
  };
};

// シートの大きさ: 高さは画面の 44%(最大 380px)まで、幅は 520px まで(広い画面では中央)。
export const TOUCH_SHEET_MAX_HEIGHT = 380;
const TOUCH_SHEET_HEIGHT_RATIO = 0.44;
export const TOUCH_SHEET_MAX_WIDTH = 520;
// 低い画面(画面のキーボードが出ているとき)でも見出しとボタンの段が見える高さ。
const TOUCH_SHEET_MIN_HEIGHT = 200;
// 横向きのスマホ(この高さより低く、この幅より広い画面)では、下から出すと表がほとんど隠れるので、横の端に置きます(beside)。
//   高さは画面いっぱいまで、左右は選んだセルに重ならない側(どちらも同じなら右)。
const BESIDE_MAX_SCREEN_HEIGHT = 480;
const BESIDE_MIN_SCREEN_WIDTH = 560;
const BESIDE_MAX_WIDTH = 360;
const BESIDE_WIDTH_RATIO = 0.46;
export type TouchSheetSize = { left: number; width: number; maxHeight: number; beside: boolean };
export const resolveTouchSheetSize = (screen: TouchRect, anchor: TouchRect | null): TouchSheetSize => {
  const screenWidth = screen.right - screen.left;
  const screenHeight = screen.bottom - screen.top;
  if (screenHeight < BESIDE_MAX_SCREEN_HEIGHT && screenWidth >= BESIDE_MIN_SCREEN_WIDTH) {
    const besideWidth = Math.min(BESIDE_MAX_WIDTH, screenWidth * BESIDE_WIDTH_RATIO);
    const leftSide = screen.left + SCREEN_MARGIN;
    const rightSide = screen.right - SCREEN_MARGIN - besideWidth;
    const overlap = (left: number) =>
      anchor === null ? 0 : Math.max(0, Math.min(anchor.right, left + besideWidth) - Math.max(anchor.left, left));
    return {
      left: overlap(rightSide) <= overlap(leftSide) ? rightSide : leftSide,
      width: besideWidth,
      maxHeight: Math.max(screenHeight - SCREEN_MARGIN, 0),
      beside: true,
    };
  }
  const width = Math.min(screenWidth, TOUCH_SHEET_MAX_WIDTH);
  return {
    left: screen.left + (screenWidth - width) / 2,
    width,
    maxHeight: Math.min(
      Math.max(Math.min(screenHeight * TOUCH_SHEET_HEIGHT_RATIO, TOUCH_SHEET_MAX_HEIGHT), TOUCH_SHEET_MIN_HEIGHT),
      Math.max(screenHeight - SCREEN_MARGIN, 0),
    ),
    beside: false,
  };
};

// シートに隠れる選んだセルを見せるために、表を上へずらす量と、ずらした表の上を切る量(表の元の枠からはみ出さないように切る。
//   それではセルまで隠れるときだけ、はみ出させる)。
const SHEET_CLEARANCE = 20;
const SHIFT_MARGIN = 4;
export const resolveTouchSheetShift = (
  anchor: TouchRect,
  sheetTop: number,
  shellTop: number,
  screen: TouchRect,
): { shift: number; clip: number } => {
  const need = anchor.bottom + SHEET_CLEARANCE - sheetTop;
  const room = anchor.top - screen.top - SCREEN_MARGIN;
  const shift = Math.max(0, Math.round(Math.min(need, room)));
  return { shift, clip: Math.max(0, Math.min(shift, Math.floor(anchor.top - shellTop - SHIFT_MARGIN))) };
};