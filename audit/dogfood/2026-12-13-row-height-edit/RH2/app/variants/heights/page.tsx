import { generateReports } from '@/lib/data';
import { VariantGrid } from './grid';

export default function Page() {
  return <VariantGrid initialRows={generateReports(5000)} />;
}
