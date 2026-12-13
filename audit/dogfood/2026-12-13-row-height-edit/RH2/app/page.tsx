import { generateReports } from '@/lib/data';
import { DailyReports } from './daily-reports';

export default async function Page({ searchParams }: { searchParams: Promise<{ density?: string }> }) {
  const { density } = await searchParams;
  const rows = generateReports(5000); // "from the database"
  return <DailyReports initialRows={rows} initialDensity={density === 'compact' ? 'compact' : 'auto'} />;
}
