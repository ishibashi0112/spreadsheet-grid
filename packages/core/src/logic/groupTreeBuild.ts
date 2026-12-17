// 追加(後から読む入口 2026-12-17): 行グルーピングのグループの木を組み立てる部分です。logic/grouping から分けました。
//   本体(並び・列・ハンドル・エクスポート)はキーや木のたどり方(grouping)だけを使い、組み立てる部分は機能の部品だけが読むので、
//   後から読む入口 /lazy では行グルーピングを書いた表のときだけ読み込まれます(束ねる道具はファイルの単位で置き場所を決めるため)。
import type { GridAggFunc, GridAggFuncName, GridColumn, GridSortState } from '../model/gridTypes.unbound';
import type { RowOrder } from './filtering';
import { getCellValue } from '../utils/permissions';
import { compareSortValues } from './sorting';
import { accumulateBuiltinAgg, createBuiltinAggAccumulator, finalizeBuiltinAgg, isBuiltinAggFuncName } from './aggregation';
import { formatCellText } from './cellText';
import type { GroupTree, GroupTreeNode } from './grouping';

// 空白グループの表示ラベルです。
export const GROUP_EMPTY_LABEL = '(空白)';

// 追加(1.1.0 / 2026-11-09 実アプリの総点検 AP-08 / I-01): グループ行の見出しの文字です。列の groupLabel が 'formatted' なら
//   列の valueFormatter(無ければ String(値))、関数ならその返り値、それ以外(既定 'value')は String(値) = 1.0 と同じ。
//   row はそのグループで最初に出てきた行(入力 order の順。グループ元の列の値はグループの中で同じ)。
export const resolveGroupLabel = <T extends object,>(column: GridColumn<T>, value: unknown, row: T): string => {
  const option = column.groupLabel;
  if (typeof option === 'function') {
    return option({ value, row, column });
  }
  // 変更(1.11.0): 'formatted' は valueFormatter が無くてもセルと同じ文字(datetime は 'YYYY-MM-DD HH:mm'。logic/cellText)。
  //   配列(複数選択の値)は既定でもセルと同じ文字(候補の名前を区切りでつなぐ。レビュー EA-11)。
  if (option === 'formatted' || Array.isArray(value)) {
    return formatCellText(column, value, row);
  }
  return String(value);
};

// グループ値の bucket 文字列です(同一グループ判定のキー)。型タグは String() で衝突する
//   別型値(数値 1 と文字列 '1' 等)を別グループに保つためです。
// 変更(1.11.0 / レビュー EA-11): 配列(複数選択の値)は、空の配列を「(空白)」へ、ほかは要素の並びで分けます(文字の値の
//   「a,b」と 2 つの値の [a, b] を別のグループに)。
// 変更(1.11.0 の実アプリの点検 ED6-01): 配列は値の集まりで分けます(並びと重なりを見ない。['b', 'a'] と ['a', 'b'] は同じ
//   グループ = 比べるときに並びの違いを同じとみなすのと同じ。同じ名前のグループが 2 つできていた)。
const encodeScalarBucket = (raw: unknown): string => {
  const type = typeof raw;
  const tag =
    type === 'number'
      ? 'n'
      : type === 'boolean'
        ? 'b'
        : type === 'string'
          ? 's'
          : 'o';
  return `${tag}:${String(raw)}`;
};

const encodeGroupBucket = (raw: unknown): string => {
  if (raw == null || raw === '' || (Array.isArray(raw) && raw.length === 0)) {
    return 'e';
  }
  if (Array.isArray(raw)) {
    const items = [...new Set(raw)].map(encodeScalarBucket).sort();
    return `a:${items.join('\u0001')}`;
  }
  return encodeScalarBucket(raw);
};

