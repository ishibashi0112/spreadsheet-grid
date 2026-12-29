// Reads data already in the fixed form (BomRowInput): results calculated on a server, or the rows of `explode` as they are.
//   Nothing is guessed or filled in; the form is checked. If it is wrong, the error says which rows and why (5 at most).
import { buildFromTree, MAX_DEPTH, type TreeNode } from '../graph';
import { BomReadError, createIssueLog, makeIssue, type BomIssue, type BomIssueKind, type IssueDetail } from '../issues';
import { cleanNumber } from '../numbers';
import type { Bom, BomRowInput } from '../types';

const MAX_ERRORS = 5;

// Database decimals may arrive as text such as "0.250", so text that is plainly a number is read as one.
const toPlainNumber = (value: unknown): number =>
  typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
const toCode = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value) : '');

export const readReady = <T,>(rows: readonly BomRowInput<T>[]): Bom<T> => {
  const errors: BomIssue[] = [];
  const log = createIssueLog();
  const roots: TreeNode<T>[] = [];
  const path: { node: TreeNode<T>; total: number }[] = [];
  // An assembly taken out of an exploded list starts at level 2 or 3. The first row becomes level 0, and quantities are counted per one of that assembly.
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
      // A list made for several units (the top total is not 1) is also brought back to one unit before it is checked.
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
  // If rows arrive as "assembly, assembly, contents, contents", everything ends up in the last assembly. The part number is the same, so checking the parent does not find it.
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