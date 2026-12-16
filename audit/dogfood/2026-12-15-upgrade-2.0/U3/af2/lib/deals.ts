// Deal data and an in-browser fake server (latency + random failures).

export type Deal = {
  id: string;
  deal: string;
  company: string;
  owner: string;
  stage: string;
  amount: number | null;
  closeDate: string | null; // 'YYYY-MM-DD'
  probability: number;
  region: string;
  notes: string;
};

export const OWNERS = ['Aiko Tanaka', 'Ben Carter', '佐藤 花子', 'Daniel Kim', 'Emma Wilson', '鈴木 一郎', 'Grace Lee', 'Hiro Watanabe'];
export const STAGES = ['Prospecting', 'Qualification', 'Proposal', 'Negotiation', 'Closed won', 'Closed lost'];
export const REGIONS = ['Japan', 'APAC', 'EMEA', 'North America', 'LATAM'];
const COMPANIES = [
  '株式会社山田製作所', 'Acme Corp', 'Northwind Traders', '東京ロジスティクス', 'Contoso Ltd', 'さくら精機',
  'Globex', 'Initech', '大和食品株式会社', 'Umbrella Inc', 'みなと銀行', 'Stark Industries', 'Wayne Enterprises',
  '北海道エネルギー', 'Tyrell Corp', '関西メディカル',
];
const PRODUCTS = ['CRM rollout', 'Annual renewal', 'Data platform', 'Support plan', 'Pilot', 'Expansion', 'Security audit', 'PoC 大阪拠点', '基幹システム刷新'];
const NOTES = ['Waiting on legal', 'Budget approved', '要フォロー', '競合あり', 'Champion left the company', 'Needs a demo', '見積もり再提出', 'Procurement review', 'Q4 budget'];
const PROB_BY_STAGE: Record<string, number> = {
  Prospecting: 10, Qualification: 25, Proposal: 50, Negotiation: 75, 'Closed won': 100, 'Closed lost': 0,
};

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

export function generateDeals(count = 8000): Deal[] {
  const rand = mulberry32(20261214);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)] as T;
  const start = Date.UTC(2026, 0, 1);
  const rows: Deal[] = [];
  for (let i = 0; i < count; i++) {
    const stage = pick(STAGES);
    const base = PROB_BY_STAGE[stage] ?? 0;
    const jitter = stage.startsWith('Closed') ? 0 : Math.round((rand() - 0.5) * 20);
    const amountBlank = rand() < 0.03;
    const dateBlank = rand() < 0.02;
    const day = Math.floor(rand() * 546);
    const d = new Date(start + day * 86400000);
    rows.push({
      id: `D-${String(i + 1).padStart(5, '0')}`,
      deal: `${pick(PRODUCTS)} ${2026 + Math.floor(rand() * 2)}`,
      company: pick(COMPANIES),
      owner: pick(OWNERS),
      stage,
      amount: amountBlank ? null : Math.round(rand() * 500) * 1000 + 1000,
      closeDate: dateBlank ? null : d.toISOString().slice(0, 10),
      probability: Math.max(0, Math.min(100, base + jitter)),
      region: pick(REGIONS),
      notes: rand() < 0.4 ? '' : pick(NOTES),
    });
  }
  return rows;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let serverRows: Deal[] | null = null;
const noRandomFail = () => Boolean((globalThis as { __af2NoRandomFail?: boolean }).__af2NoRandomFail);
let failNext = false;

/** Test hook: make the next request fail. */
export function failNextRequest() {
  failNext = true;
}

export async function fetchDeals(count = 8000): Promise<Deal[]> {
  await wait(300 + Math.random() * 300);
  if (failNext) {
    failNext = false;
    throw new Error('Network error (fake)');
  }
  if (!noRandomFail() && Math.random() < 0.05) throw new Error('503 Service Unavailable (fake)');
  if (!serverRows || serverRows.length !== count) serverRows = generateDeals(count);
  return serverRows.map((row) => ({ ...row }));
}

export async function saveDeal(row: Deal): Promise<Deal> {
  await wait(200 + Math.random() * 300);
  if (failNext) {
    failNext = false;
    throw new Error('Save failed (fake)');
  }
  if (!noRandomFail() && Math.random() < 0.08) throw new Error('Save failed (fake)');
  if (serverRows) {
    const index = serverRows.findIndex((r) => r.id === row.id);
    if (index >= 0) serverRows[index] = { ...row };
  }
  return { ...row };
}
