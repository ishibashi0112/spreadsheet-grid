// テストで何度も使う、読み込みの短い書き方です。
import { readBom, type Bom, type BomRow } from '../../ja/calc';
import type { ProductRow } from './products';

export const readMaster = <T extends Pick<ProductRow, 'parent' | 'code' | 'qty' | 'pos' | 'replaces'>>(rows: readonly T[]): Bom<T> =>
  readBom(rows, { shape: 'parent', parent: 'parent', code: 'code', qty: 'qty', pos: 'pos', replaces: 'replaces' });

export type Edge = { parent: string | null; code: string; qty: number; pos?: string; replaces?: string; more?: boolean };
/** 'FAN > HEAD x2' と 'HEAD > SCREW x4 @左' のように書いた構成から読みます。@ は位置、^ は旧品番です。 */
export const bomOf = (...lines: string[]): Bom<Edge> =>
  readBom(
    lines.map((line): Edge => {
      const found = /^(?:(\S+) > )?(\S+?)(\+)?(?: x(\S+))?(?: @(\S+))?(?: \^(\S+))?$/.exec(line);
      if (!found) {
        throw new Error(`読めない書き方です: ${line}`);
      }
      const [, parent = null, code, more, qty = '1', pos, replaces] = found;
      return { parent, code: code!, qty: Number(qty), pos, replaces, more: more !== undefined };
    }),
    { shape: 'parent', parent: 'parent', code: 'code', qty: 'qty', pos: 'pos', replaces: 'replaces', hasMore: 'more' },
  );

/** 行を「品番 員数 累積数」の字下げした文字にします。 */
export const show = (rows: readonly BomRow<unknown>[]): string[] => rows.map(({ level, code, qty, totalQty }) => `${' '.repeat(level)}${code} ${qty} ${totalQty}`);

/** 種を決めた乱数(0 以上 1 未満)。何度回しても同じ並びになります。 */
export const createRandom = (seed: number) => {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
};