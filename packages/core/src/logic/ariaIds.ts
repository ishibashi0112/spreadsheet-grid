// 追加(アクセシビリティ。docs/audits/2026-12-31-accessibility の N-2): 支援技術に渡す表の形をそろえるための id です。
//   表は左固定・中央・右固定の 3 つのペインに分けて描くので、DOM では 1 つの行が 3 つの `role="row"` に分かれます。そのままだと
//   支援技術は 3 つの別の行として数え(Chrome は aria-rowindex を前の行より小さくできない決まりなので、2 つ目のペインの行の番号が
//   末尾の続きになる)、行番号と列見出しの対応が崩れていました。中央のペインの行が aria-owns で左固定・中央・右固定のセルを見た目の
//   順に持ち、表の要素が aria-owns で中央のペインを先に持つことで、1 行 = 1 つの row として読まれるようにします。DOM の形
//   (ペインごとの行)と CSS は変わりません。

// セルの id の、行のぶん。行の aria-rowindex。行の要素をほかの行へ使い回す Solid 版は、スクロールの間に使い回した行(アクティブ
//   セルの行を除く)だけ、要素ごとに決まった名前(文字)にします。1 回の移動で見えているセルの数だけ id と aria-owns を書き換えると、
//   その分だけスクロールが遅くなるためです。止まったら行の番号に戻します。
export type GridRowDomKey = number | string;

// セルの DOM の id(表の id + 行の aria-rowindex + 列の aria-colindex)。シェルの aria-activedescendant もこの id を指します
//   (セルを移るたびに指す先の id が変わるので、id の値だけを見るブラウザでも移動が伝わる)。
export const resolveGridCellDomId = (gridDomId: string, rowDomKey: GridRowDomKey, ariaColIndex: number): string =>
  `${gridDomId}-r${rowDomKey}c${ariaColIndex}`;

// セルの中の文字(ツリーデータの木の列・行グループの見出しの名前。開閉の印を除いた部分)の id。
export const resolveGridCellTextDomId = (cellDomId: string): string => `${cellDomId}-t`;

// 行グループの見出しの件数(「(3件)」)の id。見出しのセルの名前は「名前 + 件数」。
export const resolveGridCellCountDomId = (cellDomId: string): string => `${cellDomId}-n`;

/**
 * 表(`role="grid"`)の要素の id。フォーカスを受けるシェル(`role="group"`)の `aria-labelledby` が、表の名前(`ariaLabel`)を
 * ここから借ります。`aria-label` を両方に書くと、利用側のテストの `getByLabelText(表の名前)` が 2 つ見つけてしまうためです。
 */
export const resolveGridTableDomId = (gridDomId: string): string => `${gridDomId}-table`;

// 木の行・グループの行の深さ(「2 階層目」。見た目には出さない)の id。
export const resolveGridCellLevelDomId = (cellDomId: string): string => `${cellDomId}-l`;

export type GridDomPane = 'left' | 'center' | 'right';

export const resolveGridPaneDomId = (gridDomId: string, pane: GridDomPane): string => `${gridDomId}-${pane}`;

// 表の要素(role="grid" / "treegrid")の aria-owns。中央のペインを先に読む(左右のペインに残る空の行は最後)。
export const resolveGridPaneOwns = (gridDomId: string): string =>
  `${resolveGridPaneDomId(gridDomId, 'center')} ${resolveGridPaneDomId(gridDomId, 'left')} ${resolveGridPaneDomId(gridDomId, 'right')}`;

// 中央のペインの行に足す、ほかのペインのセルの列の番号のもと。列は「左固定 → 中央 → 右固定」の順に番号が付く(orderedColumns)ので、
//   数だけで決まります(列の幅を変えても同じ値のまま = 行の memo を保つ)。
export type GridAriaRowStitch = {
  gridDomId: string;
  // 左固定の列の数(合成列を含む)と、最初の右固定の列の番号(0 始まり。右固定が無ければ columnCount)、見えている列の数。
  leftCount: number;
  rightStart: number;
  columnCount: number;
};

export const createGridAriaRowStitch = (
  gridDomId: string,
  leftCount: number,
  rightCount: number,
  columnCount: number,
): GridAriaRowStitch => ({ gridDomId, leftCount, rightStart: columnCount - rightCount, columnCount });

// 中央のペインの行の aria-owns(行番号の列 → 左固定 → 中央 → 右固定)。ownAriaColIndexes は中央のペインが描くセルの aria-colindex。
//   描いていないセル(結合に隠れたセルなど)の id は、指す先が無いのでブラウザが読み飛ばします。
export const resolveGridRowOwns = (
  { gridDomId, leftCount, rightStart, columnCount }: GridAriaRowStitch,
  rowDomKey: GridRowDomKey,
  ownAriaColIndexes: readonly number[],
): string => {
  const prefix = `${gridDomId}-r${rowDomKey}c`;
  // 1 = 行番号の列(左のペインか、左のペインが無い表では中央のペインが描く)。
  let owns = `${prefix}1`;
  for (let index = 2; index <= leftCount + 1; index += 1) {
    owns += ` ${prefix}${index}`;
  }
  for (const index of ownAriaColIndexes) {
    owns += ` ${prefix}${index}`;
  }
  for (let index = rightStart + 2; index <= columnCount + 1; index += 1) {
    owns += ` ${prefix}${index}`;
  }
  return owns;
};

// 自分のペインの列の並びから、中央のペインの行の aria-owns。中央でなければ undefined(持つのは中央だけ)。
export const resolvePaneRowOwns = (
  stitch: GridAriaRowStitch,
  pane: GridDomPane,
  rowDomKey: GridRowDomKey,
  entries: readonly ({ logicalIndex: number } | undefined)[],
): string | undefined => {
  if (pane !== 'center') {
    return undefined;
  }
  const own: number[] = [];
  for (const entry of entries) {
    if (entry) {
      own.push(entry.logicalIndex + 2);
    }
  }
  return resolveGridRowOwns(stitch, rowDomKey, own);
};