import { Suspense } from 'react';
import { FullGrid } from './full-grid';

export default function Page({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  return (
    <Suspense>
      <Inner searchParams={searchParams} />
    </Suspense>
  );
}

async function Inner({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const { v } = await searchParams;
  return <FullGrid variant={v ?? 'full'} />;
}
