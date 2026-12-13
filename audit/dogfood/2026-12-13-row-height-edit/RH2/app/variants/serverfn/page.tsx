import { generateReports } from '@/lib/data';
import { ServerFnGrid } from './grid';

export const dynamic = 'force-dynamic';

export default function Page() {
  return <ServerFnGrid initialRows={generateReports(50)} getRowHeight={(row) => (row.summary.length > 100 ? 80 : undefined)} />;
}
