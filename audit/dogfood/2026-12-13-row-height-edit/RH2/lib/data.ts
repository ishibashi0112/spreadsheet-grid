// Shared between the server page (initial data) and client components. No functions cross the boundary.
export type ReportStatus = 'Draft' | 'Submitted' | 'Approved';

export type Report = {
  id: number;
  date: string; // YYYY-MM-DD
  member: string;
  project: string;
  hours: number | null;
  summary: string;
  status: ReportStatus;
};

export const MEMBERS = [
  'Emily Carter',
  'Sato Yuki (佐藤 由紀)',
  'Tanaka Taro (田中 太郎)',
  'Liam Nguyen',
  'Suzuki Hana (鈴木 花)',
  'Olivia Brown',
  'Kobayashi Ren (小林 蓮)',
  'Noah Wilson',
];

export const PROJECTS = ['Website redesign', 'Mobile app', 'Data warehouse', 'Customer support', 'Internal tools', 'Vacation'];

export const STATUSES: ReportStatus[] = ['Draft', 'Submitted', 'Approved'];

const SHORT = ['Standup and code review.', 'Fixed login bug.', 'Planning meeting.', 'Sick leave half day.', '有給休暇', 'Pairing with Hana.'];
const MEDIUM = [
  'Implemented the new checkout form validation and wrote unit tests for the edge cases reported by QA last week.',
  'Investigated slow dashboard queries; added two indexes and reduced the p95 latency from 2.1s to 640ms.',
  '顧客からの問い合わせ対応(12 件)。返品の手順をサポートのナレッジベースにまとめた。',
  'Reviewed pull requests for the mobile release and updated the onboarding screens copy.',
];
const LONG = [
  'Migrated the nightly ETL jobs from the legacy cron server to the new workflow scheduler. Verified row counts for the sales, inventory and returns tables, documented the rollback steps, and paired with Liam to set up alerting for failed runs. Remaining: backfill for March.',
  'Customer workshop in Osaka (大阪): walked through the new reporting screens, collected feedback on export formats (they need CSV with BOM for Excel), and agreed on a pilot schedule. Travel time included. Follow-up notes shared in the project channel.',
  'Refactored the permission checks in the admin console so that team leads can approve reports for their own team only. Added an audit log entry for every approval and rejection, and wrote integration tests covering the 14 role combinations listed in the spec.',
];

// Small deterministic PRNG so server and client agree.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateReports(count: number): Report[] {
  const rand = mulberry32(42);
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];
  const start = Date.UTC(2026, 8, 1);
  const rows: Report[] = [];
  for (let i = 0; i < count; i++) {
    const day = Math.floor(i / MEMBERS.length);
    const date = new Date(start + day * 86400000).toISOString().slice(0, 10);
    const r = rand();
    const summary = r < 0.55 ? pick(SHORT) : r < 0.85 ? pick(MEDIUM) : pick(LONG);
    const project = summary === '有給休暇' ? 'Vacation' : pick(PROJECTS.slice(0, 5));
    const status: ReportStatus = day < 90 ? 'Approved' : day < 110 ? pick(['Submitted', 'Approved'] as ReportStatus[]) : pick(STATUSES);
    rows.push({
      id: i + 1,
      date,
      member: MEMBERS[i % MEMBERS.length],
      project,
      hours: project === 'Vacation' ? 8 : Math.round((2 + rand() * 7) * 4) / 4,
      summary,
      status,
    });
  }
  return rows;
}
