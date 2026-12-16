import { Suspense } from 'react';
import type { GridStatePatch } from '@ishibashi0112/spreadsheet-grid/lite';
import { DealsPage } from './deals-grid';

// "Saved views" stored on the server (user settings)
const SERVER_VIEWS: Record<string, GridStatePatch> = {
  hot: {
    filters: {
      advancedFilter: {
        join: 'or',
        items: [
          { columnKey: 'stage', filter: { kind: 'set', values: ['Negotiation'] } },
          {
            columnKey: 'amount',
            filter: { kind: 'numberSet', condition: { mode: 'comparison', operator: '>=', value: 400000 }, set: null },
          },
        ],
      },
    },
    sort: [{ columnKey: 'amount', direction: 'desc' }],
  },
};

export default function Page({ searchParams }: { searchParams: Promise<{ preset?: string }> }) {
  return (
    <Suspense>
      <Deals searchParams={searchParams} />
    </Suspense>
  );
}

async function Deals({ searchParams }: { searchParams: Promise<{ preset?: string }> }) {
  const { preset } = await searchParams;
  const initialState = preset ? SERVER_VIEWS[preset] : undefined;
  return <DealsPage initialState={initialState} />;
}
