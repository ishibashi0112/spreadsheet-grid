import type { GridColumn, GridGroupRow, GridRowKey } from '../model/gridTypes.unbound';
import type { RowOrder } from './filtering';

// 追加(grouping ①): 行グルーピングの純ロジックです。パイプラインの sorted order を入力に、
//   2 段で表示リストを作ります(SpreadsheetGrid 側で別 useMemo に分かれる想定):
//     1. buildGroupTree   … order を 1 パスして「グループツリー + 集計」を構築します。
//        開閉状態に依存しないため、開閉操作では再計算されません(集計の再利用)。
//     2. flattenGroupTree … 開閉状態(collapsedGroupKeys)を適用して DFS 順の表示 order へ
//        展開します。開閉操作ではここだけが再実行されます。
//
//   表示 order のエンコード(GroupedDisplay.displayOrder):
//     - 値 >= 0 … leaf 行(値 = source index。既存 RowOrder と同じ意味)
//     - 値 <  0 … グループ行(-値 - 1 が GroupedDisplay.groups の index)
//   既存パイプラインの Int32Array(RowOrder)をそのまま流用するためのエンコードです。
//   判定は isGroupOrderValue / groupIndexOfOrderValue を使います。
//
//   規約:
//     - グループの並び順は「入力 order 上の初出順」です。グループ列でソートすれば
//       グループもその順に並びます(ソートとの合成を別途定義しない)。
//       変更(段階 2 DU-24): 集計のある列(aggFunc)の並べ替えがあれば、同じ親の下のグループをその集計値の順に
//       並べます(sortGroupSiblings。金額の降順で、合計の大きいグループが上)。
//     - 同値 leaf が order 上で不連続でも 1 グループへ集約します(bucket ベース)。
//     - bucket は「型タグ + String(値)」の文字列です(encodeGroupBucket)。数値 1 と
//       文字列 '1' は別グループ、NaN 同士は同一グループ。オブジェクト値は文字列表現で
//       同一視します(文字の形を持たない { id, name } などは、見出しの文字 = groupLabel / valueFormatter。参照ベースにしないのは、データ再取得(行オブジェクト再生成)を
//       またいで bucket と開閉キーを安定させるためです)。
//     - 空値(null / undefined / '' / 空の配列)は 1 つの「(空白)」グループへ集約します
//       (value は null、label は GROUP_EMPTY_LABEL)。
//     - groupColumns は 1 本以上であること(0 本のときは呼び出し側がグルーピング自体を
//       バイパスする契約です。SpreadsheetGrid の stage 組み込み参照)。
//   変更(後から読む入口 2026-12-17): 1 の組み立て(buildGroupTree)は logic/groupTreeBuild へ分けました(後から読む入口 /lazy で
//     行グルーピングを書いた表のときだけ読み込むため)。ここはキー・木の型・2 の展開・木のたどり方です。

// グループ行キーの接頭辞です(leaf の GridRowKey と衝突しない React key / 行キー空間を作ります)。
export const GROUP_ROW_KEY_PREFIX = '__ssg-group__:';

// 自動グループ列(ツリー表示列)の列 key です(grouping ③)。グルーピング有効時に
//   SpreadsheetGrid が内部で先頭列として注入します(consumer の columns には現れません)。
//   view / hooks はこの key でソート・列メニュー・DnD 等の対象外判定を行います。
export const GROUP_AUTO_COLUMN_KEY = '__ssg_group__';

// グループ行の行キーです(rowModel.getRowKey / React key 用)。
export const groupRowKey = (groupRow: GridGroupRow): GridRowKey =>
  GROUP_ROW_KEY_PREFIX + groupRow.groupKey;

// displayOrder の値がグループ行かを判定します。
export const isGroupOrderValue = (value: number): boolean => value < 0;

// displayOrder のグループ値を GroupedDisplay.groups の index へ復号します。
export const groupIndexOfOrderValue = (value: number): number => -value - 1;

// 列定義から「グループ対象列(rowGroup、columns 出現順 = 階層順)」と「集計対象列(aggFunc)」を
//   取り出します。参照同一性は保証しないため、呼び出し側で useMemo するのは列 identity 基準です。
export const collectGroupingColumns = <T extends object,>(
  columns: GridColumn<T>[],
): { groupColumns: GridColumn<T>[]; aggColumns: GridColumn<T>[] } => ({
  groupColumns: columns.filter((column) => column.rowGroup === true),
  aggColumns: columns.filter((column) => column.aggFunc != null),
});

