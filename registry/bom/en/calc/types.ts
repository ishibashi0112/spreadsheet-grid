// Public types.
//   A loaded BOM is not a tree but linked items (BomItem) and the lines inside them (BomLine). The contents of an assembly are kept once,
//   and rows (BomRow) are created for each place when it is exploded, so an assembly used in thousands of places costs only its lines.
import type { BomIssue } from './issues';

/** Where to read a value from a row: a column name, or a function that receives the row. */
export type BomField<T> = (keyof T & string) | ((row: T) => unknown);

/** Columns that every shape can have. */
type BomPartFields<T> = {
  /** Quantity. Left out, every line counts as 1. */
  qty?: BomField<T> | undefined;
  /** Position (find number, reference). Tells apart two lines of the same part in one assembly. */
  pos?: BomField<T> | undefined;
  /** The part number that the item of this row replaced. The comparison then shows a successor part as one row. */
  replaces?: BomField<T> | undefined;
  /** Marks (true) an item that has contents you did not include. Use it when you pass only the upper levels, so it is not taken for a part. */
  hasMore?: BomField<T> | undefined;
};
type BomCodeField<T> = {
  /** Part number. */
  code: BomField<T>;
};
type BomQtyPer = {
  /** Whether the quantity column is per parent (default) or per top item (total quantity). */
  qtyPer?: 'parent' | 'top' | undefined;
};

/** A table with a parent part number column, where the contents of an assembly are written once (the usual database table). */
export type BomParentShape<T> = BomPartFields<T> &
  BomCodeField<T> & {
    shape: 'parent';
    /** Parent part number. A row without one is read as a product row (information about the item). */
    parent: BomField<T>;
    /** Whether this is an exploded list that repeats the contents of an assembly wherever it is used. Left out, the order of the rows decides, and notices says so. */
    exploded?: boolean | undefined;
  };
/** A table with a row ID column and a parent row ID column. */
export type BomIdShape<T> = BomPartFields<T> &
  BomCodeField<T> &
  BomQtyPer & { shape: 'id'; id: BomField<T>; /** ID of the parent row. Rows with an empty ID or 0 go to the top. */ parentId: BomField<T> };
/** A table with a level column. Children come right after their parent. */
export type BomLevelShape<T> = BomPartFields<T> &
  BomCodeField<T> &
  BomQtyPer & { shape: 'level'; /** The level. `2`, `"..2"` and `"Level 2"` can all be read (it does not have to start at 0). */ level: BomField<T> };
/** A table with a path (`111_222_333`) or an outline number (`1.2.3`). */
export type BomPathShape<T> = BomPartFields<T> &
  BomQtyPer & {
    shape: 'path';
    path: BomField<T>;
    /** Part number. Left out, the last piece of the path is used (`333` of `111_222_333`). */
    code?: BomField<T> | undefined;
    /** The separator of the path, or the number of digits per level for `001002003`. Left out, it is found from the values. */
    separator?: string | number | undefined;
    /** What the path points to: the row itself (default) or its parent. */
    pathOf?: 'self' | 'parent' | undefined;
  };
/** A table with one column per level (L1, L2, L3 …). */
export type BomColumnsShape<T> = BomPartFields<T> & BomQtyPer & { shape: 'columns'; /** From the top level down. */ columns: readonly BomField<T>[] };
/** Nested data. */
export type BomNestedShape<T> = BomPartFields<T> & BomCodeField<T> & BomQtyPer & { shape: 'nested'; /** The array of children. */ children: BomField<T> };
/** Data already in the fixed form (BomRowInput). Nothing is guessed or filled in; the form is checked while reading. */
export type BomReadyShape = { shape: 'ready' };

export type ReadBomOptions<T> = BomParentShape<T> | BomIdShape<T> | BomLevelShape<T> | BomPathShape<T> | BomColumnsShape<T> | BomNestedShape<T>;

