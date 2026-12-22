// 追加(2.6.0 / カスタムした表も AI が扱えるように): 自前の描き方・自前の絞り込み・自前の操作を付けた表を、AI エージェントの道具が
//   どう読み、どう操作するかを本物のグリッドで確かめます。列の ai(hint / read / filter)・道具の actions・黙って壊れたり
//   抜けたりしていた所(オブジェクトの値への書き込み・[object Object]・エクスポートに出ない列)・/testing の findAiGaps。
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { createRef, useEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import * as z from 'zod';

import { SpreadsheetGrid } from '../SpreadsheetGrid';
import {
  createGridAgentTools,
  createGridAskRequest,
  describeGridAskView,
  readGridAskAnswer,
  useGridAgentTools,
  type GridAgentAction,
  type GridAgentConfirmRequest,
  type GridAgentTools,
  type GridAgentToolsOptions,
} from '../ai';
import { findAiGaps, installJsdomLayoutStubs } from '../testing';
import type { GridColumn, GridState, SpreadsheetGridHandle } from '../model/gridTypes';

beforeAll(() => {
  installJsdomLayoutStubs({ width: 2400, height: 600 });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type Person = { id: string; name: string };
type Row = { id: string; title: string; amount: number; due: string; owner: Person; status: string; tags: string[]; secret: string };
const PEOPLE: Person[] = [1, 2, 3].map((n) => ({ id: `u${n}`, name: `担当${n}` }));
const STATUS: Record<string, string> = { w: '承認待ち', a: '承認済み' };
type AmountRange = { min: number | null; max: number | null };
const AmountRangeSchema = z.object({ min: z.number().nullable(), max: z.number().nullable() });
const customValue = <V,>(filter: unknown) => (filter as { value: V }).value;

const plainColumns: GridColumn<Row>[] = [
  { key: 'title', title: '件名', width: 100, filterType: 'text' },
  {
    key: 'amount',
    title: '金額', width: 100,
    valueFormatter: ({ value }) => `¥${Number(value).toLocaleString('ja-JP')}`,
    filterType: 'custom',
    filterFn: (row, filter) => {
      const { min, max } = customValue<AmountRange>(filter);
      return row.amount >= (min ?? 0) && row.amount <= (max ?? Infinity);
    },
    filterValueFormatter: (value) => `¥${(value as AmountRange).min ?? 0} 以上`,
  },
  {
    key: 'due',
    title: '期限', width: 100,
    filterType: 'custom',
    filterFn: (row, filter) => row.due < customValue<string>(filter),
    filterValueFormatter: (value) => `${String(value)} より前`,
  },
  // 値がオブジェクトで、文字から作る方法を書いていない列。
  { key: 'owner', title: '担当', width: 100, renderCell: ({ row }) => <b>{row.owner.name}</b> },
  // 値は記号で、画面には言葉を出す列。
  { key: 'status', title: '状態', width: 100, renderCell: ({ row }) => <i>{STATUS[row.status]}</i> },
  { key: 'tags', title: 'タグ', width: 100, editable: false, renderCell: ({ row }) => row.tags.join(' / ') },
  { key: 'secret', title: '社外秘', width: 100, exportable: false },
];
const withAi = (extra: Record<string, GridColumn<Row>['ai']>): GridColumn<Row>[] =>
  plainColumns.map((column) => (extra[column.key] ? { ...column, ai: extra[column.key] } : column));
const aiColumns = withAi({
  amount: {
    filter: {
      description: 'Amount range in yen; null means no limit on that side.',
      schema: AmountRangeSchema,
      parse: (value: AmountRange) => {
        if (value.min !== null && value.max !== null && value.min > value.max) {
          throw new Error('min must not be larger than max');
        }
        return value;
      },
    },
  },
  owner: { read: (row) => row.owner.name },
  status: { hint: 'w = waiting, a = approved', read: (row) => STATUS[row.status] },
  tags: { read: (row) => row.tags },
});

const initialRows: Row[] = [1, 2, 3].map((n) => ({
  id: `R${n}`,
  title: `申請${n}`,
  amount: n * 100000,
  due: `2026-12-2${n}`,
  owner: PEOPLE[n - 1] as Person,
  status: n === 2 ? 'a' : 'w',
  tags: ['急ぎ', '出張'],
  secret: `s${n}`,
}));

let currentRows: Row[] = [];
let setCurrentRows: (update: (rows: Row[]) => Row[]) => void = () => {};
function Harness({ gridRef, columns }: { gridRef: RefObject<SpreadsheetGridHandle<Row> | null>; columns: GridColumn<Row>[] }) {
  const [rows, setRows] = useState(initialRows);
  useEffect(() => {
    currentRows = rows;
    setCurrentRows = setRows;
  }, [rows]);
  return (
    <SpreadsheetGrid
      ref={gridRef}
      columns={columns}
      rows={rows}
      onRowsChange={setRows}
      rowKeyGetter={(row) => row.id}
      enableColumnFilter
      enableGlobalFilter
    />
  );
}

type Output = { ok: boolean; error?: string } & Record<string, unknown>;
const setup = (columns: GridColumn<Row>[], extra?: Partial<GridAgentToolsOptions<Row>>) => {
  const grid = createRef<SpreadsheetGridHandle<Row>>();
  const view = render(<Harness gridRef={grid} columns={columns} />);
  const agent = createGridAgentTools<Row>({ grid, columns, readRows: true, readSelection: true, editCells: true, ...extra });
  const call = async (name: string, input: unknown = {}, signal?: AbortSignal): Promise<Output> => {
    let output: unknown;
    await act(async () => {
      output = await agent.execute(`grid_${name}`, input, signal ? { signal } : undefined);
    });
    return output as Output;
  };
  const setView = (input: object) =>
    call('set_view', { mode: 'refine', filters: [], sort: null, search: null, hide: [], show: [], customFilters: [], ...input });
  const setCustom = (key: string, value: unknown) =>
    act(async () => {
      const { filters } = grid.current!.getState();
      grid.current!.applyState({
        filters: { ...filters, columnFilters: { ...filters.columnFilters, [key]: { kind: 'custom', value } } },
      });
    });
  return { grid, agent, call, setView, setCustom, container: view.container };
};
const definitionOf = (agent: GridAgentTools, name: string) => agent.definitions.find((tool) => tool.name === `grid_${name}`)!;

describe('何も書かない列(黙って壊れない・黙って抜けない)', () => {
  it('オブジェクトの値のセルは文字で上書きせず、書けなかった理由を返す', async () => {
    const { call } = setup(plainColumns);
    const output = await call('set_cells', {
      edits: [
        { rowKey: 'R1', column: 'owner', value: '担当2' },
        { rowKey: 'R1', column: 'title', value: '直した件名' },
      ],
    });
    expect(output).toMatchObject({ written: 1, skipped: [{ rowKey: 'R1', column: 'owner', reason: 'noTextForm' }] });
    expect(currentRows[0]).toMatchObject({ title: '直した件名', owner: { id: 'u1', name: '担当1' } });
  });

  it('文字から作る方法を書いた列(parseClipboardValue / setValue)と、空にする書き込みは今までどおり', async () => {
    const byName = (text: string) => PEOPLE.find((person) => person.name === text);
    const columns: GridColumn<Row>[] = [
      { key: 'owner', title: '担当', width: 100, parseClipboardValue: (text) => byName(text) ?? text },
      {
        key: 'owner2',
        title: '担当 2', width: 100,
        getValue: (row) => row.owner,
        setValue: (row, value) => ({ ...row, owner: byName(String(value)) ?? row.owner }),
      },
    ];
    const { call } = setup(columns);
    const output = await call('set_cells', {
      edits: [
        { rowKey: 'R1', column: 'owner', value: '担当3' },
        { rowKey: 'R2', column: 'owner', value: 'いない人' },
        { rowKey: 'R3', column: 'owner2', value: '担当1' },
      ],
    });
    expect(output).toMatchObject({ written: 2, skipped: [{ rowKey: 'R2', reason: 'noTextForm' }] });
    expect(currentRows.map((row) => row.owner.name)).toEqual(['担当3', '担当2', '担当1']);
  });

  it('読めないセルは空にして unreadable、エクスポートに出ない列は notReadable で知らせる', async () => {
    const { call } = setup(plainColumns);
    const output = await call('read_rows', { start: 0, count: 1, columns: null });
    expect(output.columns).toEqual(['title', 'amount', 'due', 'owner', 'status', 'tags']);
    expect(output.rows).toMatchObject([{ key: 'R1', cells: ['申請1', '100000', '2026-12-21', '', 'w', expect.any(String)] }]);
    expect(output.unreadable).toMatchObject({ columns: ['owner'] });
    expect(output.notReadable).toMatchObject({ columns: ['secret'] });
    // 頼まれた列だけを知らせる。
    const asked = await call('read_rows', { start: 0, count: 1, columns: ['title'] });
    expect(asked).not.toHaveProperty('unreadable');
    expect(asked).not.toHaveProperty('notReadable');
  });

  it('値がオブジェクトの列でも、valueFormatter があれば画面と同じ文字を読む', async () => {
    const columns: GridColumn<Row>[] = [
      { key: 'owner', title: '担当', width: 100, valueFormatter: ({ value }) => (value as unknown as Person).name },
    ];
    const output = await setup(columns).call('read_rows', { start: 0, count: 2, columns: null });
    expect(output.rows).toMatchObject([{ cells: ['担当1'] }, { cells: ['担当2'] }]);
    expect(output).not.toHaveProperty('unreadable');
  });

  it('選択を読むときも同じ(範囲の列だけ知らせる)', async () => {
    const { call, grid } = setup(plainColumns);
    await act(async () => grid.current!.selectRange({ start: { row: 0, col: 3 }, end: { row: 1, col: 6 } }));
    const output = await call('read_selection', { range: null });
    expect(output.columns).toEqual(['owner', 'status', 'tags']);
    expect(output).toMatchObject({ unreadable: { columns: ['owner'] }, notReadable: { columns: ['secret'] } });
    await act(async () => grid.current!.selectRange({ start: { row: 0, col: 0 }, end: { row: 1, col: 1 } }));
    const text = await call('read_selection', { range: null });
    expect(text).not.toHaveProperty('unreadable');
    expect(text).not.toHaveProperty('notReadable');
  });

  it('自前の絞り込みは AI には変えられないと伝え、かかっている条件は画面と同じ文字で伝える', async () => {
    const { call, setView, setCustom } = setup(plainColumns);
    await setCustom('due', '2026-12-23');
    const view = await call('get_view');
    expect((view.columns as string[]).find((line) => line.startsWith('- due'))).toContain('only the user can set it');
    expect(view.otherConditions).toMatchObject({ filters: 1, columns: [{ column: 'due', text: expect.stringContaining('2026-12-23 より前') }] });
    // すべて入れ替えても残り、残したことを返す。
    const replaced = await setView({ mode: 'replace', sort: [] });
    expect(replaced.rowCounts).toMatchObject({ shown: 2 });
    expect(JSON.stringify(replaced.kept)).toContain('2026-12-23 より前');
  });

  it('人の貼り付けは今までどおり書き、開発時に列ごとに 1 回だけ知らせる', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { grid, container } = setup([{ key: 'title', title: '件名', width: 100 }, { key: 'owner', title: '担当', width: 100 }]);
    const shell = container.querySelector('.ssg-shell') as HTMLElement;
    for (const row of [0, 1]) {
      await act(async () => grid.current!.setActiveCell({ row, col: 1 }));
      await act(async () => {
        fireEvent.paste(shell, { clipboardData: { getData: () => '貼った文字' } });
      });
    }
    expect(currentRows.map((row) => row.owner)).toEqual(['貼った文字', '貼った文字', PEOPLE[2]]);
    expect(warn.mock.calls.filter(([text]) => String(text).includes('parseClipboardValue'))).toHaveLength(1);
  });
});

describe('列の ai', () => {
  it('read: 画面に見えているものを読む(配列も・エクスポートに出ない列も)。hint は列の説明に出る', async () => {
    const columns = aiColumns.map((column) => (column.key === 'secret' ? { ...column, ai: { read: () => '伏せ字' } } : column));
    const { call, grid } = setup(columns);
    const output = await call('read_rows', { start: 0, count: 2, columns: ['owner', 'status', 'tags', 'secret'] });
    expect(output).toMatchObject({
      columns: ['owner', 'status', 'tags', 'secret'],
      rows: [
        { key: 'R1', cells: ['担当1', '承認待ち', ['急ぎ', '出張'], '伏せ字'] },
        { key: 'R2', cells: ['担当2', '承認済み', ['急ぎ', '出張'], '伏せ字'] },
      ],
    });
    expect(output).not.toHaveProperty('unreadable');
    expect(output).not.toHaveProperty('notReadable');
    const view = await call('get_view');
    expect((view.columns as string[]).find((line) => line.startsWith('- status'))).toContain('w = waiting');
    expect(JSON.stringify(view.editableColumns)).toContain("in the app's own words");
    await act(async () => grid.current!.selectRange({ start: { row: 1, col: 4 }, end: { row: 1, col: 6 } }));
    expect(await call('read_selection', { range: null })).toMatchObject({
      columns: ['status', 'tags', 'secret'],
      rows: [{ key: 'R2', cells: ['承認済み', ['急ぎ', '出張'], '伏せ字'] }],
    });
  });

  it('検索は値の文字を照らすので、ai.read のある表で検索を掛けた結果には、0 件を「無い」と読まないための知らせを添える', async () => {
    const search = (text: string | null) => ({ mode: 'refine', filters: [], sort: null, search: text, hide: [], show: [], customFilters: [] });
    const { call } = setup(aiColumns);
    // 画面と read_rows では「承認済み」、値は 'a'。
    const output = await call('set_view', search('承認済み'));
    expect(output).toMatchObject({ ok: true, rowCounts: { shown: 0, total: 3 }, searchNote: { columns: ['owner', 'status', 'tags'] } });
    expect((output.searchNote as { note: string }).note).toContain('grid_read_rows');
    expect(await call('set_view', search(''))).not.toHaveProperty('searchNote');
    cleanup();
    expect(await setup(plainColumns).call('set_view', search('申請1'))).not.toHaveProperty('searchNote');
  });

  it('read が投げたセルは空にして unreadable に入れる(ほかのセルは読める)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const columns = withAi({
      status: {
        read: (row) => {
          if (row.id === 'R1') {
            throw new Error('no');
          }
          return STATUS[row.status];
        },
      },
    });
    const output = await setup(columns).call('read_rows', { start: 0, count: 2, columns: ['status'] });
    expect(output).toMatchObject({ rows: [{ cells: [''] }, { cells: ['承認済み'] }], unreadable: { columns: ['status'] } });
  });

  it('filter: set_view の customFilters でかけて、直して、外せる', async () => {
    const { agent, call, setView, grid } = setup(aiColumns);
    const schema = definitionOf(agent, 'set_view').inputSchema as { properties: { customFilters: unknown }; required: string[] };
    expect(schema.required).toContain('customFilters');
    expect(JSON.stringify(schema.properties.customFilters)).toContain('"enum":["amount"]');

    const set = await setView({ customFilters: [{ column: 'amount', value: { min: 200000, max: null } }] });
    expect(set).toMatchObject({ ok: true, rowCounts: { shown: 2 } });
    expect(grid.current!.getState().filters.columnFilters.amount).toEqual({ kind: 'custom', value: { min: 200000, max: null } });
    expect((await call('get_view')).view).toMatchObject({ customFilters: [{ column: 'amount' }] });

    // 形が違う・parse が断った値は、条件を変えずに理由を返す。
    const wrongType = await setView({ customFilters: [{ column: 'amount', value: { min: '20万', max: null } }] });
    expect(JSON.stringify(wrongType)).toMatch(/min/u);
    const refused = await setView({ customFilters: [{ column: 'amount', value: { min: 5, max: 1 } }] });
    expect(JSON.stringify(refused)).toContain('min must not be larger than max');
    expect(customValue<AmountRange>(grid.current!.getState().filters.columnFilters.amount!)).toEqual({ min: 200000, max: null });

    expect(await setView({ customFilters: [{ column: 'amount', value: null }] })).toMatchObject({ ok: true, rowCounts: { shown: 3 } });
  });

  it('ことばの絞り込み(GridAskBar の頼みと答え)でも使える', () => {
    const state: GridState = { version: 1, filters: { globalText: '', columnFilters: {} }, sort: [], columnWidths: {} };
    const request = createGridAskRequest('20 万円以上', state, { columns: aiColumns });
    expect(JSON.stringify(request.schema)).toContain('customFilters');
    expect(request.prompt).toContain('Amount range in yen');
    const answer = {
      mode: 'refine',
      filters: [],
      customFilters: [{ column: 'amount', value: JSON.stringify({ min: 200000, max: null }) }],
      sort: null,
      search: null,
      hide: [],
      show: [],
      unsupported: [],
    };
    const result = readGridAskAnswer(answer, state, { columns: aiColumns });
    expect(result).toMatchObject({
      ok: true,
      state: { filters: { columnFilters: { amount: { kind: 'custom', value: { min: 200000, max: null } } } } },
    });
    const items = describeGridAskView((result as { state: GridState }).state, { columns: aiColumns });
    expect(items.map((item) => item.text).join()).toContain('¥200000 以上');
  });
});