// グループツリーを構築し、集計値まで確定して返します。order を 1 パスし、各 leaf を
//   祖先ノードすべてへ加算します(O(行数 × 階層数 × 集計列数))。カスタム集計列があるときのみ
//   各ノードに values / rows を全量収集します(組み込みのみなら中間状態は O(1)/ノード)。
export const buildGroupTree = <T extends object,>(
  rows: T[],
  order: RowOrder,
  groupColumns: GridColumn<T>[],
  aggColumns: GridColumn<T>[],
  // 追加(段階 2 DU-24): 今の並べ替え(手動ソート中は空)。集計のある列の条件があれば、グループをその集計値の順に並べます。
  sort?: GridSortState,
): GroupTree<T> => {
  const levelCount = groupColumns.length;
  const aggCount = aggColumns.length;
  // aggFunc の種別を先に解決します(関数 = カスタム / 組み込み名 / 不正文字列 = スキップ)。
  const customFlags = aggColumns.map(
    (column) => typeof column.aggFunc === 'function',
  );
  const hasCustom = customFlags.includes(true);

  const roots: GroupTreeNode<T>[] = [];
  const rootIndex = new Map<string, GroupTreeNode<T>>();
  let groupCount = 0;

  const createNode = (
    parentKey: string | null,
    column: GridColumn<T>,
    bucket: string,
    raw: unknown,
    level: number,
    row: T,
  ): GroupTreeNode<T> => {
    // 開閉キーの階層区切りは \u001e、列 key と bucket の区切りは \u0001 です
    //   (列 key に混入し得ない制御文字で、階層・列をまたぐ衝突を防ぎます)。
    // 変更(1.2.0 の確かめ直し H): 階層の区切りを \u0000 から \u001e(レコード区切り)へ。includeGroupingInState で
    //   collapsedGroups を保存すると、PostgreSQL の text / jsonb は NUL(\u0000)を受け付けず保存に失敗するため。
    const segment = `${column.key}\u0001${bucket}`;
    const isEmpty = bucket === 'e';
    groupCount += 1;
    return {
      groupRow: {
        kind: 'group',
        groupKey:
          parentKey === null ? segment : `${parentKey}\u001e${segment}`,
        columnKey: column.key,
        value: isEmpty ? null : raw,
        label: isEmpty ? GROUP_EMPTY_LABEL : resolveGroupLabel(column, raw, row),
        level,
        leafCount: 0,
        aggregates: {},
      },
      children: [],
      childIndex: new Map(),
      leafSourceIndexes: [],
      accumulators: aggColumns.map(() => createBuiltinAggAccumulator()),
      customValues: customFlags.map((isCustom) => (isCustom ? [] : null)),
      customRows: [],
    };
  };

  const orderLength = order.length;
  for (let pos = 0; pos < orderLength; pos += 1) {
    const sourceIndex = order[pos];
    const row = rows[sourceIndex];
    // 集計値は行ごとに 1 回だけ取り出し、全祖先ノードへ同じ値を加算します。
    let aggValues: unknown[] | null = null;
    if (aggCount > 0) {
      aggValues = new Array<unknown>(aggCount);
      for (let j = 0; j < aggCount; j += 1) {
        aggValues[j] = getCellValue(row, aggColumns[j]);
      }
    }

    let siblings = roots;
    let siblingIndex = rootIndex;
    let parentKey: string | null = null;
    for (let level = 0; level < levelCount; level += 1) {
      const column = groupColumns[level];
      const raw = getCellValue(row, column);
      const bucket = encodeGroupBucket(raw);
      let node = siblingIndex.get(bucket);
      if (!node) {
        node = createNode(parentKey, column, bucket, raw, level, row);
        siblings.push(node);
        siblingIndex.set(bucket, node);
      }
      node.groupRow.leafCount += 1;
      if (aggValues !== null) {
        for (let j = 0; j < aggCount; j += 1) {
          accumulateBuiltinAgg(node.accumulators[j], aggValues[j]);
          const customSlot = node.customValues[j];
          if (customSlot !== null) {
            customSlot.push(aggValues[j]);
          }
        }
        if (hasCustom) {
          node.customRows.push(row);
        }
      }
      if (level === levelCount - 1) {
        node.leafSourceIndexes.push(sourceIndex);
      }
      siblings = node.children;
      siblingIndex = node.childIndex;
      parentKey = node.groupRow.groupKey;
    }
  }

  // 集計の確定です(全ノード DFS)。不正な aggFunc 文字列は aggregates 未設定のまま残します
  //   (表示は空セル)。
  const finalizeNode = (node: GroupTreeNode<T>): void => {
    for (let j = 0; j < aggCount; j += 1) {
      const column = aggColumns[j];
      if (customFlags[j]) {
        node.groupRow.aggregates[column.key] = (
          column.aggFunc as GridAggFunc<T>
        )({
          values: node.customValues[j] ?? [],
          rows: node.customRows,
          column,
        });
      } else if (isBuiltinAggFuncName(column.aggFunc)) {
        node.groupRow.aggregates[column.key] = finalizeBuiltinAgg(
          column.aggFunc as GridAggFuncName,
          node.accumulators[j],
        );
      }
    }
    for (const child of node.children) {
      finalizeNode(child);
    }
  };
  for (const root of roots) {
    finalizeNode(root);
  }
  if (sort !== undefined && sort.length > 0 && aggCount > 0) {
    sortGroupSiblings(roots, 0, sort, groupColumns, aggColumns);
  }

  return { roots, groupCount };
};

// 追加(段階 2 DU-24): 同じ親の下のグループ(階層 level)を集計値の順に並べ替えます(子の階層へも再帰)。
//   並べ替えの条件を先頭から見て、
//     - この階層のグループ元の列 → そこで止める(初出順 = その列で並べた順のまま)、
//     - 集計のある列(aggFunc)→ その集計値で比べる(空値は昇順でも降順でも末尾。行のソートと同じ)、
//     - 上の階層のグループ元の列(兄弟の間で同じ値)/ 下の階層のグループ元の列 / 集計の無い列 → 飛ばす、
//   とします。どの条件でも決まらない兄弟は初出順のまま(安定ソート)です。
const sortGroupSiblings = <T extends object,>(
  siblings: GroupTreeNode<T>[],
  level: number,
  sort: GridSortState,
  groupColumns: GridColumn<T>[],
  aggColumns: GridColumn<T>[],
): void => {
  if (siblings.length === 0) {
    return;
  }
  const comparators: { key: string; multiplier: number }[] = [];
  for (const entry of sort) {
    if (groupColumns[level]?.key === entry.columnKey) {
      break;
    }
    if (groupColumns.some((column) => column.key === entry.columnKey)) {
      continue;
    }
    if (aggColumns.some((column) => column.key === entry.columnKey)) {
      comparators.push({ key: entry.columnKey, multiplier: entry.direction === 'asc' ? 1 : -1 });
    }
  }
  if (comparators.length > 0 && siblings.length > 1) {
    siblings.sort((left, right) => {
      for (const { key, multiplier } of comparators) {
        const result = compareSortValues(left.groupRow.aggregates[key], right.groupRow.aggregates[key], multiplier);
        if (result !== 0) {
          return result;
        }
      }
      return 0;
    });
  }
  if (level + 1 < groupColumns.length) {
    for (const node of siblings) {
      sortGroupSiblings(node.children, level + 1, sort, groupColumns, aggColumns);
    }
  }
};