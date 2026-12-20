// ことばで絞り込み(GridAskBar)を本物の Claude で確かめる表。サイトのデモ(website/components/demo/ai-filter-demo-data.ts)の
//   7 列に、ひとつの値を選ぶ列(select)・日付を文字で書いた列(date)・条件の無い列・AI に見せない列(原価)を足した在庫表。
//   入荷日は開いた日から数えて作る(「先月」「今月」「ここ 1 か月」の確かめが、いつ開いても意味を持つように)。
import { numberFormatter, type GridColumn } from '@ishibashi0112/spreadsheet-grid';

export type Item = {
  code: string;
  name: string;
  category: string;
  warehouse: string;
  stock: number | null;
  price: number;
  arrived: string;
  status: string;
  made: string;
  memo: string;
  cost: number;
};

const option = (value: string) => ({ value, label: value });

export const CATEGORIES = ['文具', '家具', '家電', '消耗品'];
export const WAREHOUSES = ['東京', '大阪', '福岡'];
export const STATUSES = ['販売中', '取り寄せ', '終売'];

export const COLUMNS: GridColumn<Item>[] = [
  { key: 'code', title: '品番', width: 80, filterType: 'text' },
  { key: 'name', title: '品名', width: 150, filterType: 'textSet' },
  { key: 'category', title: '分類', width: 70, filterType: 'set', filterOptions: CATEGORIES.map(option) },
  { key: 'warehouse', title: '倉庫', width: 60, filterType: 'set', filterOptions: WAREHOUSES.map(option) },
  { key: 'stock', title: '在庫数', width: 70, align: 'right', filterType: 'numberSet', editor: { type: 'number' } },
  {
    key: 'price',
    title: '単価',
    width: 80,
    align: 'right',
    filterType: 'number',
    editor: { type: 'number' },
    valueFormatter: numberFormatter(),
  },
  { key: 'arrived', title: '入荷日', width: 100, filterType: 'dateSet', editor: { type: 'date' } },
  {
    key: 'status',
    title: '販売状況',
    width: 80,
    filterType: 'select',
    editor: { type: 'select', options: STATUSES.map(option) },
  },
  { key: 'made', title: '製造月', width: 80, filterType: 'date' },
  { key: 'memo', title: '備考', width: 130 },
  { key: 'cost', title: '原価', width: 80, align: 'right', filterType: 'number', editor: { type: 'number' } },
];

/** バーに渡す列の補足。原価は AI に見せない(false)。 */
export const COLUMN_HINTS = { stock: '個', price: '円・税抜', made: '「2026/09」の形の文字', cost: false } as const;

// ── 日付(開いた日の手元の日付から作る) ──

const pad = (value: number) => String(value).padStart(2, '0');
export const dateKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const today = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};
const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

// d10 = 10 日前 / pm1・pm15・pmEnd = 先月の 1 日・15 日・末日 / pmBefore = 先月の 1 日の前の日。
type ArrivedSpec = `d${number}` | 'pm1' | 'pm15' | 'pmEnd' | 'pmBefore';
const resolveArrived = (spec: ArrivedSpec, base: Date): string => {
  const prevMonthStart = new Date(base.getFullYear(), base.getMonth() - 1, 1);
  switch (spec) {
    case 'pm1':
      return dateKey(prevMonthStart);
    case 'pm15':
      return dateKey(new Date(base.getFullYear(), base.getMonth() - 1, 15));
    case 'pmEnd':
      return dateKey(new Date(base.getFullYear(), base.getMonth(), 0));
    case 'pmBefore':
      return dateKey(addDays(prevMonthStart, -1));
    default:
      return dateKey(addDays(base, -Number(spec.slice(1))));
  }
};

