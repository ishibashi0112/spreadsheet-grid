// 追加(1.14.0 / エージェントの道具): 入口 /ai の createGridAgentTools を本物のグリッドと組み合わせて確かめます。
//   道具の一覧と形(strict のスキーマ)・見え方を読む / 変える・行へ移る・行と選択を読む・セルに書く(元に戻す 1 回)・
//   確認(confirm)・見せない列(columnHints: false)・グリッドが無いとき・onToolCall と、React のフック useGridAgentTools。
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import { createRef, useEffect, useRef, useState, type RefObject } from 'react';

import { SpreadsheetGrid } from '../SpreadsheetGrid';
import {
  createGridAgentTools,
  useGridAgentTools,
  type GridAgentToolOutput,
  type GridAgentTools,
  type GridAgentToolsOptions,
} from '../ai';
import type { GridCellNote, GridColumn, SpreadsheetGridHandle } from '../model/gridTypes';

beforeAll(() => {
  if (!('ResizeObserver' in globalThis)) {
    class ResizeObserverStub {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub;
  }
  if (!Element.prototype.scrollTo) {
    Element.prototype.scrollTo = () => {};
  }
});

afterEach(() => {
  cleanup();
});

type Row = { id: string; name: string; warehouse: string; stock: number; status: string; cost: number };

const columns: GridColumn<Row>[] = [
  { key: 'id', title: '品番', width: 80, readOnly: true },
  { key: 'name', title: '品名', width: 160, filterType: 'textSet' },
  {
    key: 'warehouse',
    title: '倉庫',
    width: 80,
    filterType: 'set',
    filterOptions: [
      { value: '東京', label: '東京' },
      { value: '大阪', label: '大阪' },
    ],
  },
  {
    key: 'stock',
    title: '在庫数',
    width: 80,
    filterType: 'numberSet',
    editor: { type: 'number', min: 0 },
    validationMode: 'reject',
  },
  {
    key: 'status',
    title: '状態',
    width: 100,
    editor: {
      type: 'select',
      options: [
        { value: 'ok', label: '通常' },
        { value: 'ordered', label: '発注済み' },
      ],
    },
  },
  { key: 'cost', title: '原価', width: 80 },
];

const initialRows: Row[] = [
  { id: 'P-001', name: 'ボールペン', warehouse: '東京', stock: 240, status: 'ok', cost: 50 },
  { id: 'P-002', name: 'ノート', warehouse: '大阪', stock: 8, status: 'ok', cost: 80 },
  { id: 'P-003', name: '付箋', warehouse: '東京', stock: 5, status: 'ok', cost: 30 },
  { id: 'P-004', name: 'チェア', warehouse: '東京', stock: 0, status: 'ok', cost: 9000 },
];

let currentRows: Row[] = [];

function Harness({ gridRef }: { gridRef: RefObject<SpreadsheetGridHandle<Row> | null> }) {
  const [rows, setRows] = useState(initialRows);
  useEffect(() => {
    currentRows = rows;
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

const setup = (extra?: Partial<GridAgentToolsOptions<Row>>) => {
  const grid = createRef<SpreadsheetGridHandle<Row>>();
  render(<Harness gridRef={grid} />);
  const agent = createGridAgentTools<Row>({ grid, columns, name: 'inventory', ...extra });
  const call = async (name: string, input: unknown = {}): Promise<GridAgentToolOutput & Record<string, unknown>> => {
    let output: GridAgentToolOutput | undefined;
    await act(async () => {
      output = await agent.execute(name, input);
    });
    return output as GridAgentToolOutput & Record<string, unknown>;
  };
  return { grid, agent, call };
};

// strict のスキーマ: すべての object が additionalProperties: false で、properties をすべて required に並べる。
const checkStrict = (schema: unknown, path = '$'): string[] => {
  if (!schema || typeof schema !== 'object') {
    return [];
  }
  const node = schema as Record<string, unknown>;
  const problems: string[] = [];
  if (node.type === 'object') {
    const keys = Object.keys((node.properties as Record<string, unknown> | undefined) ?? {});
    const required = (node.required as string[] | undefined) ?? [];
    if (node.additionalProperties !== false) {
      problems.push(`${path}: additionalProperties`);
    }
    if (keys.length !== required.length || keys.some((key) => !required.includes(key))) {
      problems.push(`${path}: required`);
    }
  }
  for (const [key, value] of Object.entries(node)) {
    if (Array.isArray(value)) {
      value.forEach((item, index) => problems.push(...checkStrict(item, `${path}.${key}[${index}]`)));
    } else if (value && typeof value === 'object') {
      problems.push(...checkStrict(value, `${path}.${key}`));
    }
  }
  return problems;
};

describe('createGridAgentTools', () => {
  it('既定は見え方の 6 つ、許すと読む・書く道具が増え、名前の頭は name(使えない文字は _)', () => {
    const grid = createRef<SpreadsheetGridHandle<Row>>();
    expect(createGridAgentTools({ grid, columns }).definitions.map((tool) => tool.name)).toEqual([
      'grid_get_view',
      'grid_set_view',
      'grid_set_advanced_filter',
      'grid_set_page',
      'grid_open_rows',
      'grid_go_to_row',
    ]);
    const all = createGridAgentTools({
      grid,
      columns,
      name: '在庫 table',
      readRows: true,
      readSelection: true,
      editCells: true,
      allowRowSelection: true,
    });
    expect(all.definitions.map((tool) => tool.name)).toEqual([
      '___table_get_view',
      '___table_set_view',
      '___table_set_advanced_filter',
      '___table_set_page',
      '___table_open_rows',
      '___table_go_to_row',
      '___table_read_rows',
      '___table_find_rows',
      '___table_read_changes',
      '___table_read_selection',
      '___table_select_rows',
      '___table_set_cells',
      '___table_revert_changes',
    ]);
    for (const tool of all.definitions) {
      expect(tool.name).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
      expect(checkStrict(tool.inputSchema)).toEqual([]);
      expect(JSON.parse(JSON.stringify(tool))).toEqual(tool);
    }
    // 読む道具は表を変えず、利用者の書いた文字を返す。
    expect(all.tools.find((tool) => tool.name.endsWith('read_rows'))?.annotations).toEqual({
      readOnlyHint: true,
      untrustedContentHint: true,
    });
    expect(all.tools.find((tool) => tool.name.endsWith('set_cells'))?.annotations).toEqual({ readOnlyHint: false, consequentialHint: true });
    expect(all.tools.find((tool) => tool.name.endsWith('read_changes'))?.annotations).toEqual({
      readOnlyHint: true,
      untrustedContentHint: true,
    });
    expect(all.tools.find((tool) => tool.name.endsWith('revert_changes'))?.annotations).toEqual({
      readOnlyHint: false,
      consequentialHint: true,
    });
    expect(all.tools.find((tool) => tool.name.endsWith('select_rows'))?.annotations).toEqual({ readOnlyHint: false });
  });

  it('get_view は列・今の条件・件数・選択を返し、行のデータは返さない', async () => {
    const { call, grid } = setup({ editCells: true, columnHints: { cost: false } });
    act(() => {
      grid.current!.setActiveCell({ row: 1, col: 1 });
    });
    const output = await call('inventory_get_view');
    expect(output.ok).toBe(true);
    expect(output.rowCounts).toEqual({ shown: 4, total: 4, loading: false });
    expect(output.activeCell).toEqual({ rowKey: 'P-002', column: 'name' });
    const text = JSON.stringify(output);
    expect(text).toContain('warehouse');
    expect(text).not.toContain('cost');
    expect(text).not.toContain('ボールペン');
    // 書ける列(読み取り専用の品番は出さない)。
    expect((output.editableColumns as string[]).join('\n')).toContain('status "状態": choice; values: "ok" (通常), "ordered" (発注済み)');
    expect((output.editableColumns as string[]).some((line) => line.startsWith('- id '))).toBe(false);
  });

  it('set_view は /ai の答えの形で見え方を変え、変えた後の件数を返す(JSON の文字でもよい)', async () => {
    const { call, grid } = setup();
    const output = await call(
      'inventory_set_view',
      JSON.stringify({
        mode: 'replace',
        filters: [
          { column: 'warehouse', op: 'in', value: null, values: ['東京'], to: null },
          { column: 'stock', op: '<=', value: '10', values: null, to: null },
          { column: 'nope', op: 'contains', value: 'x', values: null, to: null },
        ],
        sort: [{ column: 'stock', direction: 'desc' }],
        search: null,
        hide: [],
        show: [],
      }),
    );
    expect(output.ok).toBe(true);
    expect(output.changed).toBe(true);
    expect(output.rowCounts).toEqual({ shown: 2, total: 4, loading: false });
    expect((output.dropped as string[]).join()).toContain('nope');
    expect(grid.current!.getState().sort).toEqual([{ columnKey: 'stock', direction: 'desc' }]);
    // 読めない答えは失敗(表は変えない)。
    const bad = await call('inventory_set_view', { error: 'x' });
    expect(bad.ok).toBe(false);
    expect(grid.current!.getRowCounts().shown).toBe(2);
  });

  it('go_to_row は行のキーか位置でその行のセルを選ぶ(数のキーを文字で書いても、無い行は失敗)', async () => {
    const { call, grid } = setup({ readRows: true });
    const byKey = await call('inventory_go_to_row', { rowKey: 'P-003', index: null, column: 'stock' });
    expect(byKey).toEqual({ ok: true, rowKey: 'P-003', column: 'stock' });
    expect(grid.current!.getActiveCell()).toEqual({ row: 2, col: grid.current!.getColIndex('stock') });
    const byIndex = await call('inventory_go_to_row', { rowKey: null, index: 3, column: null });
    expect(byIndex).toMatchObject({ ok: true, rowKey: 'P-004', column: 'stock' });
    expect((await call('inventory_go_to_row', { rowKey: 'P-999', index: null, column: null })).ok).toBe(false);
    expect((await call('inventory_go_to_row', { rowKey: null, index: 10, column: null })).ok).toBe(false);
    expect((await call('inventory_go_to_row', { rowKey: 'P-001', index: null, column: 'cost2' })).ok).toBe(false);
  });

  it('read_rows は今の並びの行を文字で読み(上限つき)、見せない列は出さない', async () => {
    const { call } = setup({ readRows: { maxRows: 2 }, columnHints: { cost: false } });
    await call('inventory_set_view', {
      mode: 'replace',
      filters: [],
      sort: [{ column: 'stock', direction: 'asc' }],
      search: null,
      hide: [],
      show: [],
    });
    const output = await call('inventory_read_rows', { start: 1, count: 10, columns: null });
    expect(output).toMatchObject({
      ok: true,
      start: 1,
      columns: ['id', 'name', 'warehouse', 'stock', 'status'],
      rows: [
        { key: 'P-003', cells: ['P-003', '付箋', '東京', '5', '通常'] },
        { key: 'P-002', cells: ['P-002', 'ノート', '大阪', '8', '通常'] },
      ],
      more: true,
    });
    // 追加(2.6.0): 同じ許可で、列の文字で探して数える道具も使える(見せない列では探せない)。
    const all = { where: [], totals: null, groupBy: null, start: 0, count: 0, columns: null };
    const found = await call('inventory_find_rows', { ...all, groupBy: 'name' });
    expect(found).toMatchObject({ ok: true, matched: (output.rowCounts as { shown: number }).shown, rows: [] });
    expect((await call('inventory_find_rows', { ...all, groupBy: 'cost' })).ok).toBe(false);
    const picked = await call('inventory_read_rows', { start: 0, count: 1, columns: ['name'] });
    expect(picked).toMatchObject({ columns: ['name'], rows: [{ key: 'P-004', cells: ['チェア'] }] });
    expect((await call('inventory_read_rows', { start: 0, count: 1, columns: ['cost'] })).ok).toBe(false);
  });

  it('read_selection は選んだセルを読み、多すぎる分は truncated', async () => {
    const { call, grid } = setup({ readSelection: { maxCells: 4 } });
    expect(await call('inventory_read_selection')).toMatchObject({ ok: true, selection: null, rows: [] });
    act(() => {
      grid.current!.selectRange({ start: { row: 0, col: 1 }, end: { row: 2, col: 3 } });
    });
    const output = await call('inventory_read_selection');
    expect(output).toMatchObject({
      ok: true,
      selection: { rows: 3, firstRowKey: 'P-001', lastRowKey: 'P-003', columns: ['name', 'warehouse', 'stock'] },
      columns: ['name', 'warehouse', 'stock'],
      rows: [{ key: 'P-001', cells: ['ボールペン', '東京', '240'] }],
      truncated: true,
    });
  });

  it('set_cells は貼り付けと同じ規則で書き、書かなかったセルは理由つき、元に戻す 1 回で戻る', async () => {
    const onToolCall = vi.fn();
    const { call, grid } = setup({ editCells: true, onToolCall, columnHints: { cost: false } });
    const output = await call('inventory_set_cells', {
      edits: [
        { rowKey: 'P-002', column: 'status', value: '発注済み' },
        { rowKey: 'P-003', column: 'stock', value: '12' },
        { rowKey: 'P-001', column: 'id', value: 'X' },
        { rowKey: 'P-004', column: 'status', value: 'lost' },
        { rowKey: 'P-004', column: 'stock', value: -1 },
        { rowKey: 'P-004', column: 'cost', value: 1 },
        { rowKey: 'P-404', column: 'name', value: 'x' },
      ],
    });
    expect(output.ok).toBe(true);
    expect(output.written).toBe(2);
    expect((output.skipped as { rowKey: unknown; column: string; reason: string }[]).map((skip) => `${String(skip.rowKey)}.${skip.column}:${skip.reason}`)).toEqual([
      'P-001.id:readOnly',
      'P-004.cost:noColumn',
      'P-404.name:notShown',
      'P-004.status:notOption',
      'P-004.stock:invalid',
    ]);
    expect(currentRows.map((row) => [row.status, row.stock])).toEqual([
      ['ok', 240],
      ['ordered', 8],
      ['ok', 12],
      ['ok', 0],
    ]);
    expect(onToolCall).toHaveBeenCalledWith(expect.objectContaining({ name: 'inventory_set_cells', output }));
    act(() => {
      grid.current!.undo();
    });
    expect(currentRows).toEqual(initialRows);
    // 上限を超える数は書かない。
    const many = await call('inventory_set_cells', {
      edits: Array.from({ length: 501 }, () => ({ rowKey: 'P-001', column: 'name', value: 'x' })),
    });
    expect(many.ok).toBe(false);
  });

  it('confirm が false なら書かず、summary は書くセルの数と列', async () => {
    const confirm = vi.fn(() => false);
    const { call } = setup({ editCells: true, confirm });
    const output = await call('inventory_set_cells', {
      edits: [
        { rowKey: 'P-001', column: 'status', value: 'ordered' },
        { rowKey: 'P-002', column: 'status', value: 'ordered' },
        { rowKey: 'P-002', column: 'stock', value: 3 },
      ],
    });
    expect(output.ok).toBe(false);
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({ tool: 'inventory_set_cells', summary: '3 セルを書き換えます(「状態」「在庫数」)' }),
    );
    expect(currentRows).toEqual(initialRows);
  });

  it('無い道具・グリッドが無いとき・壊れた入力は { ok: false }(throw しない)', async () => {
    const empty = createGridAgentTools<Row>({ grid: () => null, columns, editCells: true });
    expect(await empty.execute('grid_get_view', {})).toEqual({
      ok: false,
      error: 'The table is not on the page now, or it is still loading (try again in a moment), or the grid handle is not connected to the tools.',
    });
    expect((await empty.execute('grid_nope', {})).ok).toBe(false);
    const { call } = setup({ editCells: true });
    expect((await call('inventory_set_cells', '{broken')).ok).toBe(false);
    expect((await call('inventory_go_to_row', [])).ok).toBe(false);
  });
});

describe('useGridAgentTools', () => {
  type HookProps = { gridColumns: GridColumn<Row>[]; confirmAnswer: boolean; name?: string; summaryText?: string };
  const seen: GridAgentTools[] = [];
  const confirmCalls: boolean[] = [];
  const summaries: string[] = [];

  function HookHarness({ gridColumns, confirmAnswer, name = 'inventory', summaryText }: HookProps) {
    const gridRef = useRef<SpreadsheetGridHandle<Row>>(null);
    const [rows, setRows] = useState(initialRows);
    // その場で書いたオブジェクトと関数(描画のたびに新しい)を渡す。
    const agent = useGridAgentTools({
      grid: gridRef,
      columns: gridColumns,
      name,
      columnHints: { stock: '個' },
      readRows: { maxRows: 2 },
      editCells: true,
      allowRowSelection: true,
      confirm: (request) => {
        confirmCalls.push(confirmAnswer);
        summaries.push(request.summary);
        return confirmAnswer;
      },
      localeText: summaryText === undefined ? undefined : { agentEditSummary: summaryText },
    });
    useEffect(() => {
      seen.push(agent);
    });
    useEffect(() => {
      currentRows = rows;
    }, [rows]);
    return <SpreadsheetGrid ref={gridRef} columns={gridColumns} rows={rows} onRowsChange={setRows} rowKeyGetter={(row) => row.id} />;
  }

  it('描画し直しても同じ道具を返し(その場で書いたオプションは中身で比べる)、列定義と名前が変わると作り直す', async () => {
    seen.length = 0;
    confirmCalls.length = 0;
    const { rerender } = render(<HookHarness gridColumns={columns} confirmAnswer />);
    rerender(<HookHarness gridColumns={columns} confirmAnswer={false} />);
    expect(seen.length).toBe(2);
    expect(seen[1]).toBe(seen[0]);
    expect(seen[0]?.definitions.map((tool) => tool.name)).toEqual([
      'inventory_get_view',
      'inventory_set_view',
      'inventory_set_advanced_filter',
      'inventory_set_page',
      'inventory_open_rows',
      'inventory_go_to_row',
      'inventory_read_rows',
      'inventory_find_rows',
      'inventory_read_changes',
      'inventory_select_rows',
      'inventory_set_cells',
      'inventory_revert_changes',
    ]);
    // 上限は 2 行(readRows: { maxRows: 2 })
    let read: GridAgentToolOutput | undefined;
    await act(async () => {
      read = await seen[1]?.execute('inventory_read_rows', { start: 0, count: 10, columns: null });
    });
    expect(read).toMatchObject({ ok: true, more: true });
    expect((read as unknown as { rows: unknown[] }).rows).toHaveLength(2);
    // confirm は実行した時点の最新(false)を使う
    let written: GridAgentToolOutput | undefined;
    await act(async () => {
      written = await seen[1]?.execute('inventory_set_cells', { edits: [{ rowKey: 'P-002', column: 'stock', value: 3 }] });
    });
    expect(written?.ok).toBe(false);
    expect(confirmCalls).toEqual([false]);
    expect(currentRows).toEqual(initialRows);
    rerender(<HookHarness gridColumns={columns.slice(0, 5)} confirmAnswer />);
    expect(seen.at(-1)).not.toBe(seen[0]);
    rerender(<HookHarness gridColumns={columns.slice(0, 5)} confirmAnswer name="stock" />);
    expect(seen.at(-1)?.definitions[0]?.name).toBe('stock_get_view');
    await act(async () => {
      written = await seen.at(-1)?.execute('stock_set_cells', { edits: [{ rowKey: 'P-002', column: 'stock', value: 3 }] });
    });
    expect(written).toMatchObject({ ok: true, written: 1 });
    expect(currentRows[1]?.stock).toBe(3);
  });
  it('localeText は作り直さずに、確認の時点の最新の文言を使う(別視点のレビュー L-5)', async () => {
    seen.length = 0;
    summaries.length = 0;
    const { rerender } = render(<HookHarness gridColumns={columns} confirmAnswer={false} summaryText="A {count}" />);
    rerender(<HookHarness gridColumns={columns} confirmAnswer={false} summaryText="B {count}" />);
    expect(seen.at(-1)).toBe(seen[0]);
    await act(async () => {
      await seen.at(-1)?.execute('inventory_set_cells', { edits: [{ rowKey: 'P-002', column: 'stock', value: 3 }] });
    });
    expect(summaries).toEqual(['B 1']);
  });
});

describe('実アプリの点検の修正(1.14.0)', () => {
  it('AT4-04: 確認は書けるセルだけで聞き、1 つも書けないときは聞かない', async () => {
    const confirm = vi.fn(() => true);
    const { call } = setup({ editCells: true, confirm });
    const output = await call('inventory_set_cells', {
      edits: [
        { rowKey: 'P-001', column: 'id', value: 'X' },
        { rowKey: 'P-001', column: 'status', value: 'ok' },
        { rowKey: 'P-002', column: 'status', value: 'lost' },
        { rowKey: 'P-003', column: 'stock', value: -5 },
        { rowKey: 'P-404', column: 'name', value: 'x' },
        { rowKey: 'P-004', column: 'status', value: 'ordered' },
      ],
    });
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        summary: '1 セルを書き換えます(「状態」)',
        edits: [{ rowKey: 'P-004', columnKey: 'status', value: 'ordered' }],
      }),
    );
    expect(output).toMatchObject({ ok: true, written: 1, undoable: true, rowCounts: { shown: 4, total: 4, loading: false } });
    expect((output.skipped as { reason: string }[]).map((skip) => skip.reason).sort()).toEqual([
      'invalid',
      'notOption',
      'notShown',
      'readOnly',
      'unchanged',
    ]);
    confirm.mockClear();
    const none = await call('inventory_set_cells', { edits: [{ rowKey: 'P-001', column: 'id', value: 'X' }] });
    expect(confirm).not.toHaveBeenCalled();
    expect(none).toMatchObject({ ok: true, written: 0 });
  });

  it('AT1-13: rowKey か column の無い edit は形の誤り', async () => {
    const { call } = setup({ editCells: true });
    expect((await call('inventory_set_cells', { edits: [{ rowKey: 'P-001', value: 'x' }] })).ok).toBe(false);
  });

  it('AT3-01 / AT4-02: AI に見せない列がある表では検索を使わない(件数から中身が分かるため)', async () => {
    const { call, grid } = setup({ columnHints: { cost: false } });
    const view = await call('inventory_get_view');
    expect(view.allowed).toContain('Search: not allowed.');
    const output = await call('inventory_set_view', { mode: 'replace', filters: [], sort: [], search: '9000', hide: null, show: null });
    expect(output.ok).toBe(true);
    expect(grid.current!.getState().filters.globalText).toBe('');
    expect(grid.current!.getRowCounts().shown).toBe(4);
  });

  it('AT4-03: AI が見られない列の並びと、人が入れた検索(使えないとき)は数だけ伝える', async () => {
    const { call, grid } = setup({ columnHints: { cost: false } });
    act(() => {
      grid.current!.applyState({ sort: [{ columnKey: 'cost', direction: 'desc' }], filters: { globalText: 'ノート', columnFilters: {} } });
    });
    const view = await call('inventory_get_view');
    expect(view.otherConditions).toMatchObject({ filters: 0, sorts: 1, search: true });
    const plain = setup();
    expect((await plain.call('inventory_get_view')).otherConditions).toBeUndefined();
  });

  it('AT4-09: 見せない列だけを選んでいるときの read_selection は空で短い', async () => {
    const { call, grid } = setup({ readSelection: true, columnHints: { cost: false } });
    const col = grid.current!.getColIndex('cost');
    act(() => {
      grid.current!.selectRange({ start: { row: 0, col }, end: { row: 3, col } });
    });
    const output = await call('inventory_read_selection');
    expect(output).toMatchObject({ ok: true, columns: [], rows: [], truncated: false });
    expect(typeof output.note).toBe('string');
  });

  it('AT3-09: JSON の文字で渡した input は onToolCall に読んだ形で渡る', async () => {
    const onToolCall = vi.fn();
    const { call } = setup({ onToolCall });
    await call('inventory_go_to_row', '{"rowKey":null,"index":1,"column":null}');
    expect(onToolCall).toHaveBeenCalledWith(
      expect.objectContaining({ input: { rowKey: null, index: 1, column: null } }),
    );
  });

  it('AT1-01: columnHints の打ち間違いは開発時に 1 回だけ警告する', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const grid = createRef<SpreadsheetGridHandle<Row>>();
      createGridAgentTools<Row>({ grid, columns, columnHints: { costt: false } });
      createGridAgentTools<Row>({ grid, columns, columnHints: { costt: false } });
      const calls = warn.mock.calls.filter((args) => String(args[0]).includes('costt'));
      expect(calls).toHaveLength(1);
    } finally {
      warn.mockRestore();
    }
  });
});

