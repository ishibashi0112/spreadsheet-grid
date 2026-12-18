// サーバーでもクライアントでも使う行のデータ(関数を含まない値だけ)
export type Item = {
  id: string;
  parentId: string | null;
  name: string;
  category: string;
  qty: number;
  price: number;
  updated: string; // 'YYYY-MM-DD'
};

const CATEGORIES = ['文具', '家具', '電機', '食品'];

export function makeItems(count: number): Item[] {
  const rows: Item[] = [];
  for (let i = 0; i < count; i += 1) {
    const day = String((i % 28) + 1).padStart(2, '0');
    rows.push({
      id: `I${i + 1}`,
      parentId: null,
      name: `品目 ${i + 1}`,
      category: CATEGORIES[i % CATEGORIES.length]!,
      qty: (i * 7) % 50,
      price: 100 + ((i * 37) % 900),
      updated: `2026-11-${day}`,
    });
  }
  return rows;
}

// 親子のある行(フォルダ 6 個 × 子 8 個 × 孫 2 個)
export function makeTreeItems(): Item[] {
  const rows: Item[] = [];
  let n = 0;
  for (let f = 0; f < 6; f += 1) {
    const folderId = `F${f + 1}`;
    rows.push({ id: folderId, parentId: null, name: `部門 ${f + 1}`, category: CATEGORIES[f % 4]!, qty: 0, price: 0, updated: '2026-11-01' });
    for (let c = 0; c < 8; c += 1) {
      const childId = `${folderId}-${c + 1}`;
      n += 1;
      rows.push({ id: childId, parentId: folderId, name: `品目 ${n}`, category: CATEGORIES[(f + c) % 4]!, qty: (n * 3) % 20, price: 100 + n * 10, updated: '2026-11-02' });
      for (let g = 0; g < 2; g += 1) {
        n += 1;
        rows.push({ id: `${childId}-${g + 1}`, parentId: childId, name: `部品 ${n}`, category: CATEGORIES[(f + g) % 4]!, qty: (n * 5) % 30, price: 50 + n, updated: '2026-11-03' });
      }
    }
  }
  return rows;
}

// サーバーの「DB」(サーバーコンポーネントから呼ぶ)
export async function getItemsFromDb(): Promise<Item[]> {
  await new Promise((resolve) => setTimeout(resolve, 20));
  return makeItems(300);
}
