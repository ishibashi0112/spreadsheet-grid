// 追加(後から読む入口 2026-12-17): 行グルーピングのグループの木を組み立てる部分です。logic/grouping から分けました。
//   本体(並び・列・ハンドル・エクスポート)はキーや木のたどり方(grouping)だけを使い、組み立てる部分は機能の部品だけが読むので、
//   後から読む入口 /lazy では行グルーピングを書いた表のときだけ読み込まれます(束ねる道具はファイルの単位で置き場所を決めるため)。
import type { GridAggFunc, GridAggFuncName, GridColumn, GridGroupRow, GridSortState } from '../model/gridTypes.unbound';
import type { RowOrder } from './filtering';
import { getCellValue } from '../utils/permissions';
import { applySortBy, compareSortValues } from './sorting';
import { accumulateBuiltinAgg, createBuiltinAggAccumulator, finalizeBuiltinAgg, isBuiltinAggFuncName, type BuiltinAggAccumulator } from './aggregation';
import { formatCellText } from './cellText';
import type { GroupTree, GroupTreeNode } from './grouping';
import { valueText } from '../utils/valueText';

// 空白グループの表示ラベルです。
export const GROUP_EMPTY_LABEL = '(空白)';

// 文字の形を持たないオブジェクトの String()。
const PLAIN_OBJECT_TEXT = '[object Object]';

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
  // 追加(2.9.0 / 2.8.0 の総点検「より良くできる所」6): 文字の形を持たないオブジェクト({ id, name } など)は、セルに出ている文字
  //   (valueFormatter の返り値)にします(これまではどのグループも「[object Object]」)。
  const text = valueText(value);
  return text === PLAIN_OBJECT_TEXT ? formatCellText(column, value, row) : text;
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
  return `${tag}:${valueText(raw)}`;
};

// 追加(2.9.0): 文字の形を持たないオブジェクトは、グループの見出しの文字で分けます(これまでは名前の違う行も 1 つのグループに
//   まとまっていた。参照で分けないのは、取り直しで行のオブジェクトが作り直されても開閉のキーを変えないため)。
const encodeGroupBucket = <T extends object,>(column: GridColumn<T>, raw: unknown, row: T): string => {
  if (raw == null || raw === '' || (Array.isArray(raw) && raw.length === 0)) {
    return 'e';
  }
  if (Array.isArray(raw)) {
    const items = [...new Set(raw)].map(encodeScalarBucket).sort();
    // 追加(2.9.0 の見直し): 要素が文字の形を持たないオブジェクトの配列も、下の 1 つのオブジェクトと同じく見出しの文字で分けます。
    if (items.includes(`o:${PLAIN_OBJECT_TEXT}`)) {
      return `a:${resolveGroupLabel(column, raw, row)}`;
    }
    return `a:${items.join('\u0001')}`;
  }
  const bucket = encodeScalarBucket(raw);
  return bucket === `o:${PLAIN_OBJECT_TEXT}` ? `o:${resolveGroupLabel(column, raw, row)}` : bucket;
};

// 変更(総点検 PF-02 / 2.8.0): 組み立てを「状態を持つ部品」にしました。これまでは行が 1 行でも変わると、100 万行の木と集計を
//   すべて作り直していました(毎秒 50 行ずつ更新すると、更新の間の時間の約 2/3)。
//   - 行 → いちばん下のグループと、その中での位置を控え、変わった行(前の rows と違うオブジェクト)のある区切り(256 行)だけを
//     数え直します。上の階層は子の集計を足し合わせます。中身の変わらないグループは前のオブジェクトのままです(描き直さない)。
//   - 数え直しだけで済ませるのは、並び(order)・列・行の数が前と同じで、変わった行のグループも前と同じときだけです。行がグループを
//     移った、行を足した / 消した、並びが変わったときと、自前の集計の関数があるとき(グループのすべての値を渡すため)は、すべて作り
//     直します。rows が新しい配列なのに違うオブジェクトが 1 つも無いとき(行をその場で書き換えたかもしれない)も作り直します
//     (logic/blockStats と同じ)。
//   - 最初からでも差分でも、合計は同じ区切りの合計を同じ順に足すので、同じ結果(小数の誤差まで)になります。
const BLOCK_SHIFT = 8;
// 区切り 1 つ・列 1 つの値の数(数として数えた値の数・合計・最小・最大)。
const STAT_SIZE = 4;
const EMPTY_SOURCES = new Int32Array(0);
const EMPTY_BLOCKS = new Float64Array(0);
const NO_SORT: GridSortState = [];

