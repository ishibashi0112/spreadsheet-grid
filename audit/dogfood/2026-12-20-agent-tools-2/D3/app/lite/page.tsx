import { makeSales } from '@/lib/data';
import { LiteSales } from './LiteSales';

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  return (
    <div>
      <h1 style={{ fontSize: 20 }}>/lite の売上(絞り込みとページ送りだけ)</h1>
      <LiteSales initialRows={makeSales(500)} controlledColumns={params.cols === '1'} />
    </div>
  );
}