import { getItemsFromDb } from '@/lib/data';
import { OrdersGrid } from './OrdersGrid';

export default async function Page() {
  return (
    <div>
      <h1>受注</h1>
      <OrdersGrid initialRows={await getItemsFromDb()} />
      <p id="after">表の後の文</p>
    </div>
  );
}
