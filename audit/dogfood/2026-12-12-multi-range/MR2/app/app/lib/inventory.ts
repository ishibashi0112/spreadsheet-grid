// 在庫の型とデータの生成(サーバーとクライアントのどちらからも使う。関数を含まない値だけ)
export type StockStatus = 'in_stock' | 'low' | 'backorder' | 'discontinued';

export interface StockItem {
  id: number;
  sku: string;
  product: string;
  warehouse: string;
  onHand: number | null;
  reserved: number | null;
  updatedAt: string | null; // 'YYYY-MM-DD'
  status: StockStatus;
}

export const WAREHOUSES = [
  { value: 'TYO', label: 'Tokyo (東京第一)' },
  { value: 'OSA', label: 'Osaka (大阪南港)' },
  { value: 'NGO', label: 'Nagoya' },
  { value: 'FUK', label: 'Fukuoka' },
  { value: 'SPK', label: 'Sapporo (札幌)' },
] as const;

export const STATUSES = [
  { value: 'in_stock', label: 'In stock' },
  { value: 'low', label: 'Low' },
  { value: 'backorder', label: 'Backorder' },
  { value: 'discontinued', label: 'Discontinued' },
] as const;

const PRODUCTS = [
  '抹茶ラテ 200g',
  'Green tea bags 50p',
  'ほうじ茶 100g',
  'Ceramic mug (白)',
  'Rice cracker 煎餅 12p',
  'Soy sauce 濃口 1L',
  'Miso paste 750g',
  'Bamboo chopsticks 10 pairs',
  'Udon noodles うどん 3食',
  'Yuzu ponzu 360ml',
  'Furikake ふりかけ',
  'Notebook A5 方眼',
  'Gel pen 0.5mm black',
  'Bento box 弁当箱',
  'Tenugui towel 手ぬぐい',
];

// 決まった種から作る(サーバーの描画とクライアントで同じ値)
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateInventory(count: number): StockItem[] {
  const rand = mulberry32(42);
  const rows: StockItem[] = [];
  for (let i = 0; i < count; i++) {
    const onHand = Math.floor(rand() * 500);
    const reserved = Math.min(onHand, Math.floor(rand() * 80));
    const day = 1 + Math.floor(rand() * 28);
    const month = 1 + Math.floor(rand() * 12);
    const statusRoll = rand();
    const status: StockStatus =
      statusRoll < 0.65 ? 'in_stock' : statusRoll < 0.82 ? 'low' : statusRoll < 0.95 ? 'backorder' : 'discontinued';
    rows.push({
      id: i + 1,
      sku: `SKU-${String(i + 1).padStart(5, '0')}`,
      product: PRODUCTS[Math.floor(rand() * PRODUCTS.length)]!,
      warehouse: WAREHOUSES[Math.floor(rand() * WAREHOUSES.length)]!.value,
      onHand,
      reserved,
      updatedAt: `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      status,
    });
  }
  return rows;
}
