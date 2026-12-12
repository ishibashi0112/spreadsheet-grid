// サーバーコンポーネント: URL の ?sort=onHand.desc から初期の並べ替えを作って渡す
import { InventoryView } from './inventory-view';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const sortParam = typeof params.sort === 'string' ? params.sort : undefined;
  const [columnKey, direction] = sortParam?.split('.') ?? [];
  const initialState =
    columnKey && (direction === 'asc' || direction === 'desc')
      ? { sort: [{ columnKey, direction: direction as 'asc' | 'desc' }] }
      : undefined;
  return <InventoryView lang="en" title="Inventory lookup" initialState={initialState} />;
}
