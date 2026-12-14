// 売上の明細(生成データ)と、ブラウザ内の擬似サーバー
export type Sale = {
  id: string; // 伝票番号
  date: string; // YYYY-MM-DD
  region: string;
  branch: string;
  rep: string;
  category: string;
  product: string;
  qty: number;
  amount: number;
  margin: number; // 粗利率(%)
  status: string;
  confirmed: boolean;
  note: string;
};

export const REGIONS = ['北海道', '東北', '関東', '中部', '近畿', '中国', '四国', '九州'] as const;
export const BRANCHES: Record<string, string[]> = {
  北海道: ['札幌支店', '旭川支店'],
  東北: ['仙台支店', '盛岡支店'],
  関東: ['東京本店', '横浜支店', 'さいたま支店'],
  中部: ['名古屋支店', '静岡支店'],
  近畿: ['大阪支店', '京都支店', '神戸支店'],
  中国: ['広島支店', '岡山支店'],
  四国: ['高松支店', '松山支店'],
  九州: ['福岡支店', '熊本支店'],
};
export const REPS = [
  '佐藤 一郎', '鈴木 花子', '高橋 健', '田中 美咲', '伊藤 翔', '渡辺 由美', '山本 大輔', '中村 さくら',
  '小林 拓也', '加藤 恵', '吉田 直樹', '山田 優子', '佐々木 誠', '山口 彩', '松本 亮', '井上 舞',
];
export const CATEGORIES = ['ノートPC', 'デスクトップ', 'モニター', '周辺機器', 'ソフトウェア', '保守サービス'] as const;
const PRODUCTS: Record<string, string[]> = {
  ノートPC: ['ThinkBook 14', 'Let\'s note SV', 'MacBook Air 13', 'dynabook G83'],
  デスクトップ: ['OptiPlex 7010', 'ESPRIMO D7012', 'Mac mini'],
  モニター: ['24型 フルHD', '27型 4K', '34型 ウルトラワイド'],
  周辺機器: ['無線マウス', 'キーボード(日本語)', 'USB-C ドック', 'Web カメラ'],
  ソフトウェア: ['Office 2024', 'ウイルス対策 1年', '会計ソフト'],
  保守サービス: ['延長保守 3年', 'オンサイト保守', 'データ移行作業'],
};
export const STATUSES = ['未確定', '確定', '出荷済', '取消'] as const;
const NOTES = [
  '', '', '', '', '', '', '', '',
  '急ぎ', '分納の相談あり。残りは来月の第 2 週に納品予定です。',
  '請求書は本社の経理部宛てに送付すること',
  '見積の有効期限が切れているので再見積が必要',
  '値引きの承認待ち(部長決裁)',
];

// 決まった乱数(毎回同じデータ)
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

export function generateSales(count: number, seed = 20261214): Sale[] {
  const rand = mulberry32(seed);
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)]!;
  const start = Date.UTC(2026, 0, 1);
  const rows: Sale[] = [];
  for (let i = 0; i < count; i++) {
    const region = pick(REGIONS);
    const category = pick(CATEGORIES);
    const qty = 1 + Math.floor(rand() * 40);
    const unit = category === '周辺機器' ? 3000 + Math.floor(rand() * 20000) : 20000 + Math.floor(rand() * 180000);
    const status = pick(STATUSES);
    const d = new Date(start + Math.floor(rand() * 348) * 86400000);
    rows.push({
      id: `S-${String(i + 1).padStart(6, '0')}`,
      date: d.toISOString().slice(0, 10),
      region,
      branch: pick(BRANCHES[region]!),
      rep: pick(REPS),
      category,
      product: pick(PRODUCTS[category]!),
      qty,
      amount: Math.round((qty * unit) / 100) * 100,
      margin: Math.round((5 + rand() * 40) * 10) / 10,
      status,
      confirmed: status === '確定' || status === '出荷済',
      note: pick(NOTES),
    });
  }
  return rows;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// 擬似サーバー: 取得は 300〜700ms、保存は 10 回に 1 回失敗
export const fakeServer = {
  failRate: 0.1,
  async fetchSales(): Promise<Sale[]> {
    await sleep(300 + Math.random() * 400);
    return generateSales(20000);
  },
  async saveSales(rows: Sale[]): Promise<{ saved: number }> {
    await sleep(300 + Math.random() * 500);
    if (Math.random() < this.failRate) throw new Error('サーバーで保存に失敗しました(503)');
    return { saved: rows.length };
  },
};
