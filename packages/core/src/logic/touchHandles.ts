// 追加(2.10.0 / タッチ操作 touch): 選んだ範囲の角に出す丸いつまみ 2 つと、フィルの四角いつまみの置き場所です(純ロジック)。
//   つまみの層は .ssg-inner-row(表の中身。横幅 = 列の幅の合計)いっぱいに重ね、行と一緒に縦へ流れます。中央の列のつまみは横にも
//   一緒に流れ、固定した列のつまみは横に留まります(controllers/touchController が DOM を書く)。
//   座標: 縦 y は表の中身の上端から(列見出しの高さを含む)。横 x は、中央の列は表の中身の左端から、固定した列は見えている所の左端から。
import type { GridSelection } from '../model/gridTypes.unbound';
import { computeSinglePaneColumnExtent, type ColumnPane, type GridPaneLayout } from './geometry';
import type { FillTarget } from './fillHandle';
import type { RangeRect } from './multiRangeSelection';
import type { TouchRect } from './touchMenu';
import type { RowMetrics } from './verticalGeometry';

export type TouchGeometry<T extends object> = {
  paneLayout: GridPaneLayout<T>;
  rowMetrics: Pick<RowMetrics, 'rowTop' | 'cellHeight'>;
  rowCount: number;
  // 描いている行(仮想化の窓)。窓の外の角にはつまみを出しません。
  windowFirstRow: number;
  windowLastRow: number;
  // 行の論理座標 → 表の中身の座標(engine/verticalLayout の描画窓の基準)。
  overlayBaseOffset: number;
  bodyLayerTranslateY: number;
  // 列見出しと上の固定行の高さ、合計行と下の固定行の高さ、表の中身の全高(見出しと合計行を含む。つまみの層の高さ)。
  headerHeight: number;
  footerHeight: number;
  contentHeight: number;
  leftLeadingWidth: number;
  centerLeadingWidth: number;
  rightLeadingWidth: number;
  leftPaneTotalWidth: number;
  rightPaneTotalWidth: number;
  totalScrollWidth: number;
  // 見えている所の大きさ(スクロールバーを除く)。高さは、view スライスと同じで、下端に固定する行(footerHeight)に隠れる分も除く。
  viewportWidth: number;
  viewportHeight: number;
};

export type TouchHandleName = 'start' | 'end' | 'fill';
// width / height は角のセルの大きさ、isRight / isBottom はセルの右 / 下の側の角か(角が隠れていてもセルが見えているときに、見えて
//   いる端へ寄せるため)。
export type TouchHandlePoint = {
  pane: ColumnPane;
  x: number;
  y: number;
  width: number;
  height: number;
  isRight: boolean;
  isBottom: boolean;
};

// 右の固定列のペインの左端(見えている所の左端から)。列が少なく表が見えている幅より狭いときは、中央の列のすぐ右。
const rightPaneLeft = <T extends object>(geometry: TouchGeometry<T>): number =>
  Math.min(geometry.viewportWidth, geometry.totalScrollWidth) - geometry.rightPaneTotalWidth;

const columnEdge = <T extends object>(
  geometry: TouchGeometry<T>,
  col: number,
  edge: 'start' | 'end',
): { pane: ColumnPane; x: number; width: number } | null => {
  const single = computeSinglePaneColumnExtent(geometry.paneLayout, col);
  if (single === null) {
    return null;
  }
  const local = single.extent[edge];
  const { width } = single.extent;
  if (single.pane === 'left') {
    return { pane: 'left', x: geometry.leftLeadingWidth + local, width };
  }
  if (single.pane === 'right') {
    return { pane: 'right', x: rightPaneLeft(geometry) + geometry.rightLeadingWidth + local, width };
  }
  return { pane: 'center', x: geometry.leftPaneTotalWidth + geometry.centerLeadingWidth + local, width };
};

// 行の上端 / 下端(展開行の帯は含まない)の、表の中身の座標。
const rowEdge = <T extends object>(geometry: TouchGeometry<T>, row: number, edge: 'start' | 'end'): number =>
  geometry.headerHeight +
  geometry.bodyLayerTranslateY -
  geometry.overlayBaseOffset +
  geometry.rowMetrics.rowTop(row) +
  (edge === 'end' ? geometry.rowMetrics.cellHeight(row) : 0);