type TreeRow = { id: string; parent: string | null; name: string; hours: number };

const treeColumns: GridColumn<TreeRow>[] = [
  { key: 'name', title: '名前', width: 160 },
  { key: 'hours', title: '工数', width: 80, editor: { type: 'number' } },
];

const treeRows: TreeRow[] = [
  { id: 'a', parent: null, name: 'A', hours: 1 },
  { id: 'a1', parent: 'a', name: 'A1', hours: 2 },
  { id: 'a2', parent: 'a', name: 'A2', hours: 3 },
  { id: 'b', parent: null, name: 'B', hours: 4 },
  { id: 'b1', parent: 'b', name: 'B1', hours: 5 },
  { id: 'b2', parent: 'b', name: 'B2', hours: 6 },
];

let currentTreeRows: TreeRow[] = [];

function TreeHarness({ gridRef }: { gridRef: RefObject<SpreadsheetGridHandle<TreeRow> | null> }) {
  const [rows, setRows] = useState(treeRows);
  useEffect(() => {
    currentTreeRows = rows;
  }, [rows]);
  return (
    <SpreadsheetGrid
      ref={gridRef}
      columns={treeColumns}
      rows={rows}
      onRowsChange={setRows}
      rowKeyGetter={(row) => row.id}
      treeData={{ getParentKey: (row) => row.parent, column: 'name', defaultOpenDepth: 0 }}
    />
  );
}

