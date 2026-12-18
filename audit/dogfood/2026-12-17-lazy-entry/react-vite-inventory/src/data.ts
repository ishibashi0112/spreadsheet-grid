export type Item = {
  id: string;
  parentId: string | null;
  name: string;
  category: string;
  warehouse: string;
  qty: number;
  unitPrice: number;
  reorderPoint: number;
  status: string;
  updatedAt: string;
  supplier: string;
  memo: string;
};

export const CATEGORIES = ['文具', '家電', '食品', '日用品', '工具', '衣料'] as const;
export const WAREHOUSES = ['東京', '大阪', '名古屋', '福岡', '札幌'] as const;
export const STATUSES = ['在庫あり', '残りわずか', '欠品', '発注済み'] as const;
const SUPPLIERS = ['山田商事', '佐藤物産', '鈴木産業', '高橋商会', '田中工業'];

// 決まった値を返す小さな乱数(描くたびに同じ表にする)
function rand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

export function makeRows(count: number): Item[] {
  const r = rand(42);
  const rows: Item[] = [];
  for (let i = 0; i < count; i++) {
    const qty = Math.floor(r() * 500);
    const base = i - (i % 10);
    // 10 行ごとに 1 つのセット品(親)と、その次の 3 行が部品(子)
    const parentId = i % 10 >= 1 && i % 10 <= 3 ? `SKU-${String(base + 1).padStart(5, '0')}` : null;
    const day = 1 + Math.floor(r() * 28);
    rows.push({
      id: `SKU-${String(i + 1).padStart(5, '0')}`,
      parentId,
      name: `${CATEGORIES[i % CATEGORIES.length]}の品 ${i + 1}`,
      category: CATEGORIES[i % CATEGORIES.length],
      warehouse: WAREHOUSES[Math.floor(r() * WAREHOUSES.length)],
      qty,
      unitPrice: 100 + Math.floor(r() * 9900),
      reorderPoint: 50,
      status: qty === 0 ? '欠品' : qty < 50 ? '残りわずか' : STATUSES[Math.floor(r() * 2) * 3],
      updatedAt: `2026-${String(1 + Math.floor(r() * 12)).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      supplier: SUPPLIERS[Math.floor(r() * SUPPLIERS.length)],
      memo: '',
    });
  }
  return rows;
}
