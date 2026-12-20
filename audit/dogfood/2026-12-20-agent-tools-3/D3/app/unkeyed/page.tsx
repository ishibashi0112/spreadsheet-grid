import { makeSales } from '@/lib/data';
import { UnkeyedGrid } from './UnkeyedGrid';

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  return (
    <div>
      <h1 style={{ fontSize: 20 }}>行のキーの無い表(全部入り)</h1>
      <UnkeyedGrid initialRows={makeSales(60)} delay={Number(params.delay ?? 0)} />
    </div>
  );
}