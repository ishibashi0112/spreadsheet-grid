// The entry point for reading data. Every shape is turned into the same form (Bom).
import type { Bom, BomReadyShape, BomRowInput, ReadBomOptions } from '../types';
import { assertRows } from './fields';
import { readParent } from './readParent';
import { readReady } from './readReady';
import { readTree } from './readTree';

/**
 * Reads your data. `shape` says how the data is laid out; `code`, `qty` and so on say where to read (a column name, or a function that receives the row).
 * Data that cannot be read throws a `BomReadError`; anything that was filled in is listed in `notices`.
 */
export function readBom<T>(rows: readonly BomRowInput<T>[], options: BomReadyShape): Bom<T>;
export function readBom<T extends object>(rows: readonly T[], options: ReadBomOptions<T>): Bom<T>;
export function readBom<T extends object>(rows: readonly T[], options: ReadBomOptions<T> | BomReadyShape): Bom<unknown> {
  assertRows(rows);
  if (options.shape === 'ready') {
    return readReady(rows as unknown as readonly BomRowInput<unknown>[]);
  }
  return options.shape === 'parent' ? readParent(rows, options) : readTree(rows, options);
}