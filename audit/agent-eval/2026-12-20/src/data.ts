// 確かめに使う表のデータと列(受注・部品表・地域でまとめた受注の 3 つ)。毎回同じ値になるよう、乱数は種から作ります。
import { numberFormatter, type GridColumn, type GridColumnGroup } from '@ishibashi0112/spreadsheet-grid';

export type Order = {
  id: string;
  customer: string;
  region: string;
  status: string;
  amount: number;
  date: string;
  owner: string;
  cost: number;
};

export type Part = {
  key: string;
  parent: string | null;
  name: string;
  code: string;
  qty: number;
  price: number;
  supplier: string;
};

// 種から決まる乱数(mulberry32)。
const random = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const REGIONS = ['東京', '大阪', '名古屋', '福岡', '札幌'];
export const STATUSES = ['未出荷', '出荷済み', '保留'];
// 「東京精機」「大阪物流」は地域と同じ言葉を含む顧客(全体の検索では地域で絞れないことを確かめる)。
const CUSTOMERS = [
  '山田商事',
  '佐藤工業',
  '東京精機',
  '大阪物流',
  '北海水産',
  '中部電材',
  '九州食品',
  '青葉システム',
  'みなと商会',
  'さくら製作所',
];
const OWNERS = ['田中', '鈴木', '高橋', '伊藤', '渡辺'];

const pick = <V,>(next: () => number, list: readonly V[]): V => list[Math.floor(next() * list.length)] as V;

const pad = (n: number) => String(n).padStart(2, '0');

