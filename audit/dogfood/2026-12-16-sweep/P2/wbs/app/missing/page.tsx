import { generateTasks } from '../lib/data';
import { MissingGrid } from './missing-grid';

export default function Page() {
  return <MissingGrid initialRows={generateTasks(2000)} />;
}
