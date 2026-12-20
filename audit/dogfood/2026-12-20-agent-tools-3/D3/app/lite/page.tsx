import { makeSales } from '@/lib/data';
import { LiteGrid } from './LiteGrid';

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  return (
    <div>
      <h1 style={{ fontSize: 20 }}>/lite(メモと右クリックの部品なし)</h1>
      <LiteGrid initialRows={makeSales(200)} withExport={params.export !== '0'} readOnly={params.ro === '1'} />
    </div>
  );
}