// グループツリーのノードです(公開バレルには出しません)。leafSourceIndexes は最下層ノードのみ非空です。
//   変更(総点検 PF-02): 組み立ての途中の値は logic/groupTreeBuild の中だけに持ち、ノードは作った後に書き換えません。
export type GroupTreeNode = {
  groupRow: GridGroupRow;
  children: GroupTreeNode[];
  leafSourceIndexes: Int32Array;
};

export type GroupTree = {
  roots: GroupTreeNode[];
  groupCount: number;
  // グループと行の並びの印です。集計値だけが変わった木では前の木と同じオブジェクトです(表示の順を作り直さない)。
  shape: object;
};

const NO_LEAVES = new Int32Array(0);

// 開閉適用後の表示リストです(エンコード仕様はファイル冒頭コメント参照)。
export type GroupedDisplay = {
  displayOrder: RowOrder;
  // displayOrder の負値からの参照先です(表示順 = DFS 順)。
  groups: GridGroupRow[];
  // この表示を作った木の並びの印と開閉の状態(次の展開で並びを使い回せるかを見る)。
  shape: object;
  collapsedGroupKeys: ReadonlySet<string>;
};

// 開閉状態を適用して表示リストへ展開します。collapsed なグループは「グループ行自身は表示・
//   配下(子グループ / leaf)は非表示」です。groups には表示されるグループ行のみが
//   表示順(DFS 順)で入ります。
//   変更(総点検 PF-02): previous(前の表示)を渡すと、並びの印と開閉の状態が前と同じ(集計値だけが変わった)なら
//   displayOrder は前の配列のままにして、グループ行だけを差し替えます。
export const flattenGroupTree = (
  tree: GroupTree,
  collapsedGroupKeys: ReadonlySet<string>,
  previous?: GroupedDisplay | null,
): GroupedDisplay => {
  const groups: GridGroupRow[] = [];
  // グループごとの leaf(閉じたグループと上の階層は空)。先に数を数えて、ちょうどの長さの配列を 1 回だけ作ります。
  const leaves: Int32Array[] = [];
  let length = 0;

  const visit = (node: GroupTreeNode): void => {
    groups.push(node.groupRow);
    const collapsed = collapsedGroupKeys.has(node.groupRow.groupKey);
    const sources = collapsed ? NO_LEAVES : node.leafSourceIndexes;
    leaves.push(sources);
    length += 1 + sources.length;
    if (!collapsed) {
      node.children.forEach(visit);
    }
  };
  tree.roots.forEach(visit);

  if (previous && previous.shape === tree.shape && previous.collapsedGroupKeys === collapsedGroupKeys) {
    return { ...previous, groups };
  }
  const displayOrder = new Int32Array(length);
  let at = 0;
  leaves.forEach((sources, index) => {
    displayOrder[at] = -index - 1;
    displayOrder.set(sources, at + 1);
    at += 1 + sources.length;
  });
  return { displayOrder, groups, shape: tree.shape, collapsedGroupKeys };
};

// ツリー内の全グループ行を DFS 順で返します(命令的 API getGroupRows / 一括開閉用。
//   開閉状態に関わらず全件です)。
export const collectAllGroupRows = (tree: GroupTree): GridGroupRow[] => {
  const groupRows: GridGroupRow[] = [];
  const walk = (node: GroupTreeNode): void => {
    groupRows.push(node.groupRow);
    for (const child of node.children) {
      walk(child);
    }
  };
  for (const root of tree.roots) {
    walk(root);
  }
  return groupRows;
};

// ツリー内の全 groupKey を DFS 順で返します(「すべて折りたたむ」等の一括開閉操作用)。
export const collectAllGroupKeys = (tree: GroupTree): string[] =>
  collectAllGroupRows(tree).map((groupRow) => groupRow.groupKey);

// 追加(1.14.0 / エージェントの道具の別視点のレビュー M-1): 元の行の位置を含むグループの groupKey を上から順に返します
//   (どのグループにも無ければ空 = 絞り込みで外れた行)。revealRow が閉じたグループを開くのに使います。
export const findGroupKeyPath = (tree: GroupTree, sourceIndex: number): string[] => {
  const walk = (nodes: GroupTreeNode[], path: string[]): string[] | null => {
    for (const node of nodes) {
      const next = [...path, node.groupRow.groupKey];
      if (node.children.length === 0) {
        if (node.leafSourceIndexes.includes(sourceIndex)) {
          return next;
        }
      } else {
        const found = walk(node.children, next);
        if (found) {
          return found;
        }
      }
    }
    return null;
  };
  return walk(tree.roots, []) ?? [];
};