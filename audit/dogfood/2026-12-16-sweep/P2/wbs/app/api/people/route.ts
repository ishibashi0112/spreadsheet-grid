import { PEOPLE } from '../../lib/people';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
  const hits = PEOPLE.filter((p) => !q || p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q) || p.team.toLowerCase().includes(q)).slice(0, 50);
  await new Promise((r) => setTimeout(r, 150));
  return Response.json(hits);
}