const approve = (extra?: Partial<GridAgentAction<Row>>): GridAgentAction<Row> => ({
  name: 'approve',
  title: '承認する',
  description: 'Approve requests that are waiting.',
  available: (row) => row.status === 'w' || 'もう承認済みです',
  input: z.object({ comment: z.string().nullable() }),
  run: ({ rowKeys, input }) => {
    setCurrentRows((rows) => rows.map((row) => (rowKeys.includes(row.id) ? { ...row, status: 'a' } : row)));
    return { comment: (input as { comment: string | null }).comment };
  },
  ...extra,
});

describe('アプリの操作(actions)', () => {
  it('できる行だけに、確認してから行い、できない行と見つからない行は理由つきで返す', async () => {
    const asked: GridAgentConfirmRequest[] = [];
    const confirm = (request: GridAgentConfirmRequest) => {
      asked.push(request);
      return true;
    };
    const { agent, call } = setup(aiColumns, { actions: [approve()], confirm });
    const tool = agent.tools.find((item) => item.name === 'grid_approve')!;
    expect(tool).toMatchObject({ title: '承認する', annotations: { readOnlyHint: false, consequentialHint: true } });
    expect(tool.description).toContain('Approve requests that are waiting');

    const rows = (await call('read_rows', { start: 0, count: 3, columns: ['title'] })).rows;
    expect(rows).toMatchObject([{ actions: ['approve'] }, { actions: [] }, { actions: ['approve'] }]);

    const output = await call('approve', { rowKeys: ['R1', 'R2', 'R9', 'R1'], input: { comment: 'ok' } });
    expect(output).toMatchObject({
      ok: true,
      done: 1,
      skipped: [{ rowKey: 'R2', reason: 'もう承認済みです' }],
      notFound: ['R9'],
      result: { comment: 'ok' },
    });
    expect(currentRows.map((row) => row.status)).toEqual(['a', 'a', 'w']);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({
      tool: 'grid_approve',
      summary: '1 行に「承認する」を行います',
      rowKeys: ['R1'],
      rows: [{ title: '申請1', status: '承認待ち' }],
      action: { name: 'approve', title: '承認する', input: { comment: 'ok' } },
    });
  });

  it('confirm が無ければ行わない。断られても・形が違っても・多すぎても何もしない', async () => {
    const run = vi.fn();
    const input = { rowKeys: ['R1'], input: { comment: null } };
    const noConfirm = setup(aiColumns, { actions: [approve({ run })] });
    expect(await noConfirm.call('approve', input)).toMatchObject({ ok: false, error: expect.stringContaining('Nothing was done') });
    cleanup();

    const declined = setup(aiColumns, { actions: [approve({ run, maxRows: 1 })], confirm: () => false });
    expect((await declined.call('approve', input)).error).toContain('declined');
    expect((await declined.call('approve', { rowKeys: ['R1'], input: {} })).error).toContain('input.comment');
    expect((await declined.call('approve', { rowKeys: ['R1', 'R3'], input: { comment: null } })).error).toContain('Up to 1');
    expect((await declined.call('approve', { rowKeys: [], input: { comment: null } })).error).toContain('Give rowKeys');
    expect(run).not.toHaveBeenCalled();
  });

  it('何も変えない操作と confirm: false の操作は聞かずに行う。表全体の操作は行のキーを取らない', async () => {
    const confirm = vi.fn(() => true);
    const { agent, call } = setup(aiColumns, {
      confirm,
      actions: [
        { name: 'history', title: '履歴', description: 'Read the history.', readOnly: true, run: ({ rows }) => rows.map((row) => row.title) },
        { name: 'recalculate', title: '計算し直す', description: 'Recalculate.', target: 'table', confirm: false, run: ({ rows }) => rows.length },
      ],
    });
    expect(await call('history', { rowKeys: ['R3', 'R1'] })).toMatchObject({ ok: true, done: 2, result: ['申請3', '申請1'] });
    expect(await call('recalculate')).toMatchObject({ ok: true, result: 0 });
    expect(definitionOf(agent, 'recalculate').inputSchema).toMatchObject({ properties: {} });
    expect(confirm).not.toHaveBeenCalled();
  });

  it('件数は、操作で行の数が変わったときだけ返す(変わらない件数を「操作の対象の件数」と読ませない)', async () => {
    const { call } = setup(aiColumns, {
      confirm: () => true,
      actions: [
        { name: 'send', title: '送る', description: 'Send.', target: 'table', run: () => {} },
        {
          name: 'archive',
          title: 'しまう',
          description: 'Archive.',
          run: ({ rowKeys }) => flushSync(() => setCurrentRows((rows) => rows.filter((row) => !rowKeys.includes(row.id)))),
        },
      ],
    });
    expect(await call('send')).toEqual({ ok: true });
    expect(await call('archive', { rowKeys: ['R2'] })).toMatchObject({ ok: true, done: 1, rowCounts: { shown: 2, total: 2 } });
  });

  it('聞いている間に行が変わったら行わない', async () => {
    const run = vi.fn();
    const { call } = setup(aiColumns, {
      actions: [approve({ run })],
      confirm: async () => {
        flushSync(() => setCurrentRows((rows) => rows.map((row) => (row.id === 'R1' ? { ...row, amount: 1 } : row))));
        await Promise.resolve();
        return true;
      },
    });
    expect((await call('approve', { rowKeys: ['R1'], input: { comment: null } })).error).toContain('The rows changed');
    expect(run).not.toHaveBeenCalled();
  });

  it('列の値に出ない所が聞いている間に変わっても行わない(ai.read で見せた文字も比べる)', async () => {
    const run = vi.fn();
    // 値は空で、中身は ai.read だけが伝える列。
    const columns: GridColumn<Row>[] = [
      { key: 'title', title: '件名', width: 100 },
      { key: 'badge', title: '印', width: 100, getValue: () => '', renderCell: ({ row }) => STATUS[row.status], ai: { read: (row) => STATUS[row.status] } },
    ];
    const { call } = setup(columns, {
      actions: [approve({ run })],
      confirm: () => {
        flushSync(() => setCurrentRows((rows) => rows.map((row) => (row.id === 'R1' ? { ...row, status: 'x' } : row))));
        return true;
      },
    });
    expect((await call('approve', { rowKeys: ['R1'], input: { comment: null } })).error).toContain('The rows changed');
    expect(run).not.toHaveBeenCalled();
  });

  it('z.toJSONSchema の結果($schema 付き)をそのまま渡しても、道具の形の途中に $schema を置かない', () => {
    const { agent } = setup(aiColumns, { actions: [approve({ input: z.toJSONSchema(z.object({ comment: z.string() })) })] });
    const schema = definitionOf(agent, 'approve').inputSchema;
    expect(JSON.stringify(schema)).not.toContain('$schema');
    expect(schema).toMatchObject({ properties: { input: { properties: { comment: { type: 'string' } } } } });
  });

  it('失敗・止めた・JSON にできない戻り値', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const controller = new AbortController();
    const base = { description: 'x', target: 'table' as const, confirm: false };
    const { call } = setup(aiColumns, {
      actions: [
        { ...base, name: 'fail', title: '失敗', run: () => Promise.reject(new Error('サーバーが断りました')) },
        { ...base, name: 'hang', title: '終わらない', run: () => (queueMicrotask(() => controller.abort()), new Promise(() => {})) },
        { ...base, name: 'big', title: '大きい数', run: () => 1n },
      ],
    });
    expect((await call('fail')).error).toContain('サーバーが断りました');
    expect((await call('hang', {}, controller.signal)).error).toContain('Stopped while the action was running');
    const big = await call('big');
    expect(big).toMatchObject({ ok: true, resultNote: expect.any(String) });
    expect(big).not.toHaveProperty('result');
  });

  it('使えない名前・ほかの道具と同じ名前は、作るときに投げる', () => {
    const make = (name: string) => () =>
      createGridAgentTools<Row>({ grid: { current: null }, columns: aiColumns, readRows: true, actions: [approve({ name })] });
    expect(make('承認')).toThrow(/action name/u);
    expect(make('read_rows')).toThrow(/action name/u);
    expect(make('approve')).not.toThrow();
  });

  it('useGridAgentTools: その場で書いた actions でも道具を作り直さず、実行は最新の関数で行う', async () => {
    const seen: GridAgentTools[] = [];
    const ran: number[] = [];
    let rerender: (count: number) => void = () => {};
    function App() {
      const grid = useRef<SpreadsheetGridHandle<Row>>(null);
      const [count, setCount] = useState(0);
      const agent = useGridAgentTools<Row>({
        grid,
        columns: aiColumns,
        actions: [
          approve({
            title: count === 2 ? '承認' : '承認する',
            input: z.object({ comment: z.string().max(3) }),
            confirm: false,
            available: () => count > 0 || 'まだ',
            run: () => void ran.push(count),
          }),
        ],
      });
      useEffect(() => {
        rerender = setCount;
        seen.push(agent);
      }, [agent]);
      return <SpreadsheetGrid ref={grid} columns={aiColumns} rows={initialRows} rowKeyGetter={(row) => row.id} />;
    }
    render(<App />);
    const first = seen[0]!;
    const call = async (comment: string) => {
      let output: unknown;
      await act(async () => {
        output = await first.execute('grid_approve', { rowKeys: ['R1'], input: { comment } });
      });
      return output;
    };
    expect(await call('ok')).toMatchObject({ done: 0, skipped: [{ reason: 'まだ' }] });
    act(() => rerender(1));
    expect(seen.at(-1)).toBe(first);
    expect(await call('ok')).toMatchObject({ done: 1 });
    expect(await call('長すぎる')).toMatchObject({ ok: false, error: expect.stringContaining('input.comment') });
    act(() => rerender(2));
    expect(seen.at(-1)).not.toBe(first);
    expect(ran).toEqual([1]);
  });
});

