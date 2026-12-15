import { Suspense } from 'react';
import { Bare } from './bare-grid';

export default function Page({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  return (
    <Suspense>
      <Inner searchParams={searchParams} />
    </Suspense>
  );
}

async function Inner({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const { f } = await searchParams;
  return <Bare kind={f ?? 'std'} />;
}
