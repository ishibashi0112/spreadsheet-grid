// Builds trees from tables that show the level (row ID, level, path, one column per level) and from nested data.
import { bareEntry, buildFromTree, MAX_DEPTH, type TreeNode } from '../graph';
import { createIssueLog, failRead, type IssueLog } from '../issues';
import { cleanNumber, toHalfWidth } from '../numbers';
import type { Bom, BomColumnsShape, BomIdShape, BomLevelShape, BomNestedShape, BomPathShape } from '../types';
import { assertColumns, assertRows, entryReader, readRaw, textReader } from './fields';
import { readPathKeys } from './pathKeys';

type TreeShape<T> = BomIdShape<T> | BomLevelShape<T> | BomPathShape<T> | BomColumnsShape<T> | BomNestedShape<T>;

export const readTree = <T extends object>(rows: readonly T[], options: TreeShape<T>): Bom<T> => {
  const log = createIssueLog();
  assertColumns(rows, { qty: options.shape === 'nested' ? undefined : options.qty });
  const roots = readRoots(rows, options, log);
  if (options.qtyPer === 'top') {
    fromTotals(roots, log);
  }
  return buildFromTree(roots, log.list());
};

const readRoots = <T extends object>(rows: readonly T[], options: TreeShape<T>, log: IssueLog): TreeNode<T>[] => {
  switch (options.shape) {
    case 'id':
      return readById(rows, options, log);
    case 'level':
      return readByLevel(rows, options, log);
    case 'path':
      return readByPath(rows, options, log);
    case 'columns':
      return readByColumns(rows, options, log);
    case 'nested':
      return readNested(rows, options, log);
  }
};

// Turns quantities per top item (total quantities) into quantities per parent.
const fromTotals = <T,>(roots: readonly TreeNode<T>[], log: IssueLog): void => {
  const go = (node: TreeNode<T>, above: number, depth: number) => {
    const total = node.qty;
    if (above !== 0) {
      node.qty = cleanNumber(total / above);
    }
    if (Number.isInteger(total) && !Number.isInteger(node.qty)) {
      log.add('qty-uneven', { row: node.row });
    }
    if (depth <= MAX_DEPTH) {
      node.children.forEach((child) => go(child, total, depth + 1));
    }
  };
  roots.forEach((root) => go(root, 1, 0));
};

const readById = <T extends object>(rows: readonly T[], options: BomIdShape<T>, log: IssueLog): TreeNode<T>[] => {
  assertColumns(rows, { code: options.code, id: options.id, ...(rows.length > 1 && { parentId: options.parentId }) });
  const readId = textReader('id', options.id);
  const readUp = textReader('parentId', options.parentId);
  const readCode = textReader('code', options.code);
  const readEntry = entryReader(options, log);
  const byId = new Map<string, TreeNode<T>>();
  const list: { node: TreeNode<T>; up: string }[] = [];
  rows.forEach((row, index) => {
    const id = readId(row, index);
    const code = readCode(row, index);
    if (id === '' && code === '') {
      return;
    }
    const up = readUp(row, index);
    const node: TreeNode<T> = { ...readEntry(row, index, up === '' || up === '0', code), children: [], row: index };
    list.push({ node, up });
    if (byId.has(id)) {
      log.add('id-duplicate', { row: index });
    } else {
      byId.set(id, node);
    }
  });
  const roots: TreeNode<T>[] = [];
  for (const { node, up } of list) {
    // A parent ID of 0 often means "no parent". Rows are attached to ID 0 only if there is a row with that ID.
    const above = up === '' ? undefined : byId.get(up);
    if (above) {
      above.children.push(node);
      continue;
    }
    roots.push(node);
    if (up !== '' && up !== '0') {
      log.add('parent-row-missing', { row: node.row });
    }
  }
  // Rows that cannot be reached from the top form a loop.
  const reached = new Set<TreeNode<T>>(roots);
  for (const node of reached) {
    node.children.forEach((child) => reached.add(child));
  }
  if (reached.size < list.length) {
    for (const { node } of list) {
      if (!reached.has(node)) {
        log.add('loop-removed', { row: node.row, codes: [node.code] });
      }
    }
  }
  return roots;
};

const readByLevel = <T extends object>(rows: readonly T[], options: BomLevelShape<T>, log: IssueLog): TreeNode<T>[] => {
  assertColumns(rows, { code: options.code, level: options.level });
  const readLevel = textReader('level', options.level);
  const readCode = textReader('code', options.code);
  const readEntry = entryReader(options, log);
  const roots: TreeNode<T>[] = [];
  const stack: { level: number; node: TreeNode<T> }[] = [];
  rows.forEach((row, index) => {
    const text = readLevel(row, index);
    const code = readCode(row, index);
    if (text === '' && code === '') {
      return;
    }
    // A value with exactly one run of digits is read as the level. Numbers like 1.2.3 belong to shape: 'path', so they stop here.
    const digits = /^\D*(\d+)\D*$/.exec(toHalfWidth(text))?.[1];
    if (digits === undefined || /^-\d/.test(text)) {
      failRead('level-unreadable', { row: index, values: [text] });
    }
    const level = Number(digits);
    while (stack.length > 0 && stack[stack.length - 1]!.level >= level) {
      stack.pop();
    }
    const above = stack[stack.length - 1];
    const node: TreeNode<T> = { ...readEntry(row, index, !above, code), children: [], row: index };
    if (above) {
      if (level > above.level + 1) {
        log.add('level-skipped', { row: index });
      }
      above.node.children.push(node);
    } else {
      roots.push(node);
    }
    stack.push({ level, node });
  });
  return roots;
};