const cornerPoint = <T extends object>(
  geometry: TouchGeometry<T>,
  { row, col, isRight, isBottom }: { row: number; col: number; isRight: boolean; isBottom: boolean },
): TouchHandlePoint | null => {
  if (row < geometry.windowFirstRow || row > geometry.windowLastRow || row >= geometry.rowCount) {
    return null;
  }
  const column = columnEdge(geometry, col, isRight ? 'end' : 'start');
  return column === null
    ? null
    : {
        ...column,
        y: rowEdge(geometry, row, isBottom ? 'end' : 'start'),
        height: geometry.rowMetrics.cellHeight(row),
        isRight,
        isBottom,
      };
};

// つまみが指す角: 始まり = 左上、終わり = 右下、フィル = 左下(右下は終わりのつまみがあるため)。
export const resolveTouchHandlePoint = <T extends object>(
  range: RangeRect,
  handle: TouchHandleName,
  geometry: TouchGeometry<T>,
): TouchHandlePoint | null =>
  cornerPoint(geometry, {
    row: handle === 'start' ? range.r0 : range.r1,
    col: handle === 'end' ? range.c1 : range.c0,
    isRight: handle === 'end',
    isBottom: handle !== 'start',
  });

// フィルを引いている間の、フィルのつまみの角: 引いた先の端(下と左へは左下、右へは右下、上へは左上)。
export const resolveTouchFillPoint = <T extends object>(
  { direction, range }: FillTarget,
  geometry: TouchGeometry<T>,
): TouchHandlePoint | null =>
  cornerPoint(geometry, {
    row: direction === 'up' ? range.startRow : range.endRow,
    col: direction === 'right' ? range.endCol : range.startCol,
    isRight: direction === 'right',
    isBottom: direction !== 'up',
  });

// つまみの押せる箱の 1 辺。角が真ん中に来るように置き、角のセルに重なる四分の一は styles.css の clip-path で外します(セルを押せるように)。
//   角から離れた所まで箱を広げると、選んだセルのすぐ下から払ったスクロールがつまみのドラッグになります(フィルなら値が書き換わる)。
//   フィルは値を書くので、範囲のつまみより小さくします。
export const TOUCH_HANDLE_SIZE: Record<TouchHandleName, number> = { start: 44, end: 44, fill: 40 };
// 表の端に近いとき: 箱が端の外へ出るのは 1 辺の四分の一まで、丸は端で切れないように内側へ寄せます。
const HANDLE_DOT_MARGIN = 9;
// 角がちょうど端にあるときの計算の誤差。
const EDGE_TOLERANCE = 1;

// 角が隠れていても、角のセルがこれだけ(低い行や狭い列は半分)見えていれば、見えている端につまみを出します(狭い画面では、押したセルの右の端が画面の外や
//   右の固定列の下にあることが多い)。
const HANDLE_MIN_CELL_VISIBLE = 24;
export type TouchHandleLayout = {
  // 箱の左上と丸の中心(どちらも角からのずれ)。
  boxX: number;
  boxY: number;
  dotX: number;
  dotY: number;
  // 角が隠れているときに、見えている端へ寄せた分(当たり判定の基準も同じだけ寄せる)。
  shiftX: number;
  shiftY: number;
};

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), Math.max(min, max));

// 1 つの向きでの角の位置。edge = 角の位置、size = 角のセルの大きさ、isEnd = 角がセルの終わりの側か、[min, max] = 見えている所。
//   見えていればそのまま、セルが途中まで見えていれば見えている端、隠れていれば null。
const resolveVisibleEdge = (edge: number, size: number, isEnd: boolean, min: number, max: number): number | null => {
  if (edge >= min - EDGE_TOLERANCE && edge <= max + EDGE_TOLERANCE) {
    return edge;
  }
  const visible = isEnd ? max - (edge - size) : edge + size - min;
  const isPastOwnSide = isEnd ? edge > max : edge < min;
  return isPastOwnSide && visible >= Math.min(HANDLE_MIN_CELL_VISIBLE, size / 2) ? (isEnd ? max : min) : null;
};

