// Reads a table with a parent part number column (the contents of an assembly are written once).
//   Exploded lists have a parent column too, but repeat the contents of an assembly wherever it is used. Read as a parent-child table, the
//   quantities would double or triple, so the order of the rows is used to tell them apart (or say so with exploded).
import { bareEntry, buildFromTree, finishBom, makeItem, type MutableItem, type MutableLine, type TreeNode } from '../graph';
import { createIssueLog, failRead } from '../issues';
import type { Bom, BomParentShape } from '../types';
import { assertColumns, entryReader, textReader, type ReadEntry, type ReadText } from './fields';

export const readParent = <T extends object>(rows: readonly T[], options: BomParentShape<T>): Bom<T> => {
  // A table of product rows only (a single part) may have no parent column.
  assertColumns(rows, { code: options.code, qty: options.qty, ...(rows.length > 1 && { parent: options.parent }) });
  const readCode = textReader('code', options.code);
  const readUp = textReader('parent', options.parent);

  if (options.exploded !== false) {
    const log = createIssueLog();
    const listed = readListed(rows, readCode, readUp, entryReader(options, log), options.exploded === true);
    if (listed) {
      if (options.exploded) {
        return buildFromTree(listed.roots, log.list());
      }
      const bom = buildFromTree(listed.roots, []);
      if (listed.repeated.every((code) => bom.byCode.get(code)?.length === 1)) {
        log.add('read-as-exploded');
        return { ...bom, notices: log.list() };
      }
      return readTable(rows, readCode, readUp, options, true);
    }
  }
  return readTable(rows, readCode, readUp, options, false);
};

// The parent-child table. Each row makes one line.
const readTable = <T extends object>(
  rows: readonly T[],
  readCode: ReadText<T>,
  readUp: ReadText<T>,
  options: BomParentShape<T>,
  unclear: boolean,
): Bom<T> => {
  const log = createIssueLog();
  if (unclear) {
    log.add('maybe-exploded');
  }
  const readEntry = entryReader(options, log);
  const items = new Map<string, MutableItem<T>>();
  const itemOf = (code: string, data?: T): MutableItem<T> => {
    let item = items.get(code);
    if (!item) {
      item = makeItem(code, code, data);
      items.set(code, item);
    }
    item.data ??= data;
    return item;
  };
  rows.forEach((row, index) => {
    const code = readCode(row, index);
    const up = readUp(row, index);
    if (code === '') {
      // A row without a part number and a parent is taken for an empty row at the end of the table.
      if (up !== '') {
        log.add('code-empty', { row: index });
      }
      return;
    }
    const entry = readEntry(row, index, up === '', code);
    if (up === '') {
      // A row without a parent is not a line but information about the product.
      const item = itemOf(code);
      item.isProduct = true;
      item.data = row;
      item.hasMore ||= entry.hasMore;
      return;
    }
    const child = itemOf(code, row);
    child.hasMore ||= entry.hasMore;
    const parent = itemOf(up);
    const line: MutableLine<T> = { parent, child, qty: entry.qty, pos: entry.pos, replaces: entry.replaces, data: row };
    parent.lines.push(line);
    child.usedIn.push(line);
  });
  for (const { code, lines } of items.values()) {
    const seen = new Set<string>();
    for (const { child, qty, pos = '', replaces = '' } of lines.length > 1 ? lines : []) {
      const key = [child.id, qty, pos, replaces].join('\u001f');
      if (seen.has(key)) {
        log.add('line-repeated', { codes: [code, child.code] });
      }
      seen.add(key);
    }
  }
  return finishBom(items, log.list());
};

type Listed<T> = { roots: TreeNode<T>[]; /** Assemblies that appear in several places. */ repeated: string[] };
// Attaches the rows to their parents in order, as an exploded list. Undefined if it is a parent-child table (contents written once).
//   How it tells: the parent of every row is somewhere above it, and an assembly that appears in several places has its contents in all of them.
const readListed = <T extends object>(
  rows: readonly T[],
  readCode: ReadText<T>,
  readUp: ReadText<T>,
  readEntry: ReadEntry<T>,
  required: boolean,
): Listed<T> | undefined => {
  const children = new Set<string>();
  rows.forEach((row, index) => {
    if (readUp(row, index) !== '') {
      children.add(readCode(row, index));
    }
  });
  const roots: TreeNode<T>[] = [];
  const rootCodes = new Set<string>();
  const stack: TreeNode<T>[] = [];
  const places = new Map<string, { count: number; filled: number }>();
  const push = (node: TreeNode<T>) => {
    const up = stack[stack.length - 1];
    if (up) {
      up.children.push(node);
      if (up.children.length === 1) {
        places.get(up.code)!.filled += 1;
      }
    } else {
      roots.push(node);
      rootCodes.add(node.code);
    }
    stack.push(node);
    const place = places.get(node.code);
    if (place) {
      place.count += 1;
    } else {
      places.set(node.code, { count: 1, filled: 0 });
    }
  };
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index] as T;
    const code = readCode(row, index);
    const up = readUp(row, index);
    if (code === '' && up === '') {
      continue;
    }
    while (stack.length > 0 && stack[stack.length - 1]!.code !== up) {
      stack.pop();
    }
    if (stack.length === 0 && up !== '') {
      if (children.has(up) || rootCodes.has(up)) {
        return required ? failRead('exploded-order', { row: index, codes: [up] }) : undefined;
      }
      // A list that leaves out the row of the top item.
      push({ ...bareEntry(up), children: [] });
    }
    push({ ...readEntry(row, index, up === '', code), children: [], row: index });
  }
  const repeated: string[] = [];
  for (const [code, { count, filled }] of places) {
    if (count > 1 && filled > 0) {
      if (filled < count && !required) {
        return undefined;
      }
      repeated.push(code);
    }
  }
  return required || repeated.length > 0 ? { roots, repeated } : undefined;
};