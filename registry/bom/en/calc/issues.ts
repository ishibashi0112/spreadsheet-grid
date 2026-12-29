// What reading and checking found, and the sentences for it.
//   The calculation returns only a kind and a place; describeBomIssue writes the sentence (use kind to write your own).

/** Kind of issue. */
export type BomIssueKind =
  // Filled in or noticed while reading (notices)
  | 'code-empty'
  | 'qty-empty'
  | 'qty-unreadable'
  | 'qty-uneven'
  | 'read-as-exploded'
  | 'maybe-exploded'
  | 'line-repeated'
  | 'parent-row-missing'
  | 'id-duplicate'
  | 'loop-removed'
  | 'level-skipped'
  | 'path-ambiguous'
  | 'path-filled'
  | 'path-parent-missing'
  | 'children-missing'
  | 'starts-below'
  | 'contents-order'
  | 'total-mismatch'
  // Found by the data check (checkBom)
  | 'loop'
  | 'spelling'
  | 'qty-not-positive'
  | 'duplicate'
  | 'variants'
  // Data that cannot be read (BomReadError)
  | 'not-rows'
  | 'not-a-row'
  | 'field-missing'
  | 'field-object'
  | 'children-not-array'
  | 'level-unreadable'
  | 'too-deep'
  | 'separator-unknown'
  | 'path-without-code'
  | 'exploded-order'
  | 'level-invalid'
  | 'level-jump'
  | 'code-missing'
  | 'qty-invalid'
  | 'parent-missing'
  | 'parent-mismatch'
  | 'below-start';

/** One issue. `describeBomIssue` turns it into a sentence. */
export type BomIssue = {
  kind: BomIssueKind;
  /** How many places it applies to. */
  count: number;
  /** Row numbers in your data (from 0, the first 100). Empty when it cannot be told by row. */
  rows: readonly number[];
  /** Part numbers involved (the first 100). */
  codes: readonly string[];
  /** Values shown in the sentence. */
  values: readonly (string | number)[];
};

type Describe = (issue: BomIssue) => string;

const KEEP = 100;
const first = (issue: BomIssue): string => (issue.rows.length > 0 ? ` (first: row ${issue.rows[0]! + 1})` : '');
const at = (issue: BomIssue): string => (issue.rows.length > 0 ? `Row ${issue.rows[0]! + 1}: ` : '');
const code = (issue: BomIssue, index: number): string => issue.codes[index] ?? '';
const value = (issue: BomIssue, index: number): string => String(issue.values[index] ?? '');

