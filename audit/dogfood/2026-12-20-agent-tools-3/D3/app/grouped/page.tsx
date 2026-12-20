import { makeSales } from '@/lib/data';
import { GroupedGrids } from './GroupedGrids';

export default function Page() {
  return (
    <div>
      <h1 style={{ fontSize: 20 }}>行グルーピングの表と展開行の表(全部入り)</h1>
      <GroupedGrids groupedRows={makeSales(120)} detailRows={makeSales(80)} />
    </div>
  );
}