describe('ツリーデータの閉じた親(実アプリの点検 AT3-02 / AT3-03)', () => {
  const setupTree = () => {
    const grid = createRef<SpreadsheetGridHandle<TreeRow>>();
    render(<TreeHarness gridRef={grid} />);
    const agent = createGridAgentTools<TreeRow>({ grid, columns: treeColumns, name: 'tasks', readRows: true, editCells: true });
    const call = async (name: string, input: unknown = {}): Promise<GridAgentToolOutput & Record<string, unknown>> => {
      let output: GridAgentToolOutput | undefined;
      await act(async () => {
        output = await agent.execute(name, input);
      });
      return output as GridAgentToolOutput & Record<string, unknown>;
    };
    return { grid, call };
  };

  it('read_rows の位置と go_to_row の index は同じ行を指し、閉じた親は開いて移る', async () => {
    const { grid, call } = setupTree();
    const read = await call('tasks_read_rows', { start: 0, count: 6, columns: null });
    const keys = (read.rows as { key: unknown }[]).map((row) => row.key);
    expect(keys).toEqual(['a', 'a1', 'a2', 'b', 'b1', 'b2']);
    const moved = await call('tasks_go_to_row', { rowKey: null, index: 4, column: null });
    expect(moved).toMatchObject({ ok: true, rowKey: 'b1' });
    expect(grid.current!.getViewRowIndex('b1')).toBeGreaterThan(0);
    const byKey = await call('tasks_go_to_row', { rowKey: 'a2', index: null, column: 'hours' });
    expect(byKey).toMatchObject({ ok: true, rowKey: 'a2', column: 'hours' });
    const active = grid.current!.getActiveCell();
    expect(active?.row).toBe(grid.current!.getViewRowIndex('a2'));
  });

  it('set_cells は閉じた親の下の行にも書く', async () => {
    const { call } = setupTree();
    const output = await call('tasks_set_cells', { edits: [{ rowKey: 'b2', column: 'hours', value: 9 }] });
    expect(output).toMatchObject({ ok: true, written: 1 });
    expect(currentTreeRows.find((row) => row.id === 'b2')?.hours).toBe(9);
  });
});
// 追加(2.2.0 / エージェントの道具を広げる): 詳細フィルターと 2 つの条件のある本物のグリッドで、文字の条件の種類・2 つ目の
//   条件・set_advanced_filter・get_view の使える機能を確かめます。
function AdvancedHarness({ gridRef }: { gridRef: RefObject<SpreadsheetGridHandle<Row> | null> }) {
  const [rows, setRows] = useState(initialRows);
  return (
    <SpreadsheetGrid
      ref={gridRef}
      columns={columns}
      rows={rows}
      onRowsChange={setRows}
      rowKeyGetter={(row) => row.id}
      enableColumnFilter
      enableGlobalFilter
      enableAdvancedFilter
      filterConditions={2}
    />
  );
}

