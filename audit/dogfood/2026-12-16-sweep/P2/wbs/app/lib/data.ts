import { PEOPLE, TEAMS } from './people';
import type { Task, TaskStatus } from './types';

// 決まった種で毎回同じデータ(サーバーとクライアントで食い違わないように)
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const VERBS = ['Design', 'Implement', 'Review', 'Test', 'Document', 'Refactor', 'Deploy', 'Measure'];
const NOUNS = ['login flow', 'billing API', 'search index', 'dashboard', 'export job', 'audit log', 'sync worker', 'settings page', 'cache layer', 'onboarding'];
const STATUSES: TaskStatus[] = ['todo', 'doing', 'review', 'done'];
const TAGS = ['frontend', 'backend', 'infra', 'ux', 'security', 'perf', 'docs', 'bug'];
const LEVEL_NAMES = ['Phase', 'Epic', 'Feature', 'Story', 'Task'];
const LONG = [
  'Coordinate with the design team and confirm the acceptance criteria before starting. Make sure the edge cases for empty states and errors are covered.',
  'Short note.',
  'Blocked until the upstream API is versioned. Track progress in the weekly sync and escalate if the dependency slips past the sprint boundary. Pair with QA on the regression plan and update the runbook once done.',
  '',
  'Needs a spike first.',
];

function pad(n: number) {
  return String(n).padStart(2, '0');
}

export function generateTasks(total = 2000): Task[] {
  const rand = mulberry32(42);
  const tasks: Task[] = [];
  // 深さ 5 の木: 4 phases > 5 epics > 5 features > 4 stories > tasks(残り)
  const fanout = [4, 5, 5, 4];
  const base = new Date(Date.UTC(2027, 0, 4));
  let counter = 0;

  const make = (parentId: string | null, wbs: string, level: number, team: string): Task => {
    counter += 1;
    const id = `T${String(counter).padStart(4, '0')}`;
    const person = PEOPLE[Math.floor(rand() * PEOPLE.length)];
    const startOffset = Math.floor(rand() * 120);
    const start = new Date(base.getTime() + startOffset * 86400000);
    const due = new Date(start.getTime() + (1 + Math.floor(rand() * 20)) * 86400000);
    const leaf = level === 4;
    const tagCount = Math.floor(rand() * 3);
    const tags = Array.from(new Set(Array.from({ length: tagCount }, () => TAGS[Math.floor(rand() * TAGS.length)])));
    return {
      id,
      parentId,
      wbs,
      name: `${LEVEL_NAMES[level]} ${wbs}: ${VERBS[Math.floor(rand() * VERBS.length)]} ${NOUNS[Math.floor(rand() * NOUNS.length)]}`,
      team,
      // 同じ担当が続くように、きょうだいでは前の担当をよく引き継ぐ
      owner: person.id,
      ownerName: person.name,
      status: STATUSES[Math.floor(rand() * STATUSES.length)],
      start: `${start.getUTCFullYear()}-${pad(start.getUTCMonth() + 1)}-${pad(start.getUTCDate())}`,
      due: `${due.getUTCFullYear()}-${pad(due.getUTCMonth() + 1)}-${pad(due.getUTCDate())}T${pad(9 + Math.floor(rand() * 9))}:${rand() < 0.5 ? '00' : '30'}`,
      estimate: leaf ? 1 + Math.floor(rand() * 16) : 0,
      tags,
      description: LONG[Math.floor(rand() * LONG.length)],
      sprint: 1 + Math.floor(startOffset / 14),
    };
  };

  const walk = (parentId: string | null, prefix: string, level: number, team: string) => {
    if (tasks.length >= total) return;
    const count = level < 4 ? fanout[level] : 3 + Math.floor(rand() * 3);
    let prevOwner: Task | null = null;
    for (let i = 1; i <= count && tasks.length < total; i += 1) {
      const wbs = prefix ? `${prefix}.${i}` : String(i);
      const childTeam = level === 0 ? TEAMS[(i - 1) % TEAMS.length] : team;
      const task = make(parentId, wbs, level, childTeam);
      if (prevOwner && rand() < 0.6) {
        task.owner = prevOwner.owner;
        task.ownerName = prevOwner.ownerName;
      }
      prevOwner = task;
      tasks.push(task);
      if (level < 4) walk(task.id, wbs, level + 1, childTeam);
    }
  };
  // 4 フェーズで足りなければ増やす
  let phase = 0;
  while (tasks.length < total) {
    phase += 1;
    const team = TEAMS[(phase - 1) % TEAMS.length];
    const root = make(null, String(phase), 0, team);
    tasks.push(root);
    walk(root.id, String(phase), 1, team);
  }
  return tasks;
}
