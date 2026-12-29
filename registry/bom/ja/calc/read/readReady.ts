// 決まった形(BomRowInput)にそろえてあるデータを読みます。サーバーで計算した結果や、`explode` の行をそのまま受け取る入口です。
//   推測も補いもせず、形を確かめます。違うときは、どの行の何が違うかをまとめて(最大 5 つ)知らせます。
import { buildFromTree, MAX_DEPTH, type TreeNode } from '../graph';
import { BomReadError, createIssueLog, makeIssue, type BomIssue, type BomIssueKind, type IssueDetail } from '../issues';
import { cleanNumber } from '../numbers';
import type { Bom, BomRowInput } from '../types';

const MAX_ERRORS = 5;

// データベースの小数は "0.250" のような文字で届くことがあるので、そのまま数になる文字だけは数として読みます。
const toPlainNumber = (value: unknown): number =>
  typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
const toCode = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value) : '');

export const readReady = <T,>(rows: readonly BomRowInput<T>[]): Bom<T> => {
  const errors: BomIssue[] = [];
  const log = createIssueLog();
  const roots: TreeNode<T>[] = [];
  const path: { node: TreeNode<T>; total: number }[] = [];
  // 展開した結果から途中の組立だけを抜き出すと、階層が 2 や 3 から始まります。最初の行を 0 と読み直し、数もその組立 1 つあたりにします。
  const start = toPlainNumber(rows[0]?.level);
  const base = Number.isInteger(start) && start > 0 ? start : 0;
  let scale = 1;

  for (let index = 0; index < rows.length && errors.length < MAX_ERRORS; index += 1) {
    const row = rows[index] as BomRowInput<T>;
    const fail = (kind: BomIssueKind, detail?: IssueDetail) => errors.push(makeIssue(kind, { row: index, ...detail }));
    const level = toPlainNumber(row.level) - base;
    const isTop = level === 0;
    const code = toCode(row.code);
    const qty = isTop && (base > 0 || row.qty == null) ? 1 : toPlainNumber(row.qty);
    if (base > 0 && index > 0 && level <= 0) {
      fail('below-start');
      continue;
    }
    if (!Number.isInteger(level) || level < 0) {
      fail('level-invalid');
      continue;
    }
    if (level > MAX_DEPTH) {
      fail('too-deep', { values: [MAX_DEPTH] });
      continue;
    }
    if (code === '') {
      fail('code-missing');
      continue;
    }
    if (!Number.isFinite(qty)) {
      fail('qty-invalid');
      continue;
    }
    if (level > path.length) {
      fail('level-jump', { values: [path.length - 1, level] });
      continue;
    }
    const above = level > 0 ? path[level - 1] : undefined;
    if (above && row.parent === undefined) {
      fail('parent-missing');
      continue;
    }
    const parent = base > 0 && isTop ? '' : toCode(row.parent);
    if (parent !== (above?.node.code ?? '')) {
      fail('parent-mismatch', { codes: [parent, above?.node.code ?? ''] });
      continue;
    }
    if (isTop) {
      // 何台分かで渡された一覧(一番上の累積数が 1 でない)も、1 つあたりに直して照らし合わせます。
      scale = toPlainNumber(row.totalQty) || 1;
    }
    const total = cleanNumber((above?.total ?? 1) * qty);
    const given = row.totalQty == null ? total : toPlainNumber(row.totalQty) / scale;
    if (!isTop && !(Math.abs(given - total) <= Math.abs(total) * 1e-6)) {
      log.add('total-mismatch', { row: index });
    }
    const node: TreeNode<T> = {
      code,
      qty,
      pos: row.pos == null ? undefined : toCode(row.pos) || undefined,
      replaces: row.replaces == null ? undefined : toCode(row.replaces) || undefined,
      hasMore: row.hasMore === true,
      data: row.data,
      children: [],
      row: index,
    };
    (above?.node.children ?? roots).push(node);
    path.length = level;
    path.push({ node, total: isTop ? 1 : total });
  }
  if (errors.length > 0) {
    throw new BomReadError(errors);
  }
  if (base > 0) {
    log.add('starts-below');
  }
  // 「組立・組立・中身・中身」の順で届くと、中身が全部あとの組立に付きます。品番が同じなので、親の照らし合わせでは見つかりません。
  const look = (nodes: readonly TreeNode<T>[]): void => {
    nodes.forEach((node, index) => {
      const next = nodes[index + 1];
      if (next && next.code === node.code && !node.hasMore && node.children.length === 0 && next.children.length > 0) {
        log.add('contents-order', { row: node.row, codes: [node.code] });
      }
      look(node.children);
    });
  };
  look(roots);
  return buildFromTree(roots, log.list());
};