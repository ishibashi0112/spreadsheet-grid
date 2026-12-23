import { getItemsFromDb } from '@/lib/data';
import { AddLaterGrid } from './AddLaterGrid';

export default async function Page() {
  const items = await getItemsFromDb(); // DB の代わり
  return (
    <div>
      <h1>(c) サーバーから行を渡し、後から機能を足す表</h1>
      <AddLaterGrid initialRows={items} />
    </div>
  );
}