describe('findAiGaps(画面と AI の見え方の検査)', () => {
  const button: GridColumn<Row> = {
    key: 'op',
    title: '操作', width: 100,
    getValue: () => '',
    editable: false,
    renderCell: () => <button type="button">承認する</button>,
  };
  const gapsOf = async (columns: GridColumn<Row>[], extra?: Partial<GridAgentToolsOptions<Row>>, options?: Parameters<typeof findAiGaps>[2]) => {
    const { container, agent } = setup(columns, extra);
    let gaps: Awaited<ReturnType<typeof findAiGaps>> = [];
    await act(async () => {
      gaps = await findAiGaps(container, agent, options);
    });
    return gaps;
  };

  it('何も書いていない表では、伝わっていない所を 1 件ずつ返す', async () => {
    const gaps = await gapsOf([...plainColumns, button]);
    expect(gaps).toEqual([
      { column: 'owner', kind: 'text', screen: '担当1', ai: '', rowKey: 'R1' },
      { column: 'status', kind: 'text', screen: '承認待ち', ai: 'w', rowKey: 'R1' },
      { column: 'secret', kind: 'notReadable', screen: 's1', ai: '', rowKey: 'R1' },
      { column: 'op', kind: 'action', screen: '承認する', ai: '', rowKey: 'R1' },
      { column: 'amount', kind: 'filter', screen: '', ai: '' },
      { column: 'due', kind: 'filter', screen: '', ai: '' },
    ]);
  });

  it('伝えた表では空になる(伝えないと決めた列は ignoreColumns か columnHints の false)', async () => {
    const extra = { actions: [approve()], columnHints: { secret: false as const } };
    expect(await gapsOf([...aiColumns, button], extra, { ignoreColumns: ['due'] })).toEqual([]);
  });

  it('数の単位・丸め・% と日付の書き方の違いは同じとみなし、違う数は見つける', async () => {
    const cell = (key: string, value: unknown, text: string): GridColumn<Row> => ({
      key,
      title: key,
      width: 100,
      getValue: () => value as string,
      renderCell: () => text,
    });
    const gaps = await gapsOf([
      cell('unit', 1200, '1,200 円'),
      cell('round', 12.345, '12.3'),
      cell('percent', 0.125, '12.5%'),
      cell('minus', -5, '−5'),
      cell('date', '2026-12-22', '2026年12月22日'),
      cell('short', 12300, '12.3K'),
      cell('badge', '佐藤', '佐藤 休み'),
    ]);
    expect(gaps.map((gap) => gap.column)).toEqual(['short', 'badge']);
  });

  it('行が描かれていない・行を読む道具が無いときは、違いなしにせず投げる', async () => {
    const { agent } = setup(aiColumns);
    await expect(findAiGaps(document.createElement('div'), agent)).rejects.toThrow('installJsdomLayoutStubs');
    cleanup();
    const noRead = setup(aiColumns, { readRows: false });
    await expect(findAiGaps(noRead.container, noRead.agent)).rejects.toThrow('readRows');
  });
});