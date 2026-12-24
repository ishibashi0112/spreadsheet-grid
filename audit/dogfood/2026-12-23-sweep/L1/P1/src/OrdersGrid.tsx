import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  SpreadsheetGrid,
  type GridCellNote,
  type GridChangesSummary,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid';
import { Button, Checkbox, Group, SegmentedControl, Text, useComputedColorScheme } from '@mantine/core';
import { columns, columnGroups } from './columns';
import type { OrderLine } from './data';
import { saveLines } from './api';

export type ViewMode = 'track' | 'diff';

export type OrdersGridProps = {
  id: string;
  rows: OrderLine[];
  setRows: (next: OrderLine[] | ((prev: OrderLine[]) => OrderLine[])) => void;
  serverRows: OrderLine[];
  setServerRows: (next: OrderLine[] | ((prev: OrderLine[]) => OrderLine[])) => void;
  notes: GridCellNote[];
  setNotes: (next: GridCellNote[]) => void;
  viewMode: ViewMode;
  setViewMode: (m: ViewMode) => void;
  changedOnly: boolean;
  setChangedOnly: (v: boolean) => void;
  editMode: 'row' | 'cell';
  setEditMode: (m: 'row' | 'cell') => void;
  height?: number | string;
  gridRef?: RefObject<SpreadsheetGridHandle<OrderLine> | null>;
  log: (msg: string) => void;
};

let seq = 1;
const createRow = (): OrderLine => ({
  id: `N${Date.now().toString(36)}-${seq++}`,
  orderNo: '',
  customer: '',
  orderDate: null,
  product: null,
  productName: '',
  tags: [],
  qty: null,
  unitPrice: null,
  deliveryAt: null,
  cutoff: null,
  status: 'draft',
  approver: '',
  termKind: 'note',
  termValue: '',
  note: '',
});

const rowKeyGetter = (row: OrderLine) => row.id;

const validateRow = (row: OrderLine) => {
  const errors: Record<string, string> = {};
  if (!row.orderNo) errors.orderNo = '受注番号は必須です';
  if (row.product && (row.qty == null || row.qty < 1)) errors.qty = '数量を入れてください';
  if (row.status === 'approved' && !row.approver) errors.approver = '承認済には承認者が要ります';
  if (Object.keys(errors).length > 0) return errors;
  if (row.orderDate && row.deliveryAt && row.deliveryAt.slice(0, 10) < row.orderDate) {
    return '納品日時は受注日より後にします';
  }
  return undefined;
};

