import { generateTasks } from './lib/data';
import { WbsGrid } from './wbs-grid';

export default function Page() {
  const tasks = generateTasks(2000);
  return <WbsGrid initialRows={tasks} />;
}
