import type { Person } from './types';

const FIRST = ['Alex', 'Sam', 'Jordan', 'Taylor', 'Morgan', 'Casey', 'Riley', 'Jamie', 'Avery', 'Quinn', 'Hiro', 'Yuki', 'Ken', 'Mei', 'Sora'];
const LAST = ['Smith', 'Tanaka', 'Garcia', 'Lee', 'Brown', 'Sato', 'Kim', 'Nguyen', 'Martin', 'Suzuki', 'Lopez', 'Ito', 'Chen', 'Wilson', 'Kato'];
export const TEAMS = ['Platform', 'Web', 'Mobile', 'Data', 'QA'];

export const PEOPLE: Person[] = Array.from({ length: 300 }, (_, i) => ({
  id: `P${String(i + 1).padStart(3, '0')}`,
  name: `${FIRST[i % FIRST.length]} ${LAST[Math.floor(i / FIRST.length) % LAST.length]}`,
  team: TEAMS[i % TEAMS.length],
}));
