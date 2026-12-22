// 追加(2.6.0): カスタムした表を AI に見せる(列の ai・道具の actions・getRow・findAiGaps)の型。
import {
  type GridAiReadValue,
  type GridAiSchema,
  type GridCellValueSkipReason,
  type GridColumn,
  type GridColumnAi,
  type GridColumnAiFilter,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid-solid';
import {
  createGridAgentTools,
  type GridAgentAction,
  type GridAgentActionContext,
  type GridAgentConfirmRequest,
} from '@ishibashi0112/spreadsheet-grid-solid/ai';
import { findAiGaps, type FindAiGapsOptions, type GridAiGap } from '@ishibashi0112/spreadsheet-grid-solid/testing';
import { assertType, type Equal } from './expect.js';

type Row = { id: string; amount: number; owner: { name: string } };
type Range = { min: number; max: number };

const schema: GridAiSchema = { type: 'object', properties: { min: { type: 'number' }, max: { type: 'number' } } };
const filter: GridColumnAiFilter = { schema, description: undefined, parse: (value: Range) => [value.min, value.max] };
const ai: GridColumnAi<Row> = { hint: '担当者', read: (row) => row.owner.name, filter: undefined };

export const columns: GridColumn<Row>[] = [
  { key: 'owner', width: 100, ai },
  { key: 'amount', width: 100, filterType: 'custom', filterFn: () => true, ai: { read: (row) => [row.amount, '円'], filter } },
  // @ts-expect-error read はオブジェクトを返せない
  { key: 'owner', width: 100, ai: { read: (row) => row.owner } },
  // @ts-expect-error filter の schema は必須
  { key: 'amount', width: 100, ai: { filter: { description: '金額' } } },
];

const approve: GridAgentAction<Row> = {
  name: 'approve',
  title: '承認する',
  description: '注文を承認する',
  target: undefined,
  maxRows: 10,
  available: (row) => row.amount > 0 || '金額がありません',
  input: schema,
  run: async (context) => {
    assertType<Equal<typeof context, GridAgentActionContext<Row>>>();
    return context.rows.map((row) => row.owner.name);
  },
};

export const tools = (handle: SpreadsheetGridHandle<Row>, container: HTMLElement) => {
  const agent = createGridAgentTools<Row>({
    grid: () => handle,
    columns,
    readRows: true,
    actions: [approve, { ...approve, name: 'export', target: 'table', readOnly: true, confirm: false }],
    confirm: (request: GridAgentConfirmRequest) => request.action?.name !== 'approve',
  });
  createGridAgentTools<Row>({
    grid: () => handle,
    columns,
    // @ts-expect-error description は必須
    actions: [{ name: 'approve', title: '承認する', run: () => undefined }],
  });
  // @ts-expect-error target は 'rows' か 'table'
  const wrong: GridAgentAction<Row> = { ...approve, target: 'cells' };
  const options: FindAiGapsOptions = { ignoreColumns: ['memo'] };
  const gaps: Promise<GridAiGap[]> = findAiGaps(container, agent, options);
  // @ts-expect-error 列のキーの配列
  void findAiGaps(container, agent, { ignoreColumns: 'memo' });
  return [gaps, wrong];
};

export const handleMethods = (handle: SpreadsheetGridHandle<Row>) => {
  const row = handle.getRow('A-1');
  assertType<Equal<typeof row, Row | null>>();
  const reason: GridCellValueSkipReason = 'noTextForm';
  const value: GridAiReadValue = ['a', 1, null];
  return [row, reason, value];
};