describe('絞り込みの道具を広げる(2.2.0)', () => {
  const setupAdvanced = () => {
    const grid = createRef<SpreadsheetGridHandle<Row>>();
    render(<AdvancedHarness gridRef={grid} />);
    const agent = createGridAgentTools<Row>({ grid, columns, name: 'inventory' });
    const call = async (name: string, input: unknown = {}): Promise<GridAgentToolOutput & Record<string, unknown>> => {
      let output: GridAgentToolOutput | undefined;
      await act(async () => {
        output = await agent.execute(name, input);
      });
      return output as GridAgentToolOutput & Record<string, unknown>;
    };
    return { grid, call };
  };
  const view = (filters: unknown[]) => ({ mode: 'replace', filters, sort: null, search: null, hide: [], show: [] });
  const condition = (column: string, op: string, value: string | null, join: string | null = null) => ({
    column,
    op,
    value,
    values: null,
    to: null,
    join,
  });

  it('get_view は使える機能と詳細フィルターの許しを返し、2 つ目の条件を使える列に印を付ける', async () => {
    const { call } = setupAdvanced();
    const output = await call('inventory_get_view');
    expect(output.features).toMatchObject({ advancedFilter: true, filterConditions: 2, columnFilters: true, search: true });
    expect((output.allowed as string[]).join('\n')).toContain('Advanced filter: allowed (inventory_set_advanced_filter)');
    expect((output.columns as string[]).find((line) => line.startsWith('- stock'))).toContain('second condition allowed');
    expect((output.view as Record<string, unknown>).advancedFilter).toBeNull();
  });

  it('set_view の 2 つ目の条件(または)と「で始まる」で表が絞られ、get_view が同じ形で読み返す', async () => {
    const { call, grid } = setupAdvanced();
    const output = await call(
      'inventory_set_view',
      view([condition('stock', '>=', '100'), condition('stock', '<=', '5', 'or'), condition('name', 'startsWith', 'ボ')]),
    );
    expect(output).toMatchObject({ ok: true, changed: true, dropped: [] });
    // 在庫 240(ボールペン)だけ(付箋 5 とチェア 0 は「ボ」で始まらない)。
    expect(grid.current!.getRowCounts().shown).toBe(1);
    const read = await call('inventory_get_view');
    expect((read.view as { filters: unknown[] }).filters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ column: 'stock', op: '>=', value: '100', join: null }),
        expect.objectContaining({ column: 'stock', op: '<=', value: '5', join: 'or' }),
        expect.objectContaining({ column: 'name', op: 'startsWith', value: 'ボ', join: null }),
      ]),
    );
  });

  it('set_advanced_filter は「または」のまとまりで絞り、get_view が読み返し、null で外す', async () => {
    const { call, grid } = setupAdvanced();
    const filter = {
      join: 'or',
      items: [
        { column: 'stock', op: 'greaterThanOrEqual', value: '200', to: null, values: null },
        {
          join: 'and',
          items: [
            { column: 'warehouse', op: 'anyOf', value: null, to: null, values: ['大阪'] },
            { column: 'stock', op: 'lessThan', value: '10', to: null, values: null },
          ],
        },
      ],
    };
    const output = await call('inventory_set_advanced_filter', { filter });
    expect(output).toMatchObject({ ok: true, changed: true, rowCounts: { shown: 2, total: 4 } });
    expect(grid.current!.getState().filters.advancedFilter?.join).toBe('or');
    const read = await call('inventory_get_view');
    expect((read.view as { advancedFilter: unknown }).advancedFilter).toEqual(filter);
    const cleared = await call('inventory_set_advanced_filter', { filter: null });
    expect(cleared).toMatchObject({ ok: true, changed: true, rowCounts: { shown: 4 } });
  });

  it('詳細フィルターの無いグリッドでは get_view が「not available」で、set_advanced_filter は断る', async () => {
    const { call } = setup();
    const output = await call('inventory_get_view');
    expect((output.allowed as string[]).join('\n')).toContain('Advanced filter: not available');
    expect(output.features).toMatchObject({ advancedFilter: false });
    const set = await call('inventory_set_advanced_filter', { filter: null });
    expect(set.ok).toBe(false);
  });
});
// 追加(2.2.0 / エージェントの道具を広げる): ページ送り・行のグループ・展開行・列のグループ・列の固定と並びのある本物の
//   グリッドで、set_page・open_rows・get_view の形・set_view の pin / order を確かめます。
const manyRows: Row[] = Array.from({ length: 45 }, (_, index) => ({
  id: `M-${String(index + 1).padStart(3, '0')}`,
  name: `品 ${index + 1}`,
  warehouse: index % 3 === 0 ? '大阪' : '東京',
  stock: index,
  status: 'ok',
  cost: 100 + index,
}));