// 組み立ての途中の 1 グループです(公開する GroupTreeNode は、中身が変わったときだけ作り直す)。
type BuildNode<T extends object> = {
  parent: BuildNode<T> | null;
  column: GridColumn<T>;
  bucket: string;
  raw: unknown;
  // 最初に出てきた行(見出しの文字と値の元)。
  firstSourceIndex: number;
  // 初出順の子(集計値の順に並べるのは公開するノードの方)。
  children: BuildNode<T>[];
  childIndex: Map<string, BuildNode<T>>;
  // いちばん下のグループだけ: 行の位置(並びの順)と、区切りごと × 集計の列ごとの値。
  sources: Int32Array;
  blocks: Float64Array;
  totals: BuiltinAggAccumulator[];
  // 自前の集計の関数があるときだけ集めます。
  customRows: T[];
  customValues: unknown[][];
  dirty: boolean;
  output: GroupTreeNode | null;
  groupKey: string;
  level: number;
  // いちばん下のグループの番号(上の階層は -1)。
  leafId: number;
};

type BuildState<T extends object> = {
  rows: T[];
  order: RowOrder;
  groupColumns: GridColumn<T>[];
  aggColumns: GridColumn<T>[];
  sort: GridSortState;
  groupCount: number;
  roots: BuildNode<T>[];
  leaves: BuildNode<T>[];
  // 元の行の位置 → いちばん下のグループの番号(絞り込みで外れた行は -1)と、その中での位置。
  leafOf: Int32Array;
  positionOf: Int32Array;
};

export type GroupTreeBuilder<T extends object> = {
  // グループの木を返します(前と同じ所は前のオブジェクトのまま)。
  build: (
    rows: T[],
    order: RowOrder,
    groupColumns: GridColumn<T>[],
    aggColumns: GridColumn<T>[],
    // 追加(段階 2 DU-24): 今の並べ替え(手動ソート中は空)。集計のある列の条件があれば、グループをその集計値の順に並べます。
    sort?: GridSortState,
  ) => GroupTree;
  // 控えを捨てます(グループ化をやめたとき)。
  reset: () => void;
};