// 今のスクロールの位置でのつまみの置き方。角のセルが見出し・固定した列・合計行の下に隠れていれば null(出さない)。
export const resolveTouchHandleLayout = <T extends object>(
  handle: TouchHandleName,
  point: TouchHandlePoint,
  geometry: TouchGeometry<T>,
  scroll: { left: number; top: number },
): TouchHandleLayout | null => {
  const cornerX = point.pane === 'center' ? point.x - scroll.left : point.x;
  const cornerY = point.y - scroll.top;
  const x =
    point.pane === 'center'
      ? resolveVisibleEdge(cornerX, point.width, point.isRight, geometry.leftPaneTotalWidth, rightPaneLeft(geometry))
      : cornerX;
  const y = resolveVisibleEdge(
    cornerY,
    point.height,
    point.isBottom,
    geometry.headerHeight,
    geometry.viewportHeight,
  );
  if (x === null || y === null) {
    return null;
  }
  const size = TOUCH_HANDLE_SIZE[handle];
  const margin = size / 4;
  const screenHeight = geometry.viewportHeight + geometry.footerHeight;
  return {
    boxX: clamp(x - size / 2, -margin, geometry.viewportWidth - size + margin) - cornerX,
    boxY: clamp(y - size / 2, -margin, screenHeight - size + margin) - cornerY,
    dotX: clamp(x, HANDLE_DOT_MARGIN, geometry.viewportWidth - HANDLE_DOT_MARGIN) - cornerX,
    dotY: clamp(y, HANDLE_DOT_MARGIN, screenHeight - HANDLE_DOT_MARGIN) - cornerY,
    shiftX: x - cornerX,
    shiftY: y - cornerY,
  };
};

// つまみのドラッグの当たり判定の基準: 角そのものだと隣のセルとの境なので、角のセルの少し内側の点を使います。
const HANDLE_AIM_INSET = 16;
export const resolveTouchHandleAim = <T extends object>(
  handle: TouchHandleName,
  cell: { row: number; col: number },
  geometry: TouchGeometry<T>,
): { x: number; y: number } => {
  const width = computeSinglePaneColumnExtent(geometry.paneLayout, cell.col)?.extent.width ?? 0;
  const height = geometry.rowMetrics.cellHeight(cell.row);
  const insetX = Math.min(width / 2, HANDLE_AIM_INSET);
  const insetY = Math.min(height / 2, HANDLE_AIM_INSET);
  return { x: handle === 'end' ? -insetX : insetX, y: handle === 'start' ? insetY : -insetY };
};

// 範囲のうち本体の見えている所(見えている所の左上からの座標)。すっかり隠れているときは、いちばん近い端の幅 / 高さ 0 の矩形。
export const resolveVisibleRangeRect = <T extends object>(
  range: RangeRect,
  geometry: TouchGeometry<T>,
  scroll: { left: number; top: number },
): TouchRect | null => {
  const start = columnEdge(geometry, range.c0, 'start');
  const end = columnEdge(geometry, range.c1, 'end');
  if (start === null || end === null) {
    return null;
  }
  const paneRight = rightPaneLeft(geometry);
  const toView = (edge: { pane: ColumnPane; x: number }) =>
    edge.pane === 'center' ? clamp(edge.x - scroll.left, geometry.leftPaneTotalWidth, paneRight) : edge.x;
  const toViewY = (row: number, edge: 'start' | 'end') =>
    clamp(rowEdge(geometry, row, edge) - scroll.top, geometry.headerHeight, geometry.viewportHeight);
  const left = toView(start);
  const top = toViewY(range.r0, 'start');
  return { left, top, right: Math.max(left, toView(end)), bottom: Math.max(top, toViewY(range.r1, 'end')) };
};

// つまみを出す範囲(セルの範囲だけ。行番号・列見出しからの選択には出さない)。表の外へ出ている分は詰めます。
export const resolveTouchHandleRange = (selection: GridSelection, rowCount: number, colCount: number): RangeRect | null => {
  if (selection === null || selection.type !== 'cell') {
    return null;
  }
  const { start, end } = selection.range;
  const rect = {
    r0: Math.min(start.row, end.row),
    r1: Math.min(Math.max(start.row, end.row), rowCount - 1),
    c0: Math.min(start.col, end.col),
    c1: Math.min(Math.max(start.col, end.col), colCount - 1),
  };
  return rect.r0 < 0 || rect.c0 < 0 || rect.r0 > rect.r1 || rect.c0 > rect.c1 ? null : rect;
};