type ShapeProps = Omit<Partial<Parameters<typeof SpreadsheetGrid<Row>>[0]>, 'ref'>;

function ShapeHarness({
  gridRef,
  gridColumns,
  extra,
}: {
  gridRef: RefObject<SpreadsheetGridHandle<Row> | null>;
  gridColumns: GridColumn<Row>[];
  extra: ShapeProps;
}) {
  const [rows, setRows] = useState(manyRows);
  const [cols, setCols] = useState(gridColumns);
  return (
    <SpreadsheetGrid
      ref={gridRef}
      columns={cols}
      onColumnsChange={setCols}
      rows={rows}
      onRowsChange={setRows}
      rowKeyGetter={(row) => row.id}
      enableColumnFilter
      {...extra}
    />
  );
}

describe('ページ送りと開閉の道具(2.2.0)', () => {
  const setupShape = (extra: ShapeProps, options: Partial<GridAgentToolsOptions<Row>> = {}, gridColumns = columns) => {
    const grid = createRef<SpreadsheetGridHandle<Row>>();
    render(<ShapeHarness gridRef={grid} gridColumns={gridColumns} extra={extra} />);
    const agent = createGridAgentTools<Row>({ grid, columns: gridColumns, name: 'inv', ...options });
    const call = async (name: string, input: unknown = {}): Promise<GridAgentToolOutput & Record<string, unknown>> => {
      let output: GridAgentToolOutput | undefined;
      await act(async () => {
        output = await agent.execute(name, input);
      });
      return output as GridAgentToolOutput & Record<string, unknown>;
    };
    return { grid, call, agent };
  };
  const refine = (extra: Record<string, unknown>) => ({ mode: 'refine', filters: [], sort: null, search: null, hide: [], show: [], ...extra });

  it('set_page は 1 から数えたページへ送り、行の数を替え、無いページは断る', async () => {
    const { grid, call } = setupShape({ pagination: { pageSize: 20 } });
    const view = await call('inv_get_view');
    expect((view.view as Record<string, unknown>).page).toEqual({ page: 1, pageCount: 3, pageSize: 20, rows: 45 });
    expect(await call('inv_set_page', { page: 3, pageSize: null })).toMatchObject({ ok: true, changed: true, page: { page: 3 } });
    expect(grid.current!.getPageInfo()?.page).toBe(2);
    expect(await call('inv_set_page', { page: 1, pageSize: 50 })).toMatchObject({ ok: true, page: { page: 1, pageCount: 1, pageSize: 50 } });
    expect(await call('inv_set_page', { page: 2, pageSize: null })).toMatchObject({ ok: false });
    expect(grid.current!.getPageInfo()).toMatchObject({ page: 0, pageSize: 50 });
  });

  it('ページ送りの無い表では get_view に page が無く、set_page は断る', async () => {
    const { call } = setupShape({});
    expect((await call('inv_get_view')).view).not.toHaveProperty('page');
    expect(await call('inv_set_page', { page: 1, pageSize: null })).toEqual({ ok: false, error: 'This table is not split into pages.' });
  });

  it('open_rows は行のグループを名前で開閉し、get_view がグループの開閉を読み返す', async () => {
    const grouped = columns.map((column) => (column.key === 'warehouse' ? { ...column, rowGroup: true } : column));
    const { grid, call } = setupShape({}, {}, grouped);
    const before = (await call('inv_get_view')).view as { rowGroups: { groups: { path: string; open: boolean; rows: number }[] } };
    expect(before.rowGroups.groups).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: '東京', rows: 30 }),
        expect.objectContaining({ path: '大阪', rows: 15 }),
      ]),
    );
    expect(await call('inv_open_rows', { target: 'groups', open: false, keys: ['大阪'], column: 'warehouse' })).toMatchObject({
      ok: true,
      changed: 1,
    });
    const after = (await call('inv_get_view')).view as { rowGroups: { groups: { path: string; open: boolean }[] } };
    expect(after.rowGroups.groups.find((entry) => entry.path === '大阪')?.open).toBe(false);
    expect(grid.current!.getGroupRows().find((row) => row.label === '大阪')?.collapsed).toBe(true);
    expect(await call('inv_open_rows', { target: 'groups', open: true, keys: null, column: null })).toMatchObject({ ok: true, changed: 1 });
  });

  it('open_rows は展開行をキーで開き、すべて閉じる(行のキーを見せる道具のときだけキーで)', async () => {
    const { grid, call } = setupShape({ detailRow: { render: () => <div>詳細</div> } }, { readRows: true });
    expect(await call('inv_open_rows', { target: 'detailRows', open: true, keys: ['M-002', 'M-999'], column: null })).toMatchObject({
      ok: true,
      changed: 1,
      unchanged: ['M-999'],
    });
    expect(grid.current!.getExpandedDetailRowKeys()).toEqual(['M-002']);
    expect(((await call('inv_get_view')).view as Record<string, unknown>).detailRows).toEqual({ open: 1 });
    expect(await call('inv_open_rows', { target: 'detailRows', open: false, keys: null, column: null })).toMatchObject({ changed: 1 });
    expect(grid.current!.getExpandedDetailRowKeys()).toEqual([]);
  });

  it('open_rows は列のグループを名前で閉じ、get_view が読み返す', async () => {
    const columnGroups = [{ key: 'item', title: '品目', children: ['name', 'warehouse'], collapsible: { keep: ['name'] } }];
    const { grid, call } = setupShape({ columnGroups }, { columnGroups });
    expect(await call('inv_open_rows', { target: 'columnGroups', open: false, keys: ['品目'], column: null })).toMatchObject({
      ok: true,
      changed: 1,
    });
    expect(grid.current!.getState().closedColumnGroups).toEqual(['item']);
    expect(((await call('inv_get_view')).view as Record<string, unknown>).columnGroups).toEqual([
      { key: 'item', title: '品目', open: false },
    ]);
  });

  it('set_view の pin / order は onColumnsChange で列を並べ替えて固定し、get_view が読み返す', async () => {
    const { grid, call } = setupShape({}, { allowColumnLayout: true });
    const output = await call('inv_set_view', refine({ pin: [{ column: 'stock', side: 'left' }], order: ['stock', 'id'] }));
    expect(output).toMatchObject({ ok: true, changed: true });
    const state = grid.current!.getState();
    expect(state.columns?.map((column) => column.key)).toEqual(['stock', 'name', 'warehouse', 'id', 'status', 'cost']);
    expect(state.columns?.find((column) => column.key === 'stock')?.pinned).toBe('left');
    const layout = ((await call('inv_get_view')).view as Record<string, unknown>).columnLayout;
    expect(layout).toEqual({
      order: ['stock', 'name', 'warehouse', 'id', 'status', 'cost'],
      pinnedLeft: ['stock'],
      pinnedRight: [],
    });
  });
});
// 追加(2.2.0 / エージェントの道具を広げる): ツリーデータ・行のグループ・変更の追跡・行の選択のある本物のグリッドで、read_rows の
//   木の形とグループの道筋・read_changes・revert_changes・select_rows・get_view の行の選択を確かめます。
describe('行の形・変更・行の選択の道具(2.2.0)', () => {
  const callerOf = (agent: GridAgentTools) => {
    return async (name: string, input: unknown = {}): Promise<GridAgentToolOutput & Record<string, unknown>> => {
      let output: GridAgentToolOutput | undefined;
      await act(async () => {
        output = await agent.execute(name, input);
      });
      return output as GridAgentToolOutput & Record<string, unknown>;
    };
  };
  const setupRows = (extra: ShapeProps, options: Partial<GridAgentToolsOptions<Row>> = {}, gridColumns = columns) => {
    const grid = createRef<SpreadsheetGridHandle<Row>>();
    render(<ShapeHarness gridRef={grid} gridColumns={gridColumns} extra={extra} />);
    const agent = createGridAgentTools<Row>({ grid, columns: gridColumns, name: 'inv', readRows: true, editCells: true, ...options });
    // act の中では親の描き直しが act の終わりまで走らないので、道具が描き直しを待って読み直す結果は act の外で呼んで確かめる
    //   (ブラウザと同じに React のスケジューラで描かせる)。
    const callLive = async (name: string, input: unknown = {}): Promise<GridAgentToolOutput & Record<string, unknown>> => {
      const globals = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
      const previous = globals.IS_REACT_ACT_ENVIRONMENT;
      globals.IS_REACT_ACT_ENVIRONMENT = false;
      try {
        return (await agent.execute(name, input)) as GridAgentToolOutput & Record<string, unknown>;
      } finally {
        globals.IS_REACT_ACT_ENVIRONMENT = previous;
        await act(async () => {});
      }
    };
    return { grid, call: callerOf(agent), callLive };
  };
  const view = (extra: Record<string, unknown>) => ({ mode: 'refine', filters: [], sort: null, search: null, hide: [], show: [], ...extra });

  it('read_rows はツリーデータの行に深さ・親・子の有無・開閉を付ける', async () => {
    const grid = createRef<SpreadsheetGridHandle<TreeRow>>();
    render(<TreeHarness gridRef={grid} />);
    const call = callerOf(createGridAgentTools<TreeRow>({ grid, columns: treeColumns, name: 'tasks', readRows: true }));
    const read = await call('tasks_read_rows', { start: 0, count: 6, columns: ['name'] });
    expect((read.rows as { key: string; tree: unknown }[]).map((row) => [row.key, row.tree])).toEqual([
      ['a', { level: 0, parent: null, children: true, open: false }],
      ['a1', { level: 1, parent: 'a', children: false }],
      ['a2', { level: 1, parent: 'a', children: false }],
      ['b', { level: 0, parent: null, children: true, open: false }],
      ['b1', { level: 1, parent: 'b', children: false }],
      ['b2', { level: 1, parent: 'b', children: false }],
    ]);
    act(() => grid.current!.setTreeRowOpen('b', true));
    const middle = await call('tasks_read_rows', { start: 4, count: 2, columns: ['name'] });
    expect((middle.rows as { tree: unknown }[])[0]?.tree).toEqual({ level: 1, parent: 'b', children: false });
    expect(((await call('tasks_read_rows', { start: 3, count: 1, columns: null })).rows as { tree: unknown }[])[0]?.tree).toEqual({
      level: 0,
      parent: null,
      children: true,
      open: true,
    });
  });

  it('read_rows は行のグループの表で行ごとにグループの道筋を付ける(読む位置はエクスポートの並び)', async () => {
    const grouped = columns.map((column) => (column.key === 'warehouse' ? { ...column, rowGroup: true } : column));
    const { call } = setupRows({}, {}, grouped);
    const warehouseOf = new Map(manyRows.map((row) => [row.id, row.warehouse]));
    const read = await call('inv_read_rows', { start: 0, count: 45, columns: ['name'] });
    const rows = read.rows as { key: string; group?: string }[];
    expect(rows).toHaveLength(45);
    for (const row of rows) {
      expect(row.group).toBe(warehouseOf.get(row.key));
    }
    // 途中から読んでも同じ道筋。
    const later = (await call('inv_read_rows', { start: 20, count: 5, columns: ['name'] })).rows as { key: string; group?: string }[];
    for (const row of later) {
      expect(row.group).toBe(warehouseOf.get(row.key));
    }
  });

  it('read_changes は未保存の変更を返し、見せない列は数だけ、revert_changes は確認を通して戻す', async () => {
    const confirm = vi.fn(() => true);
    const { grid, call, callLive } = setupRows({ trackChanges: { rows: true } }, { columnHints: { cost: false }, confirm });
    expect(((await call('inv_get_view')).view as Record<string, unknown>).unsavedChanges).toEqual({
      rows: 0,
      cells: 0,
      added: 0,
      removed: 0,
    });
    await call('inv_set_cells', { edits: [{ rowKey: 'M-002', column: 'status', value: '発注済み' }] });
    act(() => {
      grid.current!.setCellValues([{ rowKey: 'M-003', columnKey: 'cost', value: 1 }]);
    });
    act(() => {
      grid.current!.applyRows((prev) => [...prev, { id: 'N-1', name: '新しい品', warehouse: '東京', stock: 1, status: 'ok', cost: 9 }]);
    });
    const changes = await call('inv_read_changes', { start: 0, count: 10 });
    expect(changes).toMatchObject({
      ok: true,
      unsaved: { rows: 2, cells: 2, added: 1, removed: 0 },
      changed: [
        { key: 'M-002', cells: [{ column: 'status', saved: '通常', now: '発注済み' }] },
        { key: 'M-003', cells: [], hiddenCells: 1 },
      ],
      more: false,
      columns: ['id', 'name', 'warehouse', 'stock', 'status'],
      added: [{ key: 'N-1', cells: ['N-1', '新しい品', '東京', '1', '通常'] }],
    });
    expect(JSON.stringify(changes)).not.toContain('"9"');
    confirm.mockClear();
    // 足した行 N-1 は見せない列(cost)に値があるので戻さない(戻すと行ごと消える。R1-05)。
    const reverted = await callLive('inv_revert_changes', { rowKeys: null });
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        tool: 'inv_revert_changes',
        summary: '1 行の未保存の変更を元に戻します',
        rowKeys: ['M-002'],
        edits: [{ rowKey: 'M-002', columnKey: 'status', value: 'ok' }],
      }),
    );
    expect(reverted).toMatchObject({
      ok: true,
      reverted: 1,
      unsaved: { rows: 1, cells: 1, added: 1, removed: 0 },
      skipped: [
        { rowKey: 'M-003', reason: 'hiddenColumns' },
        { rowKey: 'N-1', reason: 'hiddenColumns' },
      ],
      undoable: true,
    });
    expect(grid.current!.getChanges().rows.map((row) => row.rowKey)).toEqual(['M-003']);
    // 見せない列が空の足した行は戻す(行ごと消える)。
    act(() => {
      grid.current!.applyRows((prev) => [...prev, { id: 'N-2', name: '空の品', warehouse: '東京', stock: 1, status: 'ok', cost: null as unknown as number }]);
    });
    expect(await callLive('inv_revert_changes', { rowKeys: ['N-2', 'N-1'] })).toMatchObject({
      ok: true,
      reverted: 1,
      skipped: [{ rowKey: 'N-1', reason: 'hiddenColumns' }],
      undoable: true,
    });
    expect(grid.current!.getViewRowIndex('N-2')).toBe(-1);
    expect(grid.current!.getViewRowIndex('N-1')).toBeGreaterThan(0);
    // 何も戻さないときも件数を返す(undoable は戻したときだけ。R2-08)。
    const nothing = await call('inv_revert_changes', { rowKeys: ['M-001'] });
    expect(nothing).toMatchObject({ ok: true, reverted: 0, unchanged: ['M-001'], rowCounts: { shown: 46, total: 46 } });
    expect(nothing).not.toHaveProperty('undoable');
  });

  it('確認を待つ間に変更が動いたら何も戻さない(R1-04)', async () => {
    let gridHandle: SpreadsheetGridHandle<Row> | null = null;
    const confirm = vi.fn(() => {
      // 聞いている間にユーザーが別のセルを直した。
      gridHandle?.setCellValues([{ rowKey: 'M-004', columnKey: 'stock', value: 99 }]);
      return true;
    });
    const { grid, callLive } = setupRows({ trackChanges: true }, { confirm });
    gridHandle = grid.current;
    act(() => {
      grid.current!.setCellValues([{ rowKey: 'M-002', columnKey: 'status', value: '発注済み' }]);
    });
    const output = await callLive('inv_revert_changes', { rowKeys: null });
    expect(output).toMatchObject({ ok: false, error: expect.stringContaining('moved while the user was asked') });
    expect(grid.current!.getChanges().rows.map((row) => row.rowKey).sort()).toEqual(['M-002', 'M-004']);
    // 対象の行だけを戻すときは、ほかの行が動いても戻す。
    confirm.mockImplementation(() => true);
    expect(await callLive('inv_revert_changes', { rowKeys: ['M-002'] })).toMatchObject({ ok: true, reverted: 1 });
  });

  it('変更の追跡が無い表では read_changes と revert_changes は断る', async () => {
    const { call } = setupRows({});
    expect(await call('inv_read_changes', { start: 0, count: 5 })).toMatchObject({ ok: false });
    expect(await call('inv_revert_changes', { rowKeys: null })).toMatchObject({ ok: false });
    expect((await call('inv_get_view')).view).not.toHaveProperty('unsavedChanges');
  });

  it('select_rows は行のチェックを変え、"all" は絞り込んだ表では絞り込みに残る行だけに置き換える', async () => {
    const { grid, call } = setupRows({ enableRowSelection: true, enableGlobalFilter: true }, { allowRowSelection: true });
    expect(await call('inv_select_rows', { action: 'set', keys: ['M-001', 'M-002'] })).toEqual({ ok: true, selected: 2 });
    expect(grid.current!.getSelectedRowKeys()).toEqual(['M-001', 'M-002']);
    expect(((await call('inv_get_view')).view as Record<string, unknown>).rowSelection).toEqual({
      mode: 'multiple',
      selected: 2,
      keys: ['M-001', 'M-002'],
    });
    await call('inv_set_view', view({ search: '大阪' }));
    expect(grid.current!.getRowCounts().shown).toBe(15);
    // 変更(実アプリの点検 D1-08): 絞り込み中の "all" は大阪の 15 行だけに置き換える(前に選んだ大阪でない M-002 は外す)。
    expect(await call('inv_select_rows', { action: 'all', keys: null })).toEqual({ ok: true, selected: 15 });
    const osaka = manyRows.filter((row) => row.warehouse === '大阪').map((row) => row.id);
    expect(new Set(grid.current!.getSelectedRowKeys())).toEqual(new Set(osaka));
    expect(await call('inv_select_rows', { action: 'none', keys: null })).toEqual({ ok: true, selected: 0 });
  });

  it('1 行だけ選ぶ表では 1 つのキーだけ', async () => {
    const { grid, call } = setupRows({ enableRowSelection: true, rowSelectionMode: 'single' }, { allowRowSelection: true });
    expect(await call('inv_select_rows', { action: 'set', keys: ['M-001', 'M-002'] })).toMatchObject({ ok: false });
    expect(await call('inv_select_rows', { action: 'add', keys: ['M-003'] })).toEqual({ ok: true, selected: 1 });
    expect(grid.current!.getSelectedRowKeys()).toEqual(['M-003']);
    expect(((await call('inv_get_view')).view as Record<string, unknown>).rowSelection).toMatchObject({ mode: 'single', selected: 1 });
  });
});
// 追加(2.2.0 / メモの書き込みと行の追加・削除): set_notes・add_rows・delete_rows と read_rows のメモを本物のグリッドで確かめます。
let writeRows: Row[] = [];
let writeNotes: GridCellNote[] = [];
let nextWriteId = 1;

