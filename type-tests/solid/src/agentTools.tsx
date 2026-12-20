// Solid 版の 1.14.0 の AI エージェントの道具の型。grid はハンドルを返す関数(signal の getter をそのまま渡せる)。
// 2.2.0 で足したハンドルの getCapabilities と、道具のオプション allowColumnLayout / allowRowSelection / columnGroups。
// 同じ版で足したハンドルの insertRows / deleteRows / getCellNotes / setCellNotes。
import { createSignal } from 'solid-js';
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid-solid';
import type {
  GridCapabilities,
  GridCellNote,
  GridColumn,
  GridColumnGroup,
  GridDeleteRowsResult,
  GridInsertRowsResult,
  GridRowCounts,
  GridSetCellNotesResult,
  GridSetCellValuesResult,
  SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid-solid';
import { createGridAgentTools, registerGridAgentTools } from '@ishibashi0112/spreadsheet-grid-solid/ai';
import type { GridAgentConfirmNote, GridAgentConfirmRequest, GridAgentTools } from '@ishibashi0112/spreadsheet-grid-solid/ai';
import { assertType, type Equal } from './expect.js';

type Row = { id: string; name: string; qty: number };
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '品名', width: 160, filterType: 'text' },
  { key: 'qty', title: '数量', width: 100, filterType: 'number' },
];
const columnGroups: GridColumnGroup[] = [{ key: 'stock', title: '在庫', children: ['qty'] }];

export function AgentGrid(props: { rows: Row[] }) {
  const [handle, setHandle] = createSignal<SpreadsheetGridHandle<Row>>();
  const agent = createGridAgentTools({
    grid: handle,
    columns,
    name: 'parts',
    readRows: true,
    editCells: true,
    allowColumnLayout: true,
    allowRowSelection: true,
    columnGroups,
    // 2.2.0: メモを書く・行を足す・行を消す道具
    editNotes: true,
    addRows: { maxRows: 10 },
    deleteRows: { maxRows: 5 },
    confirm: (request) => {
      assertType<Equal<typeof request, GridAgentConfirmRequest>>();
      const notes: GridAgentConfirmNote[] | undefined = request.notes;
      return notes === undefined || notes.every((note) => note.previous !== note.text);
    },
  });
  assertType<Equal<typeof agent, GridAgentTools>>();
  void registerGridAgentTools(agent, { signal: new AbortController().signal });
  // @ts-expect-error 列定義は必須
  createGridAgentTools({ grid: handle });
  // @ts-expect-error allowColumnLayout は真偽
  createGridAgentTools({ grid: handle, columns, allowColumnLayout: 1 });
  // @ts-expect-error allowRowSelection は真偽
  createGridAgentTools({ grid: handle, columns, allowRowSelection: 'yes' });
  // @ts-expect-error deleteRows の上限は数
  createGridAgentTools({ grid: handle, columns, deleteRows: { maxRows: '5' } });
  return <SpreadsheetGrid ref={setHandle} rows={props.rows} columns={columns} rowKeyGetter={(row) => row.id} />;
}

export const handleMethods = (handle: SpreadsheetGridHandle<Row>) => {
  const counts = handle.getRowCounts();
  assertType<Equal<typeof counts, GridRowCounts>>();
  const result = handle.setCellValues([{ rowKey: 'A-1', columnKey: 'qty', value: 3 }]);
  assertType<Equal<typeof result, GridSetCellValuesResult>>();
  const preview = handle.setCellValues([{ rowKey: 'A-1', columnKey: 'qty', value: 3 }], { dryRun: true });
  const loading: boolean = counts.loading;
  const capabilities = handle.getCapabilities();
  assertType<Equal<typeof capabilities, GridCapabilities>>();
  const selection: false | 'single' | 'multiple' = capabilities.rowSelection;
  return [handle.getRowKey(0), preview.marked, result.saved, loading, selection];
};

export const rowAndNoteMethods = (handle: SpreadsheetGridHandle<Row>) => {
  const inserted = handle.insertRows({ values: [{ name: 'ボルト' }], before: 'A-1' });
  assertType<Equal<typeof inserted, GridInsertRowsResult>>();
  const deleted = handle.deleteRows(['A-1']);
  assertType<Equal<typeof deleted, GridDeleteRowsResult<Row>>>();
  const notes = handle.getCellNotes();
  assertType<Equal<typeof notes, GridCellNote[]>>();
  const written = handle.setCellNotes([{ rowKey: 'A-1', columnKey: 'name', text: '' }], { dryRun: true });
  assertType<Equal<typeof written, GridSetCellNotesResult>>();
  // @ts-expect-error 行のキーの配列
  handle.deleteRows('A-1');
  const flags: boolean[] = [handle.getCapabilities().insertRows, handle.getCapabilities().cellNotes, handle.getCapabilities().editNotes];
  return [inserted.rowKeys, deleted.reason, written.skipped, flags];
};