export const createGroupTreeBuilder = <T extends object,>(): GroupTreeBuilder<T> => {
  let state: BuildState<T> | null = null;
  let lastTree: GroupTree | null = null;
  // 直近の組み立てで、きょうだいの並びが前と変わったか(集計値の順のとき)。
  let reordered = false;

  const markDirty = (leaf: BuildNode<T>) => {
    for (let node: BuildNode<T> | null = leaf; node !== null && !node.dirty; node = node.parent) {
      node.dirty = true;
    }
  };

  // いちばん下のグループの区切り 1 つを、最初から数え直します。
  const recountBlock = (rows: T[], aggColumns: GridColumn<T>[], leaf: BuildNode<T>, block: number) => {
    const { sources, blocks } = leaf;
    const end = Math.min(sources.length, (block + 1) << BLOCK_SHIFT);
    for (let j = 0; j < aggColumns.length; j += 1) {
      const column = aggColumns[j];
      const accumulator = createBuiltinAggAccumulator();
      for (let i = block << BLOCK_SHIFT; i < end; i += 1) {
        accumulateBuiltinAgg(accumulator, getCellValue(rows[sources[i]], column));
      }
      const at = (block * aggColumns.length + j) * STAT_SIZE;
      blocks[at] = accumulator.numericCount;
      blocks[at + 1] = accumulator.sum;
      blocks[at + 2] = accumulator.min;
      blocks[at + 3] = accumulator.max;
    }
  };

  // order を 1 パスして、グループと、行 → グループの控えを作ります。
  const createState = (
    rows: T[],
    order: RowOrder,
    groupColumns: GridColumn<T>[],
    aggColumns: GridColumn<T>[],
    sort: GridSortState,
    hasCustom: boolean,
  ): BuildState<T> => {
    const levelCount = groupColumns.length;
    const aggCount = aggColumns.length;
    const orderLength = order.length;
    const roots: BuildNode<T>[] = [];
    const rootIndex = new Map<string, BuildNode<T>>();
    const leaves: BuildNode<T>[] = [];
    const leafCounts: number[] = [];
    let groupCount = 0;
    const leafOf = new Int32Array(rows.length).fill(-1);
    const positionOf = new Int32Array(rows.length);

    for (let pos = 0; pos < orderLength; pos += 1) {
      const sourceIndex = order[pos];
      const row = rows[sourceIndex];
      const customValues = hasCustom ? aggColumns.map((column) => getCellValue(row, column)) : null;
      let siblings = roots;
      let siblingIndex = rootIndex;
      let node: BuildNode<T> | null = null;
      for (let level = 0; level < levelCount; level += 1) {
        const column = groupColumns[level];
        const raw = getCellValue(row, column);
        const bucket = encodeGroupBucket(column, raw, row);
        let child = siblingIndex.get(bucket);
        if (!child) {
          // 開閉キーの階層区切りは \u001e、列 key と bucket の区切りは \u0001 です
          //   (列 key に混入し得ない制御文字で、階層・列をまたぐ衝突を防ぎます)。
          // 変更(1.2.0 の確かめ直し H): 階層の区切りを \u0000 から \u001e(レコード区切り)へ。includeGroupingInState で
          //   collapsedGroups を保存すると、PostgreSQL の text / jsonb は NUL(\u0000)を受け付けず保存に失敗するため。
          const segment: string = `${column.key}\u0001${bucket}`;
          child = {
            parent: node,
            column,
            bucket,
            raw,
            firstSourceIndex: sourceIndex,
            children: [],
            childIndex: new Map(),
            sources: EMPTY_SOURCES,
            blocks: EMPTY_BLOCKS,
            totals: [],
            customRows: [],
            customValues: aggColumns.map(() => []),
            dirty: true,
            output: null,
            groupKey: node === null ? segment : `${node.groupKey}\u001e${segment}`,
            level,
            leafId: -1,
          };
          groupCount += 1;
          siblings.push(child);
          siblingIndex.set(bucket, child);
          if (level === levelCount - 1) {
            child.leafId = leaves.length;
            leaves.push(child);
            leafCounts.push(0);
          }
        }
        if (customValues !== null) {
          child.customRows.push(row);
          for (let j = 0; j < aggCount; j += 1) {
            child.customValues[j].push(customValues[j]);
          }
        }
        node = child;
        siblings = child.children;
        siblingIndex = child.childIndex;
      }
      const { leafId } = node as BuildNode<T>;
      leafOf[sourceIndex] = leafId;
      positionOf[sourceIndex] = leafCounts[leafId];
      leafCounts[leafId] += 1;
    }

    // 行の位置は 1 つの配列をグループごとに分けて持ちます。
    const sources = new Int32Array(orderLength);
    let offset = 0;
    for (let k = 0; k < leaves.length; k += 1) {
      leaves[k].sources = sources.subarray(offset, offset + leafCounts[k]);
      offset += leafCounts[k];
    }
    for (let pos = 0; pos < orderLength; pos += 1) {
      const sourceIndex = order[pos];
      leaves[leafOf[sourceIndex]].sources[positionOf[sourceIndex]] = sourceIndex;
    }
    for (const leaf of leaves) {
      const blockCount = (leaf.sources.length + (1 << BLOCK_SHIFT) - 1) >> BLOCK_SHIFT;
      leaf.blocks = new Float64Array(aggCount * blockCount * STAT_SIZE);
      for (let block = 0; aggCount > 0 && block < blockCount; block += 1) {
        recountBlock(rows, aggColumns, leaf, block);
      }
    }
    return { rows, order, groupColumns, aggColumns, sort, groupCount, roots, leaves, leafOf, positionOf };
  };

  // 前の状態へ、変わった行の分だけを反映します。作り直しが要るときは false(状態は使えなくなる)。
  const patchState = (current: BuildState<T>, rows: T[]): boolean => {
    const { rows: previous, aggColumns, leaves, leafOf, positionOf } = current;
    const dirtyBlocks = new Map<BuildNode<T>, Set<number>>();
    let changed = false;
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      if (row === previous[i]) {
        continue;
      }
      changed = true;
      const leafId = leafOf[i];
      if (leafId < 0) {
        continue;
      }
      const leaf = leaves[leafId];
      for (let node: BuildNode<T> | null = leaf; node !== null; node = node.parent) {
        const raw = getCellValue(row, node.column);
        // 同じ値(オブジェクトでない)なら文字にするまでもなく同じグループです。
        if ((!Object.is(raw, node.raw) || typeof raw === 'object') && encodeGroupBucket(node.column, raw, row) !== node.bucket) {
          return false;
        }
        if (node.firstSourceIndex === i) {
          // 見出しの元の行が変わった: 値と文字を読み直します。
          node.raw = raw;
          markDirty(node);
        }
      }
      if (aggColumns.length > 0) {
        let blocks = dirtyBlocks.get(leaf);
        if (blocks === undefined) {
          blocks = new Set();
          dirtyBlocks.set(leaf, blocks);
        }
        blocks.add(positionOf[i] >> BLOCK_SHIFT);
      }
    }
    if (!changed) {
      return false;
    }
    for (const [leaf, blocks] of dirtyBlocks) {
      markDirty(leaf);
      for (const block of blocks) {
        recountBlock(rows, aggColumns, leaf, block);
      }
    }
    current.rows = rows;
    return true;
  };

  // グループの集計の途中の値(いちばん下は区切りから、上は子から)。
  const resolveTotals = (node: BuildNode<T>, aggCount: number): BuiltinAggAccumulator[] => {
    const totals: BuiltinAggAccumulator[] = [];
    for (let j = 0; j < aggCount; j += 1) {
      const total = createBuiltinAggAccumulator();
      const add = (numericCount: number, sum: number, min: number, max: number) => {
        if (numericCount > 0) {
          total.numericCount += numericCount;
          total.sum += sum;
          total.min = Math.min(total.min, min);
          total.max = Math.max(total.max, max);
        }
      };
      if (node.children.length === 0) {
        total.count = node.sources.length;
        const { blocks } = node;
        for (let at = j * STAT_SIZE; at < blocks.length; at += aggCount * STAT_SIZE) {
          add(blocks[at], blocks[at + 1], blocks[at + 2], blocks[at + 3]);
        }
      } else {
        for (const child of node.children) {
          const part = child.totals[j];
          total.count += part.count;
          add(part.numericCount, part.sum, part.min, part.max);
        }
      }
      totals.push(total);
    }
    return totals;
  };

  // 公開するノードを作ります(変わっていないグループは前のノードのまま)。不正な aggFunc 文字列は aggregates 未設定のまま
  //   残します(表示は空セル)。
  const publishNode = (node: BuildNode<T>, current: BuildState<T>): GroupTreeNode => {
    const last = node.output;
    if (!node.dirty && last !== null) {
      return last;
    }
    node.dirty = false;
    const { rows, aggColumns } = current;
    const children = publishSiblings(node.children, node.level + 1, last?.children ?? null, current);
    node.totals = resolveTotals(node, aggColumns.length);
    const aggregates: GridGroupRow['aggregates'] = {};
    aggColumns.forEach((column, j) => {
      if (typeof column.aggFunc === 'function') {
        aggregates[column.key] = (column.aggFunc as GridAggFunc<T>)({
          values: node.customValues[j],
          rows: node.customRows,
          column,
        });
      } else if (isBuiltinAggFuncName(column.aggFunc)) {
        aggregates[column.key] = finalizeBuiltinAgg(column.aggFunc as GridAggFuncName, node.totals[j]);
      }
    });
    const isEmpty = node.bucket === 'e';
    const value = isEmpty ? null : node.raw;
    const label = isEmpty ? GROUP_EMPTY_LABEL : resolveGroupLabel(node.column, node.raw, rows[node.firstSourceIndex]);
    // 見出しと集計が前と同じなら、前のグループ行のままにします(そのグループ行を描き直さない)。
    let groupRow = last?.groupRow;
    if (
      groupRow === undefined ||
      groupRow.label !== label ||
      !Object.is(groupRow.value, value) ||
      !Object.keys(aggregates).every((key) => Object.is(groupRow?.aggregates[key], aggregates[key]))
    ) {
      groupRow = {
        kind: 'group',
        groupKey: node.groupKey,
        columnKey: node.column.key,
        value,
        label,
        level: node.level,
        leafCount: children.reduce((sum, child) => sum + child.groupRow.leafCount, node.sources.length),
        aggregates,
      };
    }
    if (last === null || groupRow !== last.groupRow || children !== last.children) {
      node.output = { groupRow, children, leafSourceIndexes: node.sources };
    }
    return node.output as GroupTreeNode;
  };

  // 同じ親の下のグループを、表示する順(初出順か集計値の順)で返します。中身も順も前と同じなら前の配列のままです。
  const publishSiblings = (
    siblings: BuildNode<T>[],
    level: number,
    last: GroupTreeNode[] | null,
    current: BuildState<T>,
  ): GroupTreeNode[] => {
    const next = siblings.map((node) => publishNode(node, current));
    sortGroupSiblings(next, level, current.sort, current.groupColumns, current.aggColumns);
    if (last === null) {
      return next;
    }
    if (next.some((node, i) => node.groupRow.groupKey !== last[i].groupRow.groupKey)) {
      reordered = true;
    }
    return next.every((node, i) => node === last[i]) ? last : next;
  };

  const build: GroupTreeBuilder<T>['build'] = (rows, order, groupColumns, aggColumns, sort = NO_SORT) => {
    const hasCustom = aggColumns.some((column) => typeof column.aggFunc === 'function');
    const current = state;
    const patched =
      current !== null &&
      lastTree !== null &&
      current.order === order &&
      current.rows.length === rows.length &&
      current.groupColumns === groupColumns &&
      current.aggColumns === aggColumns &&
      current.sort === sort &&
      patchState(current, rows);
    const next = patched ? (current as BuildState<T>) : createState(rows, order, groupColumns, aggColumns, sort, hasCustom);
    const last = patched ? lastTree : null;
    reordered = false;
    const roots = publishSiblings(next.roots, 0, last?.roots ?? null, next);
    const tree: GroupTree =
      last === null
        ? { roots, groupCount: next.groupCount, shape: {} }
        : roots === last.roots
          ? last
          : { roots, groupCount: last.groupCount, shape: reordered ? {} : last.shape };
    // 自前の集計の関数があるときは毎回作り直すので、控えを持ちません。
    state = hasCustom ? null : next;
    lastTree = hasCustom ? null : tree;
    return tree;
  };

  return {
    build,
    reset: () => {
      state = null;
      lastTree = null;
    },
  };
};

