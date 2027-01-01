// 卓上ファンと部品を分け合う、ほかの 3 製品も入れた構成マスタの見本です(架空)。
import { AFTER, BEFORE, NAMES, toMaster, type Line } from './fan';

const line = (parent: string, code: string, qty: number, extra: Partial<Line> = {}): Line => ({ parent, code, qty, ...extra });

const PRODUCTS: Record<string, { name: string; soldAt: string }> = {
  'TF-100': { name: NAMES['TF-100']!, soldAt: '量販店' },
  'WF-200': { name: '壁掛けファン', soldAt: '量販店、施設' },
  'CF-300': { name: 'サーキュレーター', soldAt: '通販' },
  'RM-10': { name: 'リモコン', soldAt: '量販店、通販' },
};
const OTHERS: Line[] = [
  line('WF-200', 'A100', 1),
  line('WF-200', 'A210', 1),
  line('WF-200', 'A500', 1),
  line('WF-200', 'P600', 1, { supply: '支給' }),
  line('WF-200', 'RM-10', 1),
  line('WF-200', 'S900', 4),
  line('A210', 'P211', 1),
  line('A210', 'P212', 2),
  line('A210', 'S900', 6),
  line('CF-300', 'A110', 2),
  line('CF-300', 'A410', 1),
  line('CF-300', 'P600', 1, { supply: '支給' }),
  line('A110', 'P111', 1),
  line('A110', 'P120', 1),
  line('A110', 'P121', 1),
  line('A110', 'A300', 1),
  line('A110', 'A350', 2),
  line('A110', 'S900', 6),
  line('A410', 'P411', 1),
  line('A410', 'P420', 2),
  line('A410', 'P430', 4),
  line('A410', 'A500', 1),
  line('A410', 'A350', 1),
  line('A410', 'S900', 8),
  line('RM-10', 'P710', 1),
  line('RM-10', 'A510', 1),
  line('RM-10', 'P720', 2),
  line('RM-10', 'S900', 2),
  line('A510', 'P511', 1),
  line('A510', 'P530', 2, { pos: 'C1' }),
];

/** 製品の行(親が無い行)と、全部の製品の明細が入った 1 つの表。 */
export const toProductMaster = (fan: readonly Line[]) => [
  ...Object.entries(PRODUCTS).map(([code, { name, soldAt }]) => ({ parent: null, code, qty: 1, pos: '', supply: '', replaces: '', name, soldAt })),
  ...toMaster([...fan, ...OTHERS]).map((row) => ({ ...row, soldAt: '' })),
];
export type ProductRow = ReturnType<typeof toProductMaster>[number];
export const MASTER_BEFORE: ProductRow[] = toProductMaster(BEFORE);
export const MASTER_AFTER: ProductRow[] = toProductMaster(AFTER);