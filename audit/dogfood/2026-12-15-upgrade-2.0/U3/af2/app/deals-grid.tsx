'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  createSpreadsheetGrid,
  standardFeatures,
  advancedFilterFeature,
  printFeature,
  headerFiltersFeature,
  totalRowFeature,
  conditionalFormatFeature,
  type GridColumn,
  type GridState,
  type GridStatePatch,
  type GridFilterState,
  type GridPrintOptions,
  type GridPrintResult,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid/lite';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import { fetchDeals, saveDeal, OWNERS, STAGES, REGIONS, type Deal } from '@/lib/deals';

const DealsGrid = createSpreadsheetGrid({
  features: {
    ...standardFeatures,
    advancedFilter: advancedFilterFeature,
    print: printFeature,
    headerFilters: headerFiltersFeature,
    totalRow: totalRowFeature,
    conditionalFormat: conditionalFormatFeature,
  },
});

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }));

const defaultColumns: GridColumn<Deal>[] = [
  { key: 'id', title: 'ID', width: 104, pinned: 'left', filterType: 'text' },
  { key: 'deal', title: 'Deal', width: 200, filterType: 'text', editor: { type: 'text' } },
  { key: 'company', title: 'Company', width: 190, filterType: 'text', editor: { type: 'text' } },
  { key: 'owner', title: 'Owner', width: 140, filterType: 'select', editor: { type: 'select', options: toOptions(OWNERS) } },
  {
    key: 'stage',
    title: 'Stage',
    width: 140,
    filterType: 'select',
    editor: { type: 'select', options: toOptions(STAGES) },
    conditionalFormat: {
      chips: { 'Closed won': 'good', 'Closed lost': 'critical', Negotiation: 'warning', Proposal: 'info' },
    },
  },
  {
    key: 'amount',
    title: 'Amount',
    width: 150,
    align: 'right',
    filterType: 'numberSet',
    editor: { type: 'number', min: 0 },
    valueFormatter: ({ value }) => (value == null || value === '' ? '' : usd.format(Number(value))),
    aggFunc: 'sum',
  },
  { key: 'closeDate', title: 'Close date', width: 120, filterType: 'dateSet', editor: { type: 'date' } },
  {
    key: 'probability',
    title: 'Probability',
    width: 110,
    align: 'right',
    filterType: 'number',
    editor: { type: 'number', min: 0, max: 100, integer: true },
    valueFormatter: ({ value }) => (value == null ? '' : `${value}%`),
    conditionalFormat: { colorScale: { min: 0, max: 100 } },
    aggFunc: 'avg',
  },
  { key: 'region', title: 'Region', width: 130, filterType: 'set', filterOptions: toOptions(REGIONS) },
  { key: 'notes', title: 'Notes', width: 220, filterType: 'text', editor: { type: 'text' } },
];