function WriteHarness({ gridRef, extra }: { gridRef: RefObject<SpreadsheetGridHandle<Row> | null>; extra: ShapeProps }) {
  const [rows, setRows] = useState(manyRows.slice(0, 6));
  const [notes, setNotes] = useState<GridCellNote[]>([{ rowKey: 'M-002', columnKey: 'name', text: '仕入れ先に確認' }]);
  useEffect(() => {
    writeRows = rows;
    writeNotes = notes;
  }, [rows, notes]);
  return (
    <SpreadsheetGrid
      ref={gridRef}
      columns={columns}
      rows={rows}
      onRowsChange={setRows}
      rowKeyGetter={(row) => row.id}
      createRow={() => ({ id: `N-${nextWriteId++}`, name: '', warehouse: '東京', stock: 0, status: 'ok', cost: null as unknown as number })}
      cellNotes={notes}
      onCellNotesChange={(next) => setNotes(next)}
      enableColumnFilter
      {...extra}
    />
  );
}

describe('メモの書き込みと行の追加・削除の道具(2.2.0)', () => {
  const setupWrite = (extra: ShapeProps = {}, options: Partial<GridAgentToolsOptions<Row>> = {}) => {
    nextWriteId = 1;
    const grid = createRef<SpreadsheetGridHandle<Row>>();
    render(<WriteHarness gridRef={grid} extra={extra} />);
    const agent = createGridAgentTools<Row>({
      grid,
      columns,
      name: 'inv',
      columnHints: { cost: false },
      readRows: true,
      editNotes: true,
      addRows: true,
      deleteRows: true,
      ...options,
    });
    // 道具は書いた後に描き直しを待つので、act の外で呼ぶ(ブラウザと同じに React のスケジューラで描かせる)。
    const call = async (name: string, input: unknown = {}): Promise<GridAgentToolOutput & Record<string, unknown>> => {
      const globals = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
      const previous = globals.IS_REACT_ACT_ENVIRONMENT;
      globals.IS_REACT_ACT_ENVIRONMENT = false;
      try {
        return (await agent.execute(name, input)) as GridAgentToolOutput & Record<string, unknown>;
      } finally {
        globals.IS_REACT_ACT_ENVIRONMENT = previous;
        await act(async () => {});
      }
    };
    return { grid, call };
  };

  it('get_view は 3 つの道具が使えることを返し、read_rows は読める列のメモを返す', async () => {
    const { call } = setupWrite();
    const view = await call('inv_get_view');
    expect(view.allowed).toEqual(
      expect.arrayContaining([
        'Adding rows: allowed (inv_add_rows).',
        'Deleting rows: allowed (inv_delete_rows).',
        'Cell notes: allowed (inv_set_notes).',
      ]),
    );
    const read = await call('inv_read_rows', { start: 0, count: 3, columns: ['name'] });
    expect((read.rows as { key: string; notes?: unknown }[]).map((row) => [row.key, row.notes])).toEqual([
      ['M-001', undefined],
      ['M-002', { name: '仕入れ先に確認' }],
      ['M-003', undefined],
    ]);
  });

  it('set_notes はメモを書き・消し、確認に前と後の文を渡す(元に戻すに入らない)', async () => {
    const confirm = vi.fn(() => true);
    const { call } = setupWrite({}, { confirm });
    const output = await call('inv_set_notes', {
      notes: [
        { rowKey: 'M-002', column: 'name', text: '入荷待ち' },
        { rowKey: 'M-003', column: 'stock', text: '数え直す' },
        { rowKey: 'M-003', column: 'cost', text: '見せない列' },
      ],
    });
    expect(output).toMatchObject({ ok: true, written: 2, undoable: false, skipped: [{ rowKey: 'M-003', column: 'cost', reason: 'noColumn' }] });
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        tool: 'inv_set_notes',
        summary: '2 件のメモを変えます(「品名」「在庫数」)',
        notes: [
          { rowKey: 'M-002', columnKey: 'name', text: '入荷待ち', previous: '仕入れ先に確認' },
          { rowKey: 'M-003', columnKey: 'stock', text: '数え直す', previous: null },
        ],
      }),
    );
    expect(writeNotes.map((note) => [note.rowKey, note.columnKey, note.text])).toEqual(
      expect.arrayContaining([
        ['M-002', 'name', '入荷待ち'],
        ['M-003', 'stock', '数え直す'],
      ]),
    );
    expect(await call('inv_set_notes', { notes: [{ rowKey: 'M-003', column: 'stock', text: '' }] })).toMatchObject({ ok: true, written: 1 });
    expect(writeNotes.some((note) => note.rowKey === 'M-003')).toBe(false);
  });

  it('add_rows は行の隣に値を入れた行を足し、元に戻す 1 回で消える', async () => {
    const { grid, call } = setupWrite();
    const output = await call('inv_add_rows', {
      rows: [
        { cells: [{ column: 'name', value: '新しい品' }, { column: 'stock', value: 12 }] },
        { cells: [{ column: 'name', value: '次の品' }, { column: 'status', value: '発注済み' }, { column: 'stock', value: -1 }] },
      ],
      before: null,
      after: 'M-002',
    });
    expect(output).toMatchObject({
      ok: true,
      added: 2,
      rowKeys: ['N-1', 'N-2'],
      undoable: true,
      skipped: [{ row: 1, column: 'stock', reason: 'invalid' }],
    });
    expect(output.hidden).toBeUndefined();
    expect(output.pendingNote).toBeUndefined();
    expect(output.rowCounts).toEqual({ shown: 8, total: 8, loading: false });
    expect(writeRows.map((row) => row.id)).toEqual(['M-001', 'M-002', 'N-1', 'N-2', 'M-003', 'M-004', 'M-005', 'M-006']);
    expect(writeRows[2]).toMatchObject({ name: '新しい品', stock: 12 });
    expect(writeRows[3]).toMatchObject({ name: '次の品', status: 'ordered', stock: 0 });
    await act(async () => {
      grid.current!.undo();
    });
    expect(writeRows.map((row) => row.id)).toEqual(['M-001', 'M-002', 'M-003', 'M-004', 'M-005', 'M-006']);
  });

  it('add_rows は絞り込みで隠れた行を知らせる', async () => {
    const { call } = setupWrite({ initialState: { filters: { globalText: '品', columnFilters: {} } } });
    const output = await call('inv_add_rows', { rows: [{ cells: [{ column: 'name', value: '鉛筆' }] }], before: null, after: null });
    expect(output).toMatchObject({ ok: true, added: 1, hidden: 1 });
    expect(writeRows.at(-1)).toMatchObject({ id: 'N-1', name: '鉛筆' });
  });

  it('delete_rows は確認を通して行を消し、消した行の値を返す(見せない列に値のある行は消さない)', async () => {
    const confirm = vi.fn(() => true);
    const { grid, call } = setupWrite({}, { confirm });
    // 確認があるときは、足す前の確かめでも createRow を呼ぶ(連番は 1 つ飛んで N-2 になる)。
    expect(
      await call('inv_add_rows', { rows: [{ cells: [{ column: 'name', value: '空の品' }] }], before: null, after: null }),
    ).toMatchObject({ rowKeys: ['N-2'] });
    confirm.mockClear();
    const output = await call('inv_delete_rows', { rowKeys: ['N-2', 'M-003', 'nothing'] });
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        tool: 'inv_delete_rows',
        summary: '1 行を消します',
        rowKeys: ['N-2'],
        rows: [{ id: 'N-2', name: '空の品', warehouse: '東京', stock: '0', status: '通常' }],
      }),
    );
    expect(output).toMatchObject({
      ok: true,
      deleted: 1,
      columns: ['id', 'name', 'warehouse', 'stock', 'status'],
      rows: [{ key: 'N-2', cells: ['N-2', '空の品', '東京', '0', '通常'] }],
      notFound: ['nothing'],
      skipped: [{ rowKey: 'M-003', reason: 'hiddenColumns' }],
      undoable: true,
    });
    expect(grid.current!.getViewRowIndex('N-2')).toBe(-1);
    expect(grid.current!.getViewRowIndex('M-003')).toBeGreaterThan(0);
  });

  it('createRow の無い表では add_rows を、メモの無い表では set_notes を断る', async () => {
    const { call } = setupWrite({ createRow: undefined, cellNotes: undefined, onCellNotesChange: undefined });
    expect((await call('inv_add_rows', { rows: [{ cells: [] }], before: null, after: null })).error).toContain('cannot be added');
    expect((await call('inv_set_notes', { notes: [] })).error).toContain('cannot be written');
    // 消す道具は createRow が無くても使える(標準の右クリックと同じ)。
    expect(((await call('inv_get_view')).allowed as string[])).toContain('Deleting rows: allowed (inv_delete_rows).');
  });
});