export function OrdersGrid(props: OrdersGridProps) {
  const { rows, setRows, serverRows, setServerRows, notes, setNotes, viewMode, changedOnly, editMode, log } = props;
  const innerRef = useRef<SpreadsheetGridHandle<OrderLine>>(null);
  const gridRef = props.gridRef ?? innerRef;
  const scheme = useComputedColorScheme('light');
  const [summary, setSummary] = useState<GridChangesSummary>({ rowCount: 0, cellCount: 0 });
  const [hasDraft, setHasDraft] = useState(false);
  const [saving, setSaving] = useState(false);
  const editing = useRef(false);

  const trackChanges = useMemo(
    () =>
      viewMode === 'diff'
        ? { baseline: serverRows, showRemoved: true, changedOnly }
        : { rows: true as const, changedOnly },
    [viewMode, serverRows, changedOnly],
  );

  const latestRows = useRef(rows);
  useEffect(() => {
    latestRows.current = rows;
  }, [rows]);
  const onRowsChange = useCallback(
    (next: OrderLine[]) => {
      latestRows.current = next;
      setRows(next);
    },
    [setRows],
  );
  const save = useCallback(async () => {
    const grid = gridRef.current;
    if (!grid) return;
    if (editing.current && grid.stopRowEdit() === false) {
      log('行の検査が通らないため保存しません');
      return;
    }
    grid.commitNewRow();
    const changes = grid.getChanges();
    if (changes.rowCount === 0 && !changes.addedCount && !changes.removedCount) {
      log('保存する変更はありません');
      return;
    }
    const sent = latestRows.current;
    setSaving(true);
    log(`保存を送信: 更新 ${changes.rowCount} 行・追加 ${changes.addedCount ?? 0} 行・削除 ${changes.removedCount ?? 0} 行`);
    try {
      const res = await saveLines({
        insert: changes.added?.map(({ row }) => row) ?? [],
        update: changes.rows.map(({ rowKey, columnKeys, row }) => ({ id: String(rowKey), columnKeys, row })),
        delete: changes.removed?.map(({ rowKey }) => String(rowKey)) ?? [],
      });
      const byId = new Map(res.saved.map((r) => [r.id, r]));
      const deleted = new Set(changes.removed?.map((r) => String(r.rowKey)) ?? []);
      if (viewMode === 'track') {
        grid.markChangesSaved(changes);
        grid.applyRows((prev) => prev.map((row) => byId.get(row.id) ?? row), { asSaved: true });
        setServerRows((prev) => {
          const next = prev.filter((r) => !deleted.has(r.id)).map((r) => byId.get(r.id) ?? r);
          const known = new Set(next.map((r) => r.id));
          for (const r of res.saved) if (!known.has(r.id)) next.push(r);
          return next;
        });
      } else {
        // 差分の表示: 送った行に返った値を重ねたものを新しい baseline に
        setServerRows(sent.map((r) => byId.get(r.id) ?? r));
        setRows((prev) => prev.map((r) => (sent.includes(r) ? (byId.get(r.id) ?? r) : r)));
      }
      log(`保存しました(${res.saved.length} 行)`);
    } catch (e) {
      log(`保存に失敗: ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  }, [gridRef, viewMode, setServerRows, setRows, log]);

  return (
    <div data-testid={`orders-${props.id}`}>
      <Group gap="xs" mb="xs" wrap="wrap">
        <Button size="xs" onClick={() => void save()} loading={saving} disabled={summary.rowCount === 0 && !summary.addedCount && !summary.removedCount && !hasDraft} data-testid="save">
          保存
        </Button>
        <SegmentedControl
          size="xs"
          value={viewMode}
          onChange={(v) => props.setViewMode(v as ViewMode)}
          data={[
            { value: 'track', label: '変更の追跡' },
            { value: 'diff', label: '前回保存との差分' },
          ]}
        />
        <Checkbox size="xs" label="変更のある行だけ" checked={changedOnly} onChange={(e) => props.setChangedOnly(e.currentTarget.checked)} data-testid="changed-only" />
        <SegmentedControl
          size="xs"
          value={editMode}
          onChange={(v) => props.setEditMode(v as 'row' | 'cell')}
          data={[
            { value: 'row', label: '行で編集' },
            { value: 'cell', label: 'セルで編集' },
          ]}
        />
        <Button size="xs" variant="default" onClick={() => gridRef.current?.openAdvancedFilter()}>
          詳細フィルター
        </Button>
        <Button size="xs" variant="default" onClick={() => gridRef.current?.openFind({ replace: true })}>
          置換
        </Button>
        <Button size="xs" variant="default" onClick={() => void gridRef.current?.print({ title: '受注明細', scope: 'selection' }).then((r) => log(`印刷(選んだ範囲): ${JSON.stringify(r)}`))}>
          選んだ範囲を印刷
        </Button>
        <Button size="xs" variant="default" onClick={() => void gridRef.current?.print({ title: '受注明細' }).then((r) => log(`印刷: ${JSON.stringify(r)}`))}>
          印刷
        </Button>
        <Button size="xs" variant="default" onClick={() => gridRef.current?.focusNewRow()}>
          行を追加
        </Button>
        <Text size="xs" c="dimmed" data-testid="summary">
          未保存 {summary.rowCount} 行 / {summary.cellCount} セル / 追加 {summary.addedCount ?? 0} / 削除 {summary.removedCount ?? 0}
          {hasDraft ? '(下書きあり)' : ''}
        </Text>
      </Group>
      <SpreadsheetGrid<OrderLine>
        ref={gridRef}
        theme={scheme}
        rows={rows}
        onRowsChange={onRowsChange}
        columns={columns}
        columnGroups={columnGroups}
        rowKeyGetter={rowKeyGetter}
        createRow={createRow}
        newRow={{ onDraftChange: (draft) => setHasDraft(draft !== null) }}
        editMode={editMode}
        validateRow={validateRow}
        onRowEditStart={() => (editing.current = true)}
        onRowEditStop={(p) => {
          editing.current = false;
          if (p.reason === 'save' && p.changed) log(`行を保存(下書き): ${String(p.rowKey)}`);
        }}
        trackChanges={trackChanges}
        onChangesChange={setSummary}
        cellNotes={notes}
        onCellNotesChange={(next, change) => {
          setNotes(next);
          log(`メモ ${change.type}: ${String(change.rowKey)} / ${change.columnKey}`);
        }}
        enableContextMenu="standard"
        headerFilters={{ operators: true }}
        filterConditions={2}
        enableAdvancedFilter
        showFilterChipBar
        pagination={{ pageSize: 50, pageSizeOptions: [20, 50, 100, 200] }}
        find={{ replace: true }}
        copyFormat="rich"
        copyHeaders
        printShortcut
        height={props.height ?? 620}
      />
    </div>
  );
}