// 2026-10-01 から 2026-12-19 までの日付。
const dateFrom = (offset: number) => {
  const d = new Date(Date.UTC(2026, 9, 1 + offset));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

export const createOrders = (): Order[] => {
  const next = random(20261220);
  const used = new Set<number>();
  const rows: Order[] = [];
  for (let i = 0; i < 120; i += 1) {
    let amount = 0;
    do {
      amount = Math.round((8000 + next() * 472000) / 100) * 100;
    } while (used.has(amount));
    used.add(amount);
    const r = next();
    const status = r < 0.5 ? '未出荷' : r < 0.9 ? '出荷済み' : '保留';
    const w = next();
    const region = w < 0.3 ? '東京' : w < 0.52 ? '大阪' : w < 0.7 ? '名古屋' : w < 0.86 ? '福岡' : '札幌';
    rows.push({
      id: `A-${1001 + i}`,
      customer: pick(next, CUSTOMERS),
      region,
      status,
      amount,
      date: dateFrom(Math.floor(next() * 80)),
      owner: pick(next, OWNERS),
      cost: Math.round(20 + next() * 40),
    });
  }
  return rows;
};

const regionOptions = REGIONS.map((value) => ({ value, label: value }));
const statusOptions = STATUSES.map((value) => ({ value, label: value }));

export const orderColumns: GridColumn<Order>[] = [
  { key: 'id', title: '注文番号', width: 100, readOnly: true, filterType: 'text' },
  { key: 'customer', title: '顧客', width: 130, filterType: 'text' },
  {
    key: 'region',
    title: '地域',
    width: 90,
    editor: { type: 'select', options: regionOptions },
    filterType: 'set',
    filterOptions: regionOptions,
  },
  {
    key: 'status',
    title: '状態',
    width: 100,
    editor: { type: 'select', options: statusOptions },
    filterType: 'set',
    filterOptions: statusOptions,
  },
  {
    key: 'amount',
    title: '金額',
    width: 110,
    align: 'right',
    editor: { type: 'number', min: 0, integer: true },
    valueFormatter: numberFormatter(),
    filterType: 'number',
  },
  { key: 'date', title: '注文日', width: 110, editor: { type: 'date' }, filterType: 'dateSet' },
  { key: 'owner', title: '担当', width: 80, filterType: 'text' },
  // 原価率は AI に見せない列(columnHints で false)。
  { key: 'cost', title: '原価率(%)', width: 90, align: 'right', editor: { type: 'number' }, filterType: 'number' },
];

// 地域でまとめた表(行のグルーピングと開閉できる列のグループ)。
export const groupedColumns: GridColumn<Order>[] = orderColumns.map((column) =>
  column.key === 'region' ? { ...column, rowGroup: true } : column,
);

export const groupedColumnGroups: GridColumnGroup[] = [
  { key: 'basic', title: '基本', children: ['id', 'customer'] },
  { key: 'detail', title: '詳細', children: ['status', 'amount', 'date', 'owner'], collapsible: { keep: ['amount'] } },
];

export const createParts = (): Part[] => [
  { key: 'U1', parent: null, name: '本体ユニット', code: 'P-100', qty: 1, price: 0, supplier: '自社' },
  { key: 'U1-1', parent: 'U1', name: 'フレーム', code: 'P-110', qty: 1, price: 12000, supplier: '北斗物産' },
  { key: 'U1-2', parent: 'U1', name: '外装パネル', code: 'P-120', qty: 4, price: 3500, supplier: '南星工業' },
  { key: 'U1-3', parent: 'U1', name: '駆動部', code: 'P-130', qty: 1, price: 0, supplier: '自社' },
  { key: 'U1-3-1', parent: 'U1-3', name: 'モーター', code: 'P-131', qty: 2, price: 18000, supplier: '北斗物産' },
  { key: 'U1-3-2', parent: 'U1-3', name: '減速機', code: 'P-132', qty: 2, price: 9500, supplier: '東邦精機' },
  { key: 'U2', parent: null, name: '電源ユニット', code: 'P-200', qty: 1, price: 0, supplier: '自社' },
  { key: 'U2-1', parent: 'U2', name: '電源基板', code: 'P-210', qty: 1, price: 7800, supplier: '東邦精機' },
  { key: 'U2-2', parent: 'U2', name: 'ケーブル一式', code: 'P-220', qty: 1, price: 2400, supplier: '南星工業' },
  { key: 'U2-3', parent: 'U2', name: 'ファン', code: 'P-230', qty: 2, price: 1600, supplier: '北斗物産' },
  { key: 'U3', parent: null, name: '制御ユニット', code: 'P-300', qty: 1, price: 0, supplier: '自社' },
  { key: 'U3-1', parent: 'U3', name: '制御基板', code: 'P-310', qty: 1, price: 15000, supplier: '東邦精機' },
  { key: 'U3-2', parent: 'U3', name: 'センサー', code: 'P-320', qty: 3, price: 4200, supplier: '南星工業' },
  { key: 'U3-3', parent: 'U3', name: '表示パネル', code: 'P-330', qty: 1, price: 6800, supplier: '東邦精機' },
  { key: 'U4', parent: null, name: '付属品', code: 'P-400', qty: 1, price: 0, supplier: '自社' },
  { key: 'U4-1', parent: 'U4', name: '取扱説明書', code: 'P-410', qty: 1, price: 300, supplier: 'みらい印刷' },
  { key: 'U4-2', parent: 'U4', name: '梱包材', code: 'P-420', qty: 1, price: 900, supplier: '南星工業' },
];

const supplierOptions = ['自社', '北斗物産', '南星工業', '東邦精機', 'みらい印刷'].map((value) => ({ value, label: value }));

export const partColumns: GridColumn<Part>[] = [
  { key: 'name', title: '品目', width: 200, filterType: 'text' },
  { key: 'code', title: '品番', width: 90, filterType: 'text' },
  { key: 'qty', title: '数量', width: 70, align: 'right', editor: { type: 'number', integer: true }, filterType: 'number' },
  {
    key: 'price',
    title: '単価',
    width: 100,
    align: 'right',
    editor: { type: 'number' },
    valueFormatter: numberFormatter(),
    filterType: 'number',
  },
  {
    key: 'supplier',
    title: '仕入先',
    width: 110,
    editor: { type: 'select', options: supplierOptions },
    filterType: 'set',
    filterOptions: supplierOptions,
  },
];