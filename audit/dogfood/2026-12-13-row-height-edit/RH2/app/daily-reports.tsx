'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createSpreadsheetGrid,
  standardFeatures,
  rowHeightsFeature,
  rowEditFeature,
  findFeature,
  pinnedRowsFeature,
  type GridColumn,
  type GridRowHeightContext,
  type GridRowValidationResult,
  type GridRowEditParams,
  type GridRowEditStopParams,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid/lite';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import { MEMBERS, PROJECTS, STATUSES, type Report } from '@/lib/data';
import { saveReport, submitReports } from '@/lib/fake-api';

// Create the grid once at module top (guides/lite).
const Grid = createSpreadsheetGrid({
  features: {
    ...standardFeatures,
    rowHeights: rowHeightsFeature,
    rowEdit: rowEditFeature,
    find: findFeature,
    pinnedRows: pinnedRowsFeature,
  },
});

type Density = 'auto' | 'compact';

const options = (values: string[]) => values.map((v) => ({ value: v, label: v }));

const columns: GridColumn<Report>[] = [
  { key: 'id', title: 'No.', width: 64, pinned: 'left', readOnly: true },
  { key: 'date', title: 'Date', width: 120, editor: { type: 'date' }, filterType: 'date' },
  { key: 'member', title: 'Member', width: 190, editor: { type: 'select', options: options(MEMBERS) }, filterType: 'select' },
  { key: 'project', title: 'Project', width: 160, editor: { type: 'select', options: options(PROJECTS) }, filterType: 'select' },
  {
    key: 'hours',
    title: 'Hours',
    width: 80,
    editor: { type: 'number', min: 0, max: 24, step: 0.25 },
    filterType: 'number',
    valueFormatter: ({ value }) => (value == null ? '' : Number(value).toFixed(2)),
  },
  {
    key: 'summary',
    title: 'Summary',
    width: 360,
    wrapText: true,
    editor: { type: 'text', multiline: true },
  },
  { key: 'status', title: 'Status', width: 120, editor: { type: 'select', options: options(STATUSES) }, filterType: 'select' },
];

const validateRow = (row: Report): GridRowValidationResult => {
  const errors: Record<string, string> = {};
  if (row.hours == null || row.hours <= 0) errors.hours = 'Enter hours greater than 0';
  else if (row.hours > 12) errors.hours = 'More than 12 hours needs a manager note';
  if (row.status !== 'Draft' && !row.summary.trim()) errors.summary = 'Summary is required unless the report is a draft';
  if (Object.keys(errors).length > 0) return errors;
  if (row.project === 'Vacation' && row.hours !== 8) return 'Vacation days must be logged as 8 hours';
  return undefined;
};

type LogEntry = { t: number; type: string; detail: unknown };

declare global {
  interface Window {
    __rh2?: {
      log: LogEntry[];
      rows: () => Report[];
      grid: () => SpreadsheetGridHandle<Report> | null;
      editing: () => boolean;
      renders: number;
    };
  }
}

