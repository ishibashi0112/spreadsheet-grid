import { makeSales } from '@/lib/data';
import { LiteNotesGrid } from './LiteNotesGrid';

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  return (
    <div>
      <h1 style={{ fontSize: 20 }}>/lite(メモ・標準の右クリック・変更の追跡あり)</h1>
      <LiteNotesGrid initialRows={makeSales(200)} readOnly={params.ro === '1'} noNotesHandler={params.nohandler === '1'} delay={Number(params.delay ?? 0)} />
    </div>
  );
}