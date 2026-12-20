// 1.14.0 の AI エージェントの道具(/ai の useGridAgentTools / createGridAgentTools / registerGridAgentTools)と、ハンドルの getRowCounts /
// getRowKey / setCellValues、getExportData の rows / includeRowKeys の型。2.2.0 で足したハンドルの getCapabilities と、
// 道具のオプション allowColumnLayout / allowRowSelection / columnGroups・confirm の rowKeys の型。
import { useEffect, useRef } from 'react';
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid';
import type {
  GridCapabilities,
  GridCellValueMarked,
  GridCellValueSkipReason,
  GridColumn,
  GridColumnGroup,
  GridRowCounts,
  GridSetCellValuesOptions,
  GridSetCellValuesResult,
  SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid';
import { createGridAgentTools, registerGridAgentTools, useGridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai';
import type {
  GridAgentConfirmRequest,
  GridAgentToolDefinition,
  GridAgentToolOutput,
  GridAgentTools,
  UseGridAgentToolsOptions,
} from '@ishibashi0112/spreadsheet-grid/ai';
import { assertType, type Equal } from './expect.js';

type Row = { id: string; name: string; qty: number };
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '品名', width: 160, filterType: 'text' },
  { key: 'qty', title: '数量', width: 100, filterType: 'number', editor: { type: 'number', min: 0 } },
];
const columnGroups: GridColumnGroup[] = [{ key: 'stock', title: '在庫', children: ['qty'] }];

export function AgentGrid({ rows }: { rows: Row[] }) {
  const grid = useRef<SpreadsheetGridHandle<Row>>(null);
  // フックは useRef の ref をそのまま受け取れる(描画中に ref を関数へ渡さない = react-hooks/refs の lint にならない)
  const agent = useGridAgentTools({
    grid,
    columns,
    name: 'parts',
    description: '部品の表',
    columnHints: { qty: '個' },
    readRows: { maxRows: 100 },
    readSelection: true,
    editCells: { maxCells: 200 },
    // 2.2.0: 列の固定と並び・列のグループを名前で開閉
    allowColumnLayout: true,
    // 2.2.0: 行のチェックボックスを付け外しする道具
    allowRowSelection: true,
    columnGroups,
    confirm: async (request) => {
      assertType<Equal<typeof request, GridAgentConfirmRequest>>();
      // revert_changes のときは戻す行のキー
      const keys: readonly (string | number)[] | undefined = request.rowKeys;
      return request.edits.length < 10 && keys === undefined;
    },
    onToolCall: (call) => {
      assertType<Equal<typeof call.output, GridAgentToolOutput>>();
    },
  });
  assertType<Equal<typeof agent, GridAgentTools>>();
  useEffect(() => {
    const controller = new AbortController();
    void registerGridAgentTools(agent, { signal: controller.signal });
    return () => controller.abort();
  }, [agent]);
  return <SpreadsheetGrid ref={grid} rows={rows} columns={columns} rowKeyGetter={(row) => row.id} />;
}

export const hookOptions: UseGridAgentToolsOptions<Row> = { grid: () => null, columns };
// @ts-expect-error grid は必須
export const noGrid: UseGridAgentToolsOptions<Row> = { columns };
// @ts-expect-error allowColumnLayout は真偽
export const badLayout: UseGridAgentToolsOptions<Row> = { grid: () => null, columns, allowColumnLayout: 'yes' };
export const noLayout: UseGridAgentToolsOptions<Row> = {
  grid: () => null,
  columns,
  allowColumnLayout: undefined,
  allowRowSelection: undefined,
  columnGroups: undefined,
};
// @ts-expect-error allowRowSelection は真偽
export const badRowSelection: UseGridAgentToolsOptions<Row> = { grid: () => null, columns, allowRowSelection: 1 };
// @ts-expect-error editCells の上限は数
export const badLimit: UseGridAgentToolsOptions<Row> = { grid: () => null, columns, editCells: { maxCells: '10' } };

// 定義はサーバーで作れる(grid は無くてよい = 実行はブラウザ)
export const definitions: GridAgentToolDefinition[] = createGridAgentTools({ grid: () => null, columns }).definitions;

export const run = async (agent: GridAgentTools, signal: AbortSignal) => {
  const output = await agent.execute('parts_get_view', '{}', { signal });
  if (output.ok) {
    const value: unknown = output.rowCounts;
    return value;
  }
  const message: string = output.error;
  const registered: boolean = await registerGridAgentTools(agent, { signal });
  return [message, registered];
};

export const handleMethods = (handle: SpreadsheetGridHandle<Row>) => {
  const counts = handle.getRowCounts();
  assertType<Equal<typeof counts, GridRowCounts>>();
  const loading: boolean = counts.loading;
  const key = handle.getRowKey(0);
  assertType<Equal<typeof key, string | number | null>>();
  const result = handle.setCellValues([
    { rowKey: 'A-1', columnKey: 'qty', value: '12' },
    { rowKey: 3, columnKey: 'name', value: null },
  ]);
  assertType<Equal<typeof result, GridSetCellValuesResult>>();
  const reason: GridCellValueSkipReason | undefined = result.skipped[0]?.reason;
  const marked: GridCellValueMarked | undefined = result.marked[0];
  const saved: Promise<boolean> | undefined = result.saved;
  const options: GridSetCellValuesOptions = { dryRun: true };
  const preview = handle.setCellValues([{ rowKey: 'A-1', columnKey: 'qty', value: 3 }], options);
  handle.setCellValues([{ rowKey: 'A-1', columnKey: 'qty', value: 3 }], { dryRun: undefined });
  // @ts-expect-error dryRun は真偽
  handle.setCellValues([{ rowKey: 'A-1', columnKey: 'qty', value: 3 }], { dryRun: 'yes' });
  // @ts-expect-error columnKey は必須
  handle.setCellValues([{ rowKey: 'A-1', value: 1 }]);
  const data = handle.getExportData({ rows: { start: 10, count: 20 }, includeRowKeys: true });
  const unloaded: number | undefined = data.unloadedRows;
  // 2.2.0: 今の表で効いている機能
  const capabilities = handle.getCapabilities();
  assertType<Equal<typeof capabilities, GridCapabilities>>();
  const selection: false | 'single' | 'multiple' = capabilities.rowSelection;
  const conditions: 1 | 2 = capabilities.filterConditions;
  const paged: boolean = capabilities.pagination;
  // @ts-expect-error 結果は読むだけ(引数を取らない)
  handle.getCapabilities('pagination');
  return [reason, marked, saved, preview.written, loading, data.rowKeys, unloaded, selection, conditions, paged];
};