const readByPath = <T extends object>(rows: readonly T[], options: BomPathShape<T>, log: IssueLog): TreeNode<T>[] => {
  assertColumns(rows, { code: options.code, path: options.path });
  const readPath = textReader('path', options.path);
  const readCode = options.code === undefined ? undefined : textReader('code', options.code);
  const ofParent = options.pathOf === 'parent';
  if (ofParent && !readCode) {
    failRead('path-without-code');
  }
  const texts = rows.map((row, index) => readPath(row, index));
  const codes = rows.map((row, index) => readCode?.(row, index) ?? '');
  const keys = readPathKeys(texts, options.separator);
  const paths = texts.map(keys.clean);

  // If the path is made of part numbers, levels without a row can be filled in from it. Numbers like 1.2.3 do not tell the part number, so nothing is filled in.
  const isNumbering = paths.every((path) => path === '' || /^\d{1,2}$/.test(keys.tail(path)));
  const matches = paths.filter((path, index) => path !== '' && keys.tail(path) === toHalfWidth(codes[index]!)).length;
  const filled = paths.filter((path) => path !== '').length;
  const isJoined = readCode && !ofParent ? matches * 2 >= filled : !isNumbering;
  if (!readCode && isNumbering && filled > 0) {
    failRead('path-without-code');
  }

  const readEntry = entryReader(options, log);
  const byKey = new Map<string, TreeNode<T>>();
  const list: { node: TreeNode<T>; up: string; key: string }[] = [];
  rows.forEach((row, index) => {
    const path = paths[index]!;
    const own = codes[index]!;
    if (path === '' && own === '') {
      return;
    }
    const up = ofParent ? path : keys.up(path);
    const key = ofParent ? keys.join(up, toHalfWidth(own)) : path;
    const node: TreeNode<T> = { ...readEntry(row, index, up === '', own || (isJoined ? keys.tail(key) : '')), children: [], row: index };
    if (!byKey.has(key)) {
      byKey.set(key, node);
    }
    list.push({ node, up, key });
  });

  const roots: TreeNode<T>[] = [];
  const find = (key: string): TreeNode<T> | undefined => {
    if (key === '') {
      return undefined;
    }
    const known = byKey.get(key);
    if (known) {
      return known;
    }
    if (!isJoined) {
      return find(keys.up(key));
    }
    const code = keys.tail(key);
    const node: TreeNode<T> = { ...bareEntry(code), children: [] };
    log.add('path-filled', { codes: [code] });
    byKey.set(key, node);
    (find(keys.up(key))?.children ?? roots).push(node);
    return node;
  };
  // When two rows share a path (the same assembly twice under one parent), rows below go to the one that came last before them.
  for (const { node, up, key } of list) {
    if (up !== '' && !isJoined && !byKey.has(up)) {
      log.add('path-parent-missing', { row: node.row });
    }
    (find(up)?.children ?? roots).push(node);
    if (key !== '') {
      byKey.set(key, node);
    }
  }
  const withContents = new Set(list.filter(({ node }) => node.children.length > 0).map(({ key }) => key));
  for (const { node, key } of list) {
    if (node.children.length === 0 && withContents.has(key)) {
      log.add('path-ambiguous', { row: node.row, codes: [node.code] });
    }
  }
  return roots;
};

const readByColumns = <T extends object>(rows: readonly T[], options: BomColumnsShape<T>, log: IssueLog): TreeNode<T>[] => {
  assertColumns(rows, Object.fromEntries(options.columns.map((column, index) => [`columns[${index}]`, column])));
  const readers = options.columns.map((column, index) => textReader(`columns[${index}]`, column));
  const readEntry = entryReader(options, log);
  const roots: TreeNode<T>[] = [];
  const stack: (TreeNode<T> | undefined)[] = [];
  const place = (node: TreeNode<T>, depth: number) => {
    stack.length = Math.min(stack.length, depth);
    let above = stack.length - 1;
    while (above >= 0 && !stack[above]) {
      above -= 1;
    }
    (stack[above]?.children ?? roots).push(node);
    stack[depth] = node;
  };
  rows.forEach((row, index) => {
    const cells = readers.map((read) => read(row, index));
    let depth = cells.length - 1;
    while (depth >= 0 && cells[depth] === '') {
      depth -= 1;
    }
    if (depth < 0) {
      return;
    }
    // In tables that repeat the upper part numbers on every row, a new assembly starts where they change.
    for (let above = 0; above < depth; above += 1) {
      const cell = cells[above]!;
      if (cell !== '' && stack[above]?.code !== cell) {
        place({ ...bareEntry(cell), children: [] }, above);
      }
    }
    place({ ...readEntry(row, index, depth === 0, cells[depth]), children: [], row: index }, depth);
  });
  return roots;
};

const readNested = <T extends object>(rows: readonly T[], options: BomNestedShape<T>, log: IssueLog): TreeNode<T>[] => {
  assertColumns(rows, { code: options.code });
  const { children: field } = options;
  if (typeof field === 'string' && rows.length > 0 && !rows.some((row) => field in row)) {
    log.add('children-missing', { values: [field] });
  }
  const readEntry = entryReader(options, log);
  let count = 0;
  const go = (row: T, depth: number): TreeNode<T> => {
    const index = count;
    count += 1;
    if (depth > MAX_DEPTH) {
      failRead('too-deep', { row: index, values: [MAX_DEPTH] });
    }
    const inside = readRaw(field, row) ?? [];
    if (!Array.isArray(inside)) {
      failRead('children-not-array', { row: index });
    }
    assertRows(inside);
    return { ...readEntry(row, index, depth === 0), children: (inside as T[]).map((child) => go(child, depth + 1)), row: index };
  };
  return rows.map((row) => go(row, 0));
};