// [品番, 品名, 分類, 倉庫, 在庫数, 単価, 入荷日, 販売状況, 製造月, 備考, 原価]
const SOURCE: [string, string, string, string, number | null, number, ArrivedSpec, string, string, string, number][] = [
  ['S-001', 'ボールペン 黒 0.5', '文具', '東京', 10, 120, 'd10', '販売中', '2026/10', '', 60],
  ['S-002', 'ボールペン 赤 0.5', '文具', '大阪', 25, 120, 'd40', '販売中', '2026/09', '', 60],
  ['S-003', '多色ボールペン', '文具', '東京', 11, 980, 'pm15', '販売中', '2026/10', '', 500],
  ['S-004', '蛍光ペン 赤', '文具', '福岡', 0, 150, 'd60', '終売', '2025/10', '', 70],
  ['S-005', 'ノート A5', '文具', '東京', 3, 200, 'd1', '販売中', '2026/11', '', 90],
  ['S-006', '付箋 75mm', '文具', '大阪', 0, 350, 'pm1', '取り寄せ', '2026/10', '至急補充', 150],
  ['S-007', '万年筆', '文具', '東京', 2, 1000, 'd120', '販売中', '2026/08', '', 400],
  ['S-008', '消しゴム', '文具', '福岡', 40, 499, 'pmEnd', '販売中', '2026/11', '', 200],
  ['S-009', '定規 30cm', '文具', '大阪', null, 500, 'd20', '販売中', '2026/10', '', 210],
  ['S-010', '製図用ペン', '文具', '東京', 1, 999, 'pmBefore', '取り寄せ', '2026/09', '', 450],
  ['F-001', 'オフィスチェア', '家具', '東京', 4, 19800, 'd20', '販売中', '2026/10', '', 9000],
  ['F-002', '事務机 120cm', '家具', '大阪', 0, 32000, 'd60', '終売', '2025/12', '', 15000],
  ['F-003', '書類棚', '家具', '福岡', 6, 20000, 'pm15', '販売中', '2026/07', '', 9800],
  ['F-004', '赤いスツール', '家具', '東京', 12, 4999, 'd10', '販売中', '2026/10', '', 2100],
  ['F-005', 'ロッカー', '家具', '大阪', 2, 20001, 'd120', '取り寄せ', '2026/06', '', 9900],
  ['F-006', '会議テーブル', '家具', '福岡', null, 45000, 'd1', '販売中', '2026/11', '仕入先: 山田商事', 21000],
  ['E-001', 'モニター 27型', '家電', '東京', 8, 32800, 'd10', '販売中', '2026/10', '', 18000],
  ['E-002', 'USB-C ハブ', '家電', '大阪', 0, 4800, 'd40', '販売中', '2026/09', '', 2000],
  ['E-003', 'Web カメラ', '家電', '福岡', 15, 9999, 'pm1', '販売中', '2025/10', '', 4500],
  ['E-004', '電気ケトル', '家電', '東京', 0, 10000, 'd20', '終売', '2026/05', '', 5200],
  ['E-005', '卓上ライト', '家電', '大阪', 9, 5000, 'pmEnd', '取り寄せ', '2026/10', '', 2300],
  ['E-006', 'USB メモリ 32GB', '家電', '福岡', 30, 1980, 'd60', '販売中', '2026/08', '', 800],
  ['E-007', 'プロジェクター', '家電', '東京', 1, 89000, 'd120', '販売中', '2026/10', '至急確認', 52000],
  ['C-001', 'コピー用紙 A4', '消耗品', '東京', 120, 450, 'd1', '販売中', '2026/11', '', 300],
  ['C-002', 'トナー 黒', '消耗品', '大阪', 7, 8500, 'd20', '販売中', '2026/10', '', 4100],
  ['C-003', '電池 単3', '消耗品', '福岡', 0, 300, 'pm15', '取り寄せ', '2026/09', '', 120],
  ['C-004', 'ゴミ袋 45L', '消耗品', '東京', 50, 600, 'd40', '販売中', '2025/10', '', 250],
  ['C-005', 'ガムテープ', '消耗品', '大阪', 18, 250, 'pmBefore', '販売中', '2026/10', '', 100],
  ['C-006', 'ハンドソープ', '消耗品', '福岡', null, 700, 'd10', '終売', '2026/04', '', 310],
  ['C-007', 'マスク 50 枚', '消耗品', '東京', 9, 980, 'pm1', '販売中', '2026/10', '', 420],
];

export const createItems = (base: Date = today()): Item[] =>
  SOURCE.map(([code, name, category, warehouse, stock, price, arrived, status, made, memo, cost]) => ({
    code,
    name,
    category,
    warehouse,
    stock,
    price,
    arrived: resolveArrived(arrived, base),
    status,
    made,
    memo,
    cost,
  }));