export const TEXTS: Record<BomIssueKind, Describe> = {
  // ---- Filled in or noticed while reading (notices) ----
  'code-empty': (i) => `${i.count} row(s) have no part number${first(i)}.`,
  'qty-empty': (i) => `${i.count} row(s) have no quantity; 1 was used${first(i)}.`,
  'qty-unreadable': (i) => `${i.count} row(s) have a quantity that is not a number (such as "${value(i, 0)}"); 1 was used${first(i)}.`,
  'qty-uneven': (i) => `${i.count} row(s) have a total quantity that the parent quantity does not divide${first(i)}. If the column is per parent, remove qtyPer.`,
  'read-as-exploded': () => 'The contents of an assembly are repeated wherever it is used, so the rows were read as an exploded list. Pass exploded: false if that is wrong.',
  'maybe-exploded': () => 'The rows look like an exploded list, but the contents of the same part differ from place to place, so they were read as a parent-child table. Pass exploded: true or false.',
  'line-repeated': (i) => `${i.count} line(s) repeat the same parent, part, quantity and position, and all of them are counted (such as ${code(i, 1)} in ${code(i, 0)}). If this is an exploded list, put the children right after their parent.`,
  'parent-row-missing': (i) => `${i.count} row(s) point to a parent row that is not in the data; they were placed at the top${first(i)}.`,
  'id-duplicate': (i) => `${i.count} row(s) reuse a row ID${first(i)}. Rows below were attached to the first one.`,
  'loop-removed': (i) => `${i.count} row(s) form a loop and were left out${first(i)}.`,
  'level-skipped': (i) => `${i.count} row(s) skip a level; they were attached to the nearest row above${first(i)}.`,
  'path-ambiguous': (i) => `${i.count} row(s) reuse a path, so it is not clear which one the rows below belong to${first(i)}.`,
  'path-filled': (i) => `${i.count} level(s) had no row and were filled in from the path.`,
  'path-parent-missing': (i) => `${i.count} row(s) have no row for the number right above them${first(i)}.`,
  'children-missing': (i) => `No row has "${value(i, 0)}" given as children, so the items were read as having no contents.`,
  'starts-below': () => 'The rows start below the top level, so quantities are counted per one item of the first row.',
  'contents-order': (i) => `In ${i.count} place(s) the same assembly comes twice in a row and only the second has contents${first(i)}. Put the contents right after each assembly.`,
  'total-mismatch': (i) => `${i.count} row(s) have a totalQty that is not parent total × qty; the calculated value is used${first(i)}.`,
  // ---- Found by the data check (checkBom) ----
  loop: (i) => `The structure loops back on itself: ${i.codes.join(' contains ')}`,
  spelling: (i) => `Part numbers that differ only in spelling: ${i.codes.map((c) => `"${c}"`).join(' and ')}`,
  'qty-not-positive': (i) => `The quantity is ${value(i, 0)}: ${code(i, 1)} in ${code(i, 0)}`,
  duplicate: (i) => `The same part is on ${i.count} lines of one assembly and the position does not tell them apart: ${code(i, 1)} in ${code(i, 0)}`,
  variants: (i) => `The same part number has different contents in different places (${i.count} kinds): ${code(i, 0)}`,
  // ---- Data that cannot be read (BomReadError) ----
  'not-rows': () => 'The data is not an array of rows.',
  'not-a-row': (i) => `${at(i)}not an object.`,
  'field-missing': (i) => `No row has the column "${value(i, 1)}" given as ${value(i, 0)}. Columns found: ${value(i, 2)}`,
  'field-object': (i) => `${at(i)}the value for ${value(i, 0)} is an object. Pass a function such as (row) => row.… instead.`,
  'children-not-array': (i) => `${at(i)}the value for children is not an array.`,
  'level-unreadable': (i) => `${at(i)}the level "${value(i, 0)}" cannot be read.`,
  'too-deep': (i) => `${at(i)}the structure is deeper than ${value(i, 0)} levels. The level or parent column may be wrong.`,
  'separator-unknown': () => 'The separator of the path cannot be found. Pass the character, or the number of digits per level, as separator.',
  'path-without-code': () => 'Outline numbers (1.2.3) or parent paths alone do not tell the part number. Pass the part number column as code.',
  'exploded-order': (i) => `${at(i)}the parent is "${code(i, 0)}", but it is not above this row. In an exploded list, put the children right after their parent.`,
  'level-invalid': (i) => `${at(i)}level is not an integer of 0 or more.`,
  'level-jump': (i) => `${at(i)}the level jumps from ${value(i, 0)} to ${value(i, 1)}.`,
  'code-missing': (i) => `${at(i)}code is missing.`,
  'qty-invalid': (i) => `${at(i)}qty is not a number.`,
  'parent-missing': (i) => `${at(i)}parent is missing.`,
  'parent-mismatch': (i) => `${at(i)}parent is "${code(i, 0) || 'none'}", but the row comes under "${code(i, 1) || 'none'}". Put the children right after their parent.`,
  'below-start': (i) => `${at(i)}this row is not under the first row. When starting below the top level, pass one assembly and the rows under it only.`,
};

/** Turns an issue into a sentence. */
export const describeBomIssue = (issue: BomIssue): string => TEXTS[issue.kind](issue);

/** Thrown when the data does not have the expected shape. `issues` holds which row is wrong and why (5 at most). */
export class BomReadError extends Error {
  readonly issues: readonly BomIssue[];

  constructor(issues: readonly BomIssue[]) {
    super(issues.map(describeBomIssue).join('\n'));
    this.name = 'BomReadError';
    this.issues = issues;
  }
}

export type IssueDetail = { row?: number | undefined; codes?: readonly string[]; values?: readonly (string | number)[] };
export const makeIssue = (kind: BomIssueKind, detail: IssueDetail = {}, count = 1): BomIssue => ({
  kind,
  count,
  rows: detail.row === undefined ? [] : [detail.row],
  codes: detail.codes ?? [],
  values: detail.values ?? [],
});
export const failRead = (kind: BomIssueKind, detail?: IssueDetail): never => {
  throw new BomReadError([makeIssue(kind, detail)]);
};

// Gathers issues of the same kind into one with a count (so a table of a million rows does not give a million issues).
export type IssueLog = { add: (kind: BomIssueKind, detail?: IssueDetail) => void; list: () => BomIssue[] };
export const createIssueLog = (): IssueLog => {
  const found = new Map<BomIssueKind, { count: number; rows: number[]; codes: Set<string>; values: readonly (string | number)[] }>();
  return {
    add: (kind, { row, codes = [], values = [] } = {}) => {
      let entry = found.get(kind);
      if (!entry) {
        entry = { count: 0, rows: [], codes: new Set(), values };
        found.set(kind, entry);
      }
      entry.count += 1;
      if (row !== undefined && entry.rows.length < KEEP) {
        entry.rows.push(row);
      }
      for (const item of codes) {
        if (entry.codes.size < KEEP) {
          entry.codes.add(item);
        }
      }
    },
    list: () => [...found].map(([kind, entry]) => ({ kind, count: entry.count, rows: entry.rows, codes: [...entry.codes], values: entry.values })),
  };
};