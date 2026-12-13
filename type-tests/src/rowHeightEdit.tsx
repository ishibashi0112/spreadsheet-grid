// 1.20.0 で足した行ごとの高さ(getRowHeight・列の wrapText)と行単位の編集(editMode・validateRow・onRowEditStart /
//   onRowEditStop・ハンドルの stopRowEdit)、/lite の rowHeightsFeature / rowEditFeature の型。正しい書き方が通り、間違いが
//   型エラーになることを確かめます(`exactOptionalPropertyTypes` でも)。
import { useRef } from 'react';
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid';
import { createSpreadsheetGrid, rowEditFeature, rowHeightsFeature, standardFeatures, type GridFeature } from '@ishibashi0112/spreadsheet-grid/lite';
import type {
  GridColumn,
  GridEditMode,
  GridRowEditParams,
  GridRowEditStopParams,
  GridRowHeightContext,
  GridRowKey,
  GridRowValidationResult,
  GridStopRowEditOptions,
  SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid';
import { assertType, type Equal } from './expect.js';

type Task = { id: number; title: string; note: string; start: string; end: string };

declare const flag: boolean;

assertType<Equal<typeof rowHeightsFeature, GridFeature<'rowHeights'>>>();
assertType<Equal<typeof rowEditFeature, GridFeature<'rowEdit'>>>();
assertType<Equal<GridEditMode, 'cell' | 'row'>>();

const columns: GridColumn<Task>[] = [
  { key: 'title', title: '件名', width: 160 },
  { key: 'note', title: 'メモ', width: 240, wrapText: true },
  { key: 'start', title: '始まり', width: 120, wrapText: flag ? undefined : false },
];

// 部品の外で作る(描くたびに新しい関数だと全部の行の高さを読み直す)
const heightOf = (row: Task, ctx: GridRowHeightContext) => {
  assertType<Equal<typeof ctx.rowIndex, number>>();
  assertType<Equal<typeof ctx.rowKey, GridRowKey>>();
  assertType<Equal<typeof ctx.pinned, 'top' | 'bottom' | undefined>>();
  if (ctx.pinned === 'top') return 48;
  return row.note.length > 40 ? 72 : undefined; // undefined / null は rowHeight
};

const validateRow = (row: Task): GridRowValidationResult => {
  if (!row.title) return { title: '件名は必須です' };
  if (row.end < row.start) return '終わりの日は始まりの日より後にします';
  return null;
};

export function useRowEdit() {
  const ref = useRef<SpreadsheetGridHandle<Task>>(null);
  const save = () => {
    const saved = ref.current?.stopRowEdit();
    assertType<Equal<typeof saved, boolean | undefined>>();
    const options: GridStopRowEditOptions = { cancel: flag ? undefined : true };
    ref.current?.stopRowEdit(options);
    ref.current?.stopRowEdit({});
    // @ts-expect-error cancel は boolean
    ref.current?.stopRowEdit({ cancel: 'yes' });
    return saved;
  };
  const onStart = (params: GridRowEditParams<Task>) => {
    assertType<Equal<typeof params.row, Task>>();
    assertType<Equal<typeof params.rowIndex, number>>();
  };
  const onStop = (params: GridRowEditStopParams<Task>) => {
    assertType<Equal<typeof params.reason, 'save' | 'cancel'>>();
    assertType<Equal<typeof params.changed, boolean>>();
  };
  const grid = (
    <SpreadsheetGrid<Task>
      ref={ref}
      rows={[]}
      onRowsChange={() => undefined}
      columns={columns}
      getRowHeight={heightOf}
      editMode={flag ? undefined : 'row'}
      validateRow={validateRow}
      onRowEditStart={onStart}
      onRowEditStop={onStop}
    />
  );
  // 欄のエラーの値は空でもよい(通る)
  const fieldErrors = <SpreadsheetGrid<Task> rows={[]} columns={columns} validateRow={(row) => ({ title: row.title ? null : '必須', note: undefined })} />;
  return { grid, fieldErrors, save };
}

// @ts-expect-error editMode は 'cell' | 'row'
export const badMode = <SpreadsheetGrid<Task> rows={[]} columns={columns} editMode="form" />;
// @ts-expect-error getRowHeight は数を返す
export const badHeight = <SpreadsheetGrid<Task> rows={[]} columns={columns} getRowHeight={() => '40px'} />;
// @ts-expect-error validateRow の欄の値は文字
export const badValidate = <SpreadsheetGrid<Task> rows={[]} columns={columns} validateRow={() => ({ title: 1 })} />;
// @ts-expect-error wrapText は boolean
export const badWrap: GridColumn<Task> = { key: 'note', title: 'メモ', wrapText: 'yes' };

// /lite の機能の部品
const LiteGrid = createSpreadsheetGrid({ features: { ...standardFeatures, rowHeights: rowHeightsFeature, rowEdit: rowEditFeature } });
export const lite = <LiteGrid rows={[] as Task[]} columns={columns} getRowHeight={heightOf} editMode="row" validateRow={validateRow} />;
// @ts-expect-error 違うキーへは入れられない
export const badLite = createSpreadsheetGrid({ features: { rowHeights: rowEditFeature } });