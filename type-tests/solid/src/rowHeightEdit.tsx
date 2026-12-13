// 1.20.0 で足した行ごとの高さ(getRowHeight・列の wrapText)と行単位の編集(editMode・validateRow・onRowEditStart /
//   onRowEditStop・ハンドルの stopRowEdit)の Solid 版の型。React 版と同じ書き方が通り、間違いが型エラーになることを確かめます。
import { SpreadsheetGrid, createSpreadsheetGrid, rowEditFeature, rowHeightsFeature } from '@ishibashi0112/spreadsheet-grid-solid';
import type {
  GridColumn,
  GridRowEditParams,
  GridRowEditStopParams,
  GridRowHeightContext,
  GridRowValidationResult,
  SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid-solid';
import { assertType, type Equal } from './expect.js';

type Task = { id: number; title: string; note: string; start: string; end: string };

declare const flag: boolean;

let handle: SpreadsheetGridHandle<Task> | undefined;

const columns: GridColumn<Task>[] = [
  { key: 'title', title: '件名', width: 160 },
  { key: 'note', title: 'メモ', width: 240, wrapText: true },
];

const heightOf = (row: Task, ctx: GridRowHeightContext) => {
  assertType<Equal<typeof ctx.pinned, 'top' | 'bottom' | undefined>>();
  return ctx.pinned ? 48 : row.note.length > 40 ? 72 : null;
};

const validateRow = (row: Task): GridRowValidationResult => {
  if (!row.title) return { title: '件名は必須です' };
  return row.end < row.start ? '終わりの日は始まりの日より後にします' : undefined;
};

export const save = () => {
  const saved = handle?.stopRowEdit();
  assertType<Equal<typeof saved, boolean | undefined>>();
  handle?.stopRowEdit({ cancel: flag ? undefined : true });
  // @ts-expect-error cancel は boolean
  handle?.stopRowEdit({ cancel: 'yes' });
  return saved;
};

const onStop = (params: GridRowEditStopParams<Task>) => {
  assertType<Equal<typeof params.reason, 'save' | 'cancel'>>();
};
const onStart = (params: GridRowEditParams<Task>) => params.rowKey;

export const grid = () => (
  <SpreadsheetGrid<Task>
    rows={[]}
    onRowsChange={() => undefined}
    columns={columns}
    getRowHeight={heightOf}
    editMode={flag ? undefined : 'row'}
    validateRow={validateRow}
    onRowEditStart={onStart}
    onRowEditStop={onStop}
    ref={(h: SpreadsheetGridHandle<Task>) => (handle = h)}
  />
);
// @ts-expect-error editMode は 'cell' | 'row'
export const badMode = () => <SpreadsheetGrid<Task> rows={[]} columns={columns} editMode="form" />;
// @ts-expect-error validateRow の欄の値は文字
export const badValidate = () => <SpreadsheetGrid<Task> rows={[]} columns={columns} validateRow={() => ({ title: 1 })} />;

export const LiteGrid = createSpreadsheetGrid({ features: { rowHeights: rowHeightsFeature, rowEdit: rowEditFeature } });
export const lite = (rows: Task[]) => <LiteGrid rows={rows} columns={columns} getRowHeight={heightOf} editMode="row" validateRow={validateRow} />;