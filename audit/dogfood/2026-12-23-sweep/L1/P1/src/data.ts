// 受注明細のデータ(生成)
export type Status = 'draft' | 'pending' | 'approved' | 'rejected';
export type TermKind = 'discount' | 'payment' | 'note';

export type OrderLine = {
  id: string;
  orderNo: string;
  customer: string;
  orderDate: string | null; // YYYY-MM-DD
  product: string | null; // 品番
  productName: string;
  tags: string[];
  qty: number | null;
  unitPrice: number | null;
  deliveryAt: string | null; // YYYY-MM-DDTHH:mm
  cutoff: string | null; // HH:mm
  status: Status;
  approver: string;
  termKind: TermKind;
  termValue: unknown;
  note: string;
};

export const CUSTOMERS = [
  '東京商事', '大阪物産', '名古屋工業', '福岡食品', '札幌電機', '仙台建材', '横浜化学', '神戸海運',
  '京都織物', '広島精機', '静岡茶業', '金沢漆器', '岡山繊維', '熊本農産', '那覇観光',
];

export type Product = { code: string; name: string; price: number };
export const PRODUCTS: Product[] = Array.from({ length: 400 }, (_, i) => {
  const kinds = ['六角ボルト', 'ナット', 'ワッシャー', 'ベアリング', 'ギア', 'シャフト', 'バネ', 'パッキン', 'ノートPC', 'モニター'];
  const kind = kinds[i % kinds.length];
  const size = ['M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12', 'L', 'XL', 'S'][Math.floor(i / kinds.length) % 10];
  return {
    code: `P-${String(1000 + i)}`,
    name: `${kind} ${size}-${Math.floor(i / 100) + 1}`,
    price: Math.round(((i * 7919) % 9000) + 50),
  };
});

export const TAGS = [
  { value: 'urgent', label: '至急' },
  { value: 'gift', label: '贈答' },
  { value: 'repeat', label: 'リピート' },
  { value: 'campaign', label: 'キャンペーン' },
  { value: 'export', label: '輸出' },
  { value: 'sample', label: 'サンプル' },
  { value: 'bulk', label: '大口' },
  { value: 'fragile', label: '割れ物' },
];

export const STATUSES: { value: Status; label: string }[] = [
  { value: 'draft', label: '下書き' },
  { value: 'pending', label: '申請中' },
  { value: 'approved', label: '承認済' },
  { value: 'rejected', label: '差戻し' },
];

export const PAYMENT_TERMS = [
  { value: 'eom', label: '月末締め翌月末払い' },
  { value: 'net30', label: '30日後払い' },
  { value: 'cash', label: '現金' },
];

export const APPROVERS = ['佐藤', '鈴木', '高橋', '田中', '伊藤', ''];

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

export function generateLines(count = 3000): OrderLine[] {
  const rand = mulberry32(42);
  const pick = <V,>(arr: readonly V[]) => arr[Math.floor(rand() * arr.length)];
  const lines: OrderLine[] = [];
  let orderSeq = 1;
  let lineInOrder = 0;
  let linesThisOrder = 1 + Math.floor(rand() * 5);
  let customer = pick(CUSTOMERS);
  let orderDate = `2026-${pad(1 + Math.floor(rand() * 12))}-${pad(1 + Math.floor(rand() * 28))}`;
  for (let i = 0; i < count; i++) {
    if (lineInOrder >= linesThisOrder) {
      orderSeq++;
      lineInOrder = 0;
      linesThisOrder = 1 + Math.floor(rand() * 5);
      customer = pick(CUSTOMERS);
      orderDate = `2026-${pad(1 + Math.floor(rand() * 12))}-${pad(1 + Math.floor(rand() * 28))}`;
    }
    lineInOrder++;
    const product = pick(PRODUCTS);
    const termKind = pick(['discount', 'payment', 'note'] as const);
    const tagCount = Math.floor(rand() * 3);
    const tags = Array.from(new Set(Array.from({ length: tagCount }, () => pick(TAGS).value)));
    const [y, m, d] = orderDate.split('-').map(Number);
    const dd = new Date(y, m - 1, d + 3 + Math.floor(rand() * 10));
    lines.push({
      id: `L${String(i + 1).padStart(6, '0')}`,
      orderNo: `SO-${String(orderSeq).padStart(5, '0')}`,
      customer,
      orderDate,
      product: product.code,
      productName: product.name,
      tags,
      qty: 1 + Math.floor(rand() * 200),
      unitPrice: product.price,
      deliveryAt: `${dd.getFullYear()}-${pad(dd.getMonth() + 1)}-${pad(dd.getDate())}T${pad(9 + Math.floor(rand() * 8))}:${rand() < 0.5 ? '00' : '30'}`,
      cutoff: `${pad(12 + Math.floor(rand() * 6))}:${rand() < 0.5 ? '00' : '30'}`,
      status: pick(['draft', 'pending', 'approved', 'rejected'] as const),
      approver: pick(APPROVERS),
      termKind,
      termValue: termKind === 'discount' ? Math.floor(rand() * 20) : termKind === 'payment' ? pick(PAYMENT_TERMS).value : '',
      note: rand() < 0.2 ? pick(['午前着希望', '検品あり', '再見積もり', '分納可', '代引き']) : '',
    });
  }
  return lines;
}