// Share links: ?view=<base64url(JSON)>
function encodeView(filters: GridFilterState): string {
  const json = JSON.stringify({ a: filters.advancedFilter ?? null, c: filters.columnFilters, g: filters.globalText });
  return btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function decodeView(raw: string): GridStatePatch | null {
  try {
    const json = decodeURIComponent(escape(atob(raw.replace(/-/g, '+').replace(/_/g, '/'))));
    const parsed = JSON.parse(json) as { a?: GridFilterState['advancedFilter']; c?: GridFilterState['columnFilters']; g?: string };
    return { filters: { advancedFilter: parsed.a ?? null, columnFilters: parsed.c ?? {}, globalText: parsed.g ?? '' } };
  } catch {
    return null;
  }
}

declare global {
  interface Window {
    __af2?: {
      grid: () => SpreadsheetGridHandle<Deal> | null;
      rows: () => Deal[];
      events: Array<{ type: string; at: number; payload: unknown }>;
    };
  }
}

export function DealsPage({ initialState }: { initialState?: GridStatePatch | undefined }) {
  const gridRef = useRef<SpreadsheetGridHandle<Deal>>(null);
  const [columns, setColumns] = useState(defaultColumns);
  const [rows, setRows] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [dark, setDark] = useState(false);
  const [printMenu, setPrintMenu] = useState(false);
  const [lastPrint, setLastPrint] = useState<GridPrintResult | null>(null);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const sharedView = searchParams.get('view');
  const rowCount = Number(searchParams.get('n')) || 8000;
  const appliedShared = useRef(false);
  const events = useRef<Array<{ type: string; at: number; payload: unknown }>>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setRows(await fetchDeals(rowCount));
    } catch (error) {
      setLoadError((error as Error).message);
    } finally {
      setLoading(false);
    }
  }, [rowCount]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  // Apply a shared view from the URL once (after mount)
  useEffect(() => {
    if (!sharedView || appliedShared.current) return;
    const patch = decodeView(sharedView);
    if (patch) {
      appliedShared.current = true;
      gridRef.current?.applyState(patch);
    } else {
      setToast('The shared link is broken.');
    }
  }, [sharedView]);

  useEffect(() => {
    window.__af2 = { grid: () => gridRef.current, rows: () => rows, events: events.current };
  }, [rows]);

  const onRowsChange = useCallback((next: Deal[]) => {
    setRows((prev) => {
      const changed = next.filter((row, i) => row !== prev[i]);
      for (const row of changed) {
        saveDeal(row).catch(() => {
          setToast(`Couldn't save ${row.id}. Your change was reverted.`);
          setRows((current) => current.map((r) => (r.id === row.id ? (prev.find((p) => p.id === row.id) ?? r) : r)));
        });
      }
      return next;
    });
  }, []);

  const onFiltersChange = useCallback((filters: GridFilterState) => {
    events.current.push({ type: 'filters', at: performance.now(), payload: structuredClone(filters) });
  }, []);
  const onStateChange = useCallback((state: GridState) => {
    events.current.push({ type: 'state', at: performance.now(), payload: structuredClone(state.filters) });
  }, []);

  const doPrint = async (options: GridPrintOptions) => {
    setPrintMenu(false);
    const result = await gridRef.current?.print(options);
    if (result) setLastPrint(result);
    if (result?.status === 'tooMany') setToast('Too many rows to print. Filter the deals first.');
  };

  const shareLink = async () => {
    const filters = gridRef.current?.getState().filters;
    if (!filters) return;
    const url = `${location.origin}${pathname}?view=${encodeView(filters)}`;
    try {
      await navigator.clipboard.writeText(url);
      setToast('Link copied');
    } catch {
      setToast(url);
    }
    router.replace(`${pathname}?view=${encodeView(filters)}`, { scroll: false });
  };

  const openCount = useMemo(() => rows.filter((r) => !r.stage.startsWith('Closed')).length, [rows]);

  return (
    <main className="mx-auto flex h-screen max-w-[1400px] flex-col gap-3 p-3 sm:p-6">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-semibold">Deals</h1>
        <span className="text-sm text-muted-foreground" data-testid="open-count">
          {openCount.toLocaleString('en-US')} open
        </span>
        <button
          type="button"
          className="rounded-md border px-3 py-1.5 text-sm hover:bg-accent"
          onClick={() => gridRef.current?.openAdvancedFilter()}
        >
          Advanced filter
        </button>
        <div className="relative">
          <button
            type="button"
            className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground"
            aria-haspopup="menu"
            aria-expanded={printMenu}
            onClick={() => setPrintMenu((v) => !v)}
          >
            Print ▾
          </button>
          {printMenu && (
            <div role="menu" className="absolute right-0 z-50 mt-1 w-56 rounded-md border bg-popover p-1 shadow-md">
              <button role="menuitem" type="button" className="block w-full rounded px-2 py-1.5 text-left text-sm hover:bg-accent" onClick={() => doPrint({ title: 'Deals' })}>
                All deals in view
              </button>
              <button role="menuitem" type="button" className="block w-full rounded px-2 py-1.5 text-left text-sm hover:bg-accent" onClick={() => doPrint({ scope: 'selection', title: 'Selected deals' })}>
                Selected cells
              </button>
              <button role="menuitem" type="button" className="block w-full rounded px-2 py-1.5 text-left text-sm hover:bg-accent" onClick={() => doPrint({ title: 'Pipeline (landscape)', orientation: 'landscape' })}>
                Current view, landscape
              </button>
              <button role="menuitem" type="button" className="block w-full rounded px-2 py-1.5 text-left text-sm hover:bg-accent" onClick={() => doPrint({ title: 'Pipeline summary', columns: ['id', 'company', 'stage', 'amount', 'closeDate'], summary: false })}>
                Short list (5 columns)
              </button>
            </div>
          )}
        </div>
        <button type="button" className="rounded-md border px-3 py-1.5 text-sm hover:bg-accent" onClick={shareLink}>
          Share view
        </button>
        <button type="button" className="rounded-md border px-3 py-1.5 text-sm hover:bg-accent" onClick={() => setDark((v) => !v)}>
          {dark ? 'Light' : 'Dark'}
        </button>
      </header>
      {loadError && (
        <div role="alert" className="flex items-center gap-2 rounded-md border border-destructive p-2 text-sm text-destructive">
          Couldn&apos;t load deals: {loadError}
          <button type="button" className="rounded border px-2 py-0.5" onClick={() => void load()}>
            Retry
          </button>
        </div>
      )}
      {toast && (
        <div role="status" className="rounded-md border bg-secondary p-2 text-sm" onClick={() => setToast(null)}>
          {toast}
        </div>
      )}
      <div className="min-h-0 flex-1">
        <DealsGrid
          ref={gridRef}
          rows={rows}
          onRowsChange={onRowsChange}
          columns={columns}
          onColumnsChange={setColumns}
          rowKeyGetter={(row) => row.id}
          localeText={localeTextEn}
          theme="class"
          height="100%"
          loading={loading}
          enableAdvancedFilter
          showFilterChipBar
          headerFilters
          printShortcut
          totalRow
          initialState={initialState}
          onFiltersChange={onFiltersChange}
          onStateChange={onStateChange}
        />
      </div>
      <p className="text-xs text-muted-foreground" data-testid="last-print">
        {lastPrint ? `Last print: ${lastPrint.status} (${lastPrint.rowCount} rows)` : 'Not printed yet'}
      </p>
    </main>
  );
}
