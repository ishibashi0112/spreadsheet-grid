import type { GridSelectEditorOption } from '@ishibashi0112/spreadsheet-grid';

export type Person = { id: string; name: string; team: string; color: string };
export type Customer = { id: string; name: string; rank: 'A' | 'B' | 'C' };
export type Partner = { id: string; name: string };
export type Status = 'lead' | 'quote' | 'won' | 'lost';
export type Deal = {
  id: string;
  title: string;
  status: Status;
  owner: Person | null;
  customer: Customer | null;
  partner: Partner | null;
  tags: string[];
  qty: number | null;
  price: number | null;
  score: number;
  due: string | null;
  visitAt: string | null;
  done: boolean;
  approved: boolean;
};

export const PEOPLE: Person[] = [
  { id: 'p1', name: '田中', team: '東日本', color: '#0ea5e9' },
  { id: 'p2', name: '佐藤', team: '東日本', color: '#f97316' },
  { id: 'p3', name: '青木', team: '西日本', color: '#22c55e' },
  { id: 'p4', name: '伊藤', team: '西日本', color: '#a855f7' },
  { id: 'p5', name: '渡辺', team: '海外', color: '#ef4444' },
];
export const CUSTOMERS: Customer[] = [
  { id: 'c1', name: '北海商事', rank: 'A' },
  { id: 'c2', name: '青葉工業', rank: 'B' },
  { id: 'c3', name: '山手電機', rank: 'A' },
  { id: 'c4', name: '湾岸物流', rank: 'C' },
  { id: 'c5', name: '高原食品', rank: 'B' },
  { id: 'c6', name: '西国運輸', rank: 'C' },
];
export const PARTNERS: Partner[] = [
  { id: 'x1', name: '第一代理店' },
  { id: 'x2', name: '第二代理店' },
  { id: 'x3', name: '直販' },
];
export const STATUS_LABELS: Record<Status, string> = { lead: '引合', quote: '見積', won: '受注', lost: '失注' };
export const STATUS_OPTIONS: GridSelectEditorOption[] = (Object.keys(STATUS_LABELS) as Status[]).map((value) => ({ value, label: STATUS_LABELS[value] }));
export const OWNER_OPTIONS: GridSelectEditorOption[] = PEOPLE.map((p) => ({ value: p.id, label: p.name, data: p }));
export const TAG_OPTIONS: GridSelectEditorOption[] = [
  { value: 'urgent', label: '急ぎ' },
  { value: 'new', label: '新規' },
  { value: 'repeat', label: 'リピート' },
  { value: 'export', label: '輸出' },
];

const WORDS = ['在庫管理の刷新', '倉庫の自動化', '受発注の電子化', '予備部品の供給', '年間保守', '端末の入れ替え', '帳票の移行', '検品ライン'];
const pad = (n: number) => String(n).padStart(2, '0');
const at = <T,>(list: readonly T[], i: number): T => list[i % list.length]!;

export function createDeals(count: number): Deal[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `D-${String(i + 1).padStart(4, '0')}`,
    title: `${at(WORDS, i * 3)} ${i + 1}`,
    status: at(['lead', 'quote', 'won', 'lost'] as const, i * 7 + (i >> 2)),
    owner: i % 11 === 10 ? null : at(PEOPLE, i * 2),
    customer: i % 13 === 12 ? null : at(CUSTOMERS, i * 5 + (i >> 3)),
    partner: i % 4 === 3 ? null : at(PARTNERS, i),
    tags: TAG_OPTIONS.filter((_, k) => ((i * 5) >> k) % 2 === 1).map((o) => o.value),
    qty: i % 17 === 16 ? null : ((i * 37) % 90) + 1,
    price: ((i * 53) % 40) * 500 + 1000,
    score: (i * 29) % 101,
    due: i % 9 === 8 ? null : `2026-${pad((i % 12) + 1)}-${pad(((i * 7) % 28) + 1)}`,
    visitAt: i % 5 === 4 ? null : `2027-01-${pad((i % 28) + 1)}T${pad(9 + (i % 9))}:30`,
    done: i % 6 === 0,
    approved: false,
  }));
}

let serial = 0;
export const createDeal = (): Deal => ({
  id: `N-${++serial}`,
  title: '',
  status: 'lead',
  owner: null,
  customer: null,
  partner: null,
  tags: [],
  qty: null,
  price: null,
  score: 0,
  due: null,
  visitAt: null,
  done: false,
  approved: false,
});