// 控えを持たずに 1 回だけ組み立てます(エクスポートが行を絞って小計を数え直すとき)。
export const buildGroupTree = <T extends object,>(
  rows: T[],
  order: RowOrder,
  groupColumns: GridColumn<T>[],
  aggColumns: GridColumn<T>[],
  sort?: GridSortState,
): GroupTree => createGroupTreeBuilder<T>().build(rows, order, groupColumns, aggColumns, sort);

// 追加(段階 2 DU-24): 同じ親の下のグループ(階層 level)を集計値の順に並べ替えます。
//   並べ替えの条件を先頭から見て、
//     - この階層のグループ元の列 → そこで止める(初出順 = その列で並べた順のまま)、
//     - 集計のある列(aggFunc)→ その集計値で比べる(空値は昇順でも降順でも末尾。行のソートと同じ)、
//     - 上の階層のグループ元の列(兄弟の間で同じ値)/ 下の階層のグループ元の列 / 集計の無い列 → 飛ばす、
//   とします。どの条件でも決まらない兄弟は初出順のまま(安定ソート)です。
const sortGroupSiblings = <T extends object,>(
  siblings: GroupTreeNode[],
  level: number,
  sort: GridSortState,
  groupColumns: GridColumn<T>[],
  aggColumns: GridColumn<T>[],
): void => {
  if (siblings.length === 0) {
    return;
  }
  const comparators: { column: GridColumn<T>; multiplier: number }[] = [];
  for (const entry of sort) {
    if (groupColumns[level]?.key === entry.columnKey) {
      break;
    }
    if (groupColumns.some((column) => column.key === entry.columnKey)) {
      continue;
    }
    const column = aggColumns.find((item) => item.key === entry.columnKey);
    if (column) {
      comparators.push({ column, multiplier: entry.direction === 'asc' ? 1 : -1 });
    }
  }
  if (comparators.length > 0 && siblings.length > 1) {
    siblings.sort((left, right) => {
      for (const { column, multiplier } of comparators) {
        // 変更(列の並べ替え順 sortBy): 集計値も列の並び順で比べます(元の行は無いので row は undefined)。
        const result = compareSortValues(
          applySortBy(column, left.groupRow.aggregates[column.key], undefined),
          applySortBy(column, right.groupRow.aggregates[column.key], undefined),
          multiplier,
        );
        if (result !== 0) {
          return result;
        }
      }
      return 0;
    });
  }
};