/** One line inside an assembly. */
export type BomLine<T> = {
  readonly parent: BomItem<T>;
  readonly child: BomItem<T>;
  /** Quantity per parent. */
  readonly qty: number;
  readonly pos: string | undefined;
  readonly replaces: string | undefined;
  /** The row this line was read from. Undefined when a level without a row was filled in, for example from a path. */
  readonly data: T | undefined;
  /** For exploded lists: the contents of this place. Left out, it is child.lines. */
  readonly contents?: readonly BomLine<T>[] | undefined;
};
/** One item. */
export type BomItem<T> = {
  /** ID of the item. Usually the part number; when assemblies share a number but differ in contents, the second one on gets another id. */
  readonly id: string;
  readonly code: string;
  /** The row of the item: the row without a parent, or else the first line that mentions it. Undefined if there is neither. */
  readonly data: T | undefined;
  /** The lines inside. A part has none. */
  readonly lines: readonly BomLine<T>[];
  /** The lines that use this item. */
  readonly usedIn: readonly BomLine<T>[];
  /** Whether it is a product: it has a row without a parent, or nothing contains it (a product may also be inside another product). */
  readonly isProduct: boolean;
  /** It has contents that are not in this data. */
  readonly hasMore: boolean;
};
/** A loaded BOM. */
export type Bom<T> = {
  /** By item id. */
  readonly items: ReadonlyMap<string, BomItem<T>>;
  /** By part number. There are two or more when assemblies share a number but differ in contents. */
  readonly byCode: ReadonlyMap<string, readonly BomItem<T>[]>;
  readonly products: readonly BomItem<T>[];
  /** What was filled in or looked odd while reading. `describeBomIssue` turns it into sentences. */
  readonly notices: readonly BomIssue[];
};

/** One row of an explosion or where-used list. The rows below a row come right after it. */
export type BomRow<T> = {
  /** Key of the row: the part numbers joined from the top (`TF-100/A100/P330`). Reloading the data gives the same key to the same place. */
  key: string;
  parentKey: string | null;
  /** ID of the item. Pass it to `explode` / `whereUsed` as it is. */
  id: string;
  /** Level. The item you started from (the searched part, for where-used) is 0. */
  level: number;
  code: string;
  /** Part number of the row directly above. Null at the top. */
  parent: string | null;
  /** Quantity. Explosion: per parent. Where-used: how many of the item in the row above go into one of this assembly. */
  qty: number;
  /** Total quantity. Explosion: per one top item (or for `units` of it). Where-used: how many of the searched part go into one of this assembly. */
  totalQty: number;
  pos?: string | undefined;
  replaces?: string | undefined;
  /** Explosion: the row of the line. Where-used: the row of the assembly. */
  data: T | undefined;
  /** Where-used: number of lines in the same assembly (the quantity is already added up). Explosion: 1. */
  places: number;
  /** This list has rows directly below this one. */
  hasChildren: boolean;
  /** There are contents (or, for where-used, uses) that this list leaves out: the number of levels was limited, stopAt closed it, or they were not loaded. */
  hasMore: boolean;
  /** The structure loops here, so it stopped. */
  loop: boolean;
};
/** A list of rows. */
export type BomListing<T> = {
  rows: BomRow<T>[];
  /** It stopped at the limit on rows or levels. There is more, so do not add up or compare the quantities of this list. */
  truncated: boolean;
  /** Number of rows where a loop stopped it. */
  loops: number;
};

/** One row in the fixed form, for lists prepared on a server. It is `BomRow` without what can be calculated; a `BomRow` can be passed as it is. */
export type BomRowInput<T> = {
  /** Level. The top item is 0. Children come right after their parent. */
  level: number;
  code: string;
  /** Part number of the row directly above. Null at the top. It is used to check the order of the rows. */
  parent: string | null;
  /** Quantity per parent. */
  qty: number;
  /** Total quantity. If given, it is checked against the calculated value. */
  totalQty?: number | undefined;
  pos?: string | null | undefined;
  replaces?: string | null | undefined;
  hasMore?: boolean | undefined;
  /** Your own fields, such as the name or supplier. They are kept as they are. */
  data?: T | undefined;
};