export function DailyReports({ initialRows, initialDensity }: { initialRows: Report[]; initialDensity: Density }) {
  const [rows, setRows] = useState(initialRows);
  const [density, setDensity] = useState<Density>(initialDensity);
  const [editMode, setEditMode] = useState<'row' | 'cell'>('row');
  const [dark, setDark] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const gridRef = useRef<SpreadsheetGridHandle<Report>>(null);
  const editing = useRef(false);
  const latestRows = useRef(rows);

  const push = useCallback((type: string, detail: unknown) => {
    const entry = { t: Date.now(), type, detail };
    if (typeof window !== 'undefined') window.__rh2?.log.push(entry);
    setLog((prev) => [entry, ...prev].slice(0, 8));
  }, []);

  useEffect(() => {
    window.__rh2 = {
      log: window.__rh2?.log ?? [],
      rows: () => latestRows.current,
      grid: () => gridRef.current,
      editing: () => editing.current,
      renders: 0,
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  const getRowHeight = useCallback(
    (row: Report, ctx: GridRowHeightContext) => {
      if (ctx.pinned) return 44;
      if (density === 'compact') return undefined;
      const len = row.summary.length;
      return len < 60 ? undefined : len < 140 ? 56 : 80;
    },
    [density],
  );

  const handleRowsChange = (next: Report[]) => {
    const prev = latestRows.current;
    const changed = next.filter((row, i) => row !== prev[i]);
    push('onRowsChange', { changedIds: changed.map((r) => r.id), length: next.length });
    latestRows.current = next;
    setRows(next);
  };

  const onRowEditStart = (p: GridRowEditParams<Report>) => {
    editing.current = true;
    push('onRowEditStart', { rowKey: p.rowKey, rowIndex: p.rowIndex });
  };

  const onRowEditStop = (p: GridRowEditStopParams<Report>) => {
    editing.current = false;
    push('onRowEditStop', { rowKey: p.rowKey, rowIndex: p.rowIndex, reason: p.reason, changed: p.changed });
    if (p.reason === 'save' && p.changed) {
      const saved = p.row;
      saveReport(saved).then(
        () => setToast(`Saved report #${saved.id}`),
        (error: Error) => setToast(`Couldn't save report #${saved.id}: ${error.message}`),
      );
    }
  };

  const submitDay = async () => {
    // guides/row-editing: save the row being edited first.
    if (editing.current && gridRef.current?.stopRowEdit() === false) {
      setToast('Fix the highlighted fields before submitting.');
      return;
    }
    const day = latestRows.current.find((r) => r.status === 'Draft')?.date;
    const drafts = latestRows.current.filter((r) => r.date === day && r.status === 'Draft');
    try {
      const count = await submitReports(drafts);
      const ids = new Set(drafts.map((d) => d.id));
      const next = latestRows.current.map((r) => (ids.has(r.id) ? { ...r, status: 'Submitted' as const } : r));
      latestRows.current = next;
      setRows(next);
      setToast(`Submitted ${count} draft reports for ${day}`);
    } catch (error) {
      setToast(`Submit failed: ${(error as Error).message}`);
    }
  };

  const pinnedTopRows = useMemo<Report[]>(() => {
    const total = rows.reduce((sum, r) => sum + (r.hours ?? 0), 0);
    return [{ id: 0, date: '', member: 'All members', project: '', hours: total, summary: `${rows.length} reports`, status: 'Draft' }];
  }, [rows]);

  return (
    <div className="flex h-dvh flex-col gap-2 p-2 sm:p-4">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-lg font-semibold">Daily work reports</h1>
        <label className="text-sm">
          Rows{' '}
          <select
            data-testid="density"
            className="rounded-md border bg-background px-2 py-1"
            value={density}
            onChange={(e) => setDensity(e.target.value as Density)}
          >
            <option value="auto">Fit summary</option>
            <option value="compact">Compact</option>
          </select>
        </label>
        <label className="text-sm">
          Edit{' '}
          <select
            data-testid="edit-mode"
            className="rounded-md border bg-background px-2 py-1"
            value={editMode}
            onChange={(e) => setEditMode(e.target.value as 'row' | 'cell')}
          >
            <option value="row">By row</option>
            <option value="cell">By cell</option>
          </select>
        </label>
        <button data-testid="dark" className="rounded-md border px-3 py-1 text-sm" onClick={() => setDark((d) => !d)}>
          {dark ? 'Light' : 'Dark'}
        </button>
        <button
          data-testid="submit"
          className="rounded-md bg-primary px-3 py-1 text-sm text-primary-foreground"
          onClick={() => void submitDay()}
        >
          Submit day
        </button>
        <input data-testid="outside-input" placeholder="Quick note…" className="w-32 rounded-md border px-2 py-1 text-sm" />
      </header>
      {toast && (
        <div role="status" data-testid="toast" className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-md border bg-muted px-3 py-1 text-sm shadow">
          {toast}
        </div>
      )}
      <div className="min-h-0 flex-1">
        <Grid
          ref={gridRef}
          rows={rows}
          onRowsChange={handleRowsChange}
          columns={columns}
          rowKeyGetter={(row) => row.id}
          rowHeight={36}
          getRowHeight={getRowHeight}
          pinnedTopRows={pinnedTopRows}
          editMode={editMode}
          validateRow={validateRow}
          onRowEditStart={onRowEditStart}
          onRowEditStop={onRowEditStop}
          localeText={localeTextEn}
          theme="class"
          find
          height="100%"
        />
      </div>
      <ol data-testid="log" className="max-h-24 overflow-auto font-mono text-xs text-muted-foreground">
        {log.map((e) => (
          <li key={e.t + e.type}>
            {new Date(e.t).toISOString().slice(11, 23)} {e.type} {JSON.stringify(e.detail)}
          </li>
        ))}
      </ol>
    </div>
  );
}
