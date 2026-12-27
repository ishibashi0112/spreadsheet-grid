// データの読み込みの入口です。どの持ち方から読んでも、同じ形(Bom)になります。
import type { Bom, BomReadyShape, BomRowInput, ReadBomOptions } from '../types';
import { assertRows } from './fields';
import { readParent } from './readParent';
import { readReady } from './readReady';
import { readTree } from './readTree';

/**
 * データを読み込みます。`shape` でデータの持ち方を、`code`・`qty` などで読む列(列の名前か、行から値を返す関数)を渡します。
 * 読めないデータは `BomReadError` を投げ、直しながら読んだ所は `notices` に入れます。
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