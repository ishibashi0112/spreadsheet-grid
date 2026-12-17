'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from 'next-themes';
import {
  createSpreadsheetGrid,
  standardFeatures,
  treeDataFeature,
  cellSpanFeature,
  rowHeightsFeature,
  dateTimeEditorsFeature,
  multiSelectFeature,
  selectSearchFeature,
  rangeDecorationsFeature,
  columnGroupsFeature,
  changeTrackingFeature,
  diffViewFeature,
  headerFiltersFeature,
  paginationFeature,
  type GridRangeDecoration,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid/lite';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import type { Task } from './lib/types';
import { columns, columnGroups, getRowHeight, rowKeyGetter, treeData } from './columns';

// モジュールの先頭で 1 回だけ作る
const Grid = createSpreadsheetGrid({
  features: {
    ...standardFeatures,
    treeData: treeDataFeature,
    cellSpan: cellSpanFeature,
    rowHeights: rowHeightsFeature,
    dateTimeEditors: dateTimeEditorsFeature,
    multiSelect: multiSelectFeature,
    selectSearch: selectSearchFeature,
    rangeDecorations: rangeDecorationsFeature,
    columnGroups: columnGroupsFeature,
    changeTracking: changeTrackingFeature,
    diffView: diffViewFeature,
    headerFilters: headerFiltersFeature,
    pagination: paginationFeature,
  },
});

type Mode = 'track' | 'diff';

let nextId = 9000;

export function WbsGrid({ initialRows }: { initialRows: Task[] }) {
  const gridRef = useRef<SpreadsheetGridHandle<Task>>(null);
  const [rows, setRows] = useState(initialRows);
  const [baseline, setBaseline] = useState(initialRows);
  const [mode, setMode] = useState<Mode>('track');
  const [changedOnly, setChangedOnly] = useState(false);
  const [sprint, setSprint] = useState(2);
  const [unsaved, setUnsaved] = useState(0);
  const [log, setLog] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();

  // テスト用に外から読めるようにする
  useEffect(() => {
    const w = window as unknown as { __grid?: unknown; __rows?: Task[] };
    w.__grid = gridRef.current;
    w.__rows = rows;
  });

  const pushLog = useCallback((line: string) => setLog((prev) => [line, ...prev].slice(0, 6)), []);

  const decorations = useMemo<GridRangeDecoration[]>(() => {
    const rowKeys = rows.filter((r) => r.sprint === sprint && r.estimate !== 0).map((r) => r.id);
    return [{ id: 'sprint', rowKeys, columnKeys: ['start', 'due'], label: `Sprint ${sprint}`, color: '#7c3aed' }];
  }, [rows, sprint]);

  const trackChanges = useMemo(
    () => (mode === 'diff' ? { baseline, showRemoved: true, changedOnly } : { rows: true as const }),
    [mode, baseline, changedOnly],
  );

  const save = async () => {
    const grid = gridRef.current;
    if (!grid) return;
    const changes = grid.getChanges();
    if (changes.rowCount === 0 && !changes.addedCount && !changes.removedCount) return;
    const sent = rows; // 送る時点の行
    setSaving(true);
    try {
      await new Promise((r) => setTimeout(r, 400 + Math.random() * 400));
      if (mode === 'diff') setBaseline(sent);
      else grid.markChangesSaved(changes);
      pushLog(`saved ${changes.rowCount} rows / ${changes.cellCount} cells (+${changes.addedCount ?? 0} -${changes.removedCount ?? 0})`);
    } finally {
      setSaving(false);
    }
  };

  const addSubtask = () => {
    const grid = gridRef.current;
    const active = grid?.getActiveCell();
    const parentKey = active ? grid?.getRowKey(active.row) : null;
    const parent = rows.find((r) => r.id === parentKey);
    const id = `N${nextId++}`;
    const parentId = parent?.id ?? null;
    const task: Task = {
      id,
      parentId,
      wbs: `${parent?.wbs ?? 'x'}.new`,
      name: 'New task',
      team: parent?.team ?? 'Web',
      owner: null,
      ownerName: null,
      status: 'todo',
      start: null,
      due: null,
      estimate: 1,
      tags: [],
      description: '',
      sprint: 1,
    };
    grid?.applyRows((prev) => [...prev, task]);
    grid?.revealRow(id, { columnKey: 'name' });
    pushLog(`added ${id} under ${parentId ?? '(root)'}`);
  };

  const deleteTask = () => {
    const grid = gridRef.current;
    const active = grid?.getActiveCell();
    const key = active ? grid?.getRowKey(active.row) : null;
    if (!key) return;
    // 子孫もまとめて消す
    const doomed = new Set<string>([String(key)]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const r of rows) if (r.parentId && doomed.has(r.parentId) && !doomed.has(r.id)) { doomed.add(r.id); grew = true; }
    }
    grid?.applyRows((prev) => prev.filter((r) => !doomed.has(r.id)));
    pushLog(`deleted ${doomed.size} tasks`);
  };

  return (
    <div className="flex h-screen flex-col gap-2 p-3">
      <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="toolbar">
        <h1 className="mr-3 text-lg font-semibold">Project WBS</h1>
        <button className="rounded-md bg-primary px-3 py-1 text-primary-foreground disabled:opacity-50" disabled={saving || unsaved === 0} onClick={() => void save()} data-testid="save">
          {saving ? 'Saving…' : `Save (${unsaved})`}
        </button>
        <button className="rounded-md border px-3 py-1" onClick={addSubtask} data-testid="add">Add subtask</button>
        <button className="rounded-md border px-3 py-1" onClick={deleteTask} data-testid="delete">Delete task</button>
        <button className="rounded-md border px-3 py-1" onClick={() => gridRef.current?.expandAllTreeRows()} data-testid="expand">Expand all</button>
        <button className="rounded-md border px-3 py-1" onClick={() => gridRef.current?.collapseAllTreeRows()} data-testid="collapse">Collapse all</button>
        <label className="flex items-center gap-1">
          Mode
          <select className="rounded-md border bg-background px-2 py-1" value={mode} onChange={(e) => setMode(e.target.value as Mode)} data-testid="mode">
            <option value="track">Track edits</option>
            <option value="diff">Diff vs baseline</option>
          </select>
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={changedOnly} onChange={(e) => setChangedOnly(e.target.checked)} data-testid="changed-only" /> Changed only
        </label>
        <button className="rounded-md border px-3 py-1" onClick={() => setBaseline(rows)} data-testid="rebase">Set baseline</button>
        <label className="flex items-center gap-1">
          Sprint
          <select className="rounded-md border bg-background px-2 py-1" value={sprint} onChange={(e) => setSprint(Number(e.target.value))} data-testid="sprint">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <button className="rounded-md border px-3 py-1" onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')} data-testid="theme">
          <span className="dark:hidden">Dark</span><span className="hidden dark:inline">Light</span>
        </button>
        <span className="text-muted-foreground" data-testid="log">{log[0] ?? ''}</span>
      </div>
      <div className="min-h-0 flex-1">
        <Grid
          ref={gridRef}
          rows={rows}
          onRowsChange={setRows}
          columns={columns}
          columnGroups={columnGroups}
          rowKeyGetter={rowKeyGetter}
          treeData={treeData}
          getRowHeight={getRowHeight}
          rangeDecorations={decorations}
          trackChanges={trackChanges}
          onChangesChange={(c) => setUnsaved(c.rowCount + (c.addedCount ?? 0) + (c.removedCount ?? 0))}
          headerFilters={{ operators: true }}
          pagination={{ pageSize: 100 }}
          activeCellFollows="row"
          localeText={localeTextEn}
          theme="class"
          height="100%"
        />
      </div>
    </div>
  );
}
