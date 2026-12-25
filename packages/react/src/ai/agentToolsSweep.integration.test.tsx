// 追加(2.7.1 / 2.1〜2.7 の総点検の R3-*): AI エージェントの道具が、黙って違う答えを返す・確かめずに変える・見せない値を返す所の直しを、
//   本物のグリッドで確かめます。
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import { createRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';

import { SpreadsheetGrid } from '../SpreadsheetGrid';
import { createGridAgentTools, useGridAgentTools, type GridAgentTools, type GridAgentToolsOptions } from '../ai';
import { findAiGaps, installJsdomLayoutStubs } from '../testing';
import type { GridColumn, ServerSideDataSource, SpreadsheetGridHandle, SpreadsheetGridProps } from '../model/gridTypes';

beforeAll(() => {
  installJsdomLayoutStubs({ width: 1600, height: 400 });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type Row = { id: string; name: string; amount: number; code: string; owner: { id: string; name: string }; cost: number; parent?: string };
const makeRow = (n: number): Row => ({
  id: `r${n}`,
  name: `品${n}`,
  amount: n * 10,
  code: `00${n}`,
  owner: { id: `u${n}`, name: `担当${n}` },
  cost: n,
});
const baseColumns: GridColumn<Row>[] = [
  { key: 'name', title: '品名', width: 100, editor: { type: 'text' } },
  { key: 'amount', title: '数量', width: 100, editor: { type: 'number' } },
  { key: 'code', title: '番号', width: 100, editor: { type: 'text' } },
  { key: 'owner', title: '担当', width: 100, ai: { read: (row) => row.owner.name } },
];

const setup = (
  gridProps: Partial<SpreadsheetGridProps<Row>> = {},
  toolOptions: Partial<GridAgentToolsOptions<Row>> = {},
  initial: Row[] = [1, 2, 3].map(makeRow),
) => {
  const ref = createRef<SpreadsheetGridHandle<Row>>();
  const columns = gridProps.columns ?? baseColumns;
  let rows = initial;
  const App = () => {
    const [value, setValue] = useState(initial);
    rows = value;
    return (
      <SpreadsheetGrid<Row>
        ref={ref}
        height={300}
        rowKeyGetter={(row) => row.id}
        {...gridProps}
        rows={value}
        columns={columns}
        onRowsChange={setValue}
      />
    );
  };
  const view = render(<App />);
  const tools = createGridAgentTools({ grid: ref, columns, name: 't', readRows: true, editCells: true, ...toolOptions });
  return { ref, tools, view, rows: () => rows };
};
const call = async (tools: GridAgentTools, name: string, input: unknown) => {
  let output: unknown;
  await act(async () => {
    output = await tools.execute(`t_${name}`, input);
  });
  return output as Record<string, unknown>;
};
const find = (conditions: { column: string; op: string; values: unknown[] }[], rest: Record<string, unknown> = {}) => ({
  where: conditions,
  totals: null,
  groupBy: null,
  start: 0,
  count: 5,
  columns: null,
  ...rest,
});

describe('find_rows の数え方', () => {
  it('R3-01: ai.read の文字と違う内部の値では比べず、数にできない文字は notCompared で知らせる', async () => {
    const columns: GridColumn<Row>[] = [
      { key: 'name', title: '品名', width: 100 },
      { key: 'amount', title: '残り', width: 100, ai: { read: (row) => (row.amount > 20 ? '在庫なし' : `あと ${row.amount} 個`) } },
    ];
    const { tools } = setup({ columns });
    const result = await call(tools, 'find_rows', find([{ column: 'amount', op: 'greaterThan', values: ['15'] }]));
    expect(result).toMatchObject({ ok: true, matched: 1, notCompared: { columns: { amount: 1 } } });
  });

  it('R3-10: 長い文字の後ろにあることばも見つかり、返す文字は切る', async () => {
    const long = `${'あ'.repeat(3000)}至急`;
    const { tools } = setup({}, {}, [{ ...makeRow(1), name: long }, makeRow(2)]);
    const result = await call(tools, 'find_rows', find([{ column: 'name', op: 'contains', values: ['至急'] }], {}));
    expect(result).toMatchObject({ ok: true, matched: 1 });
    expect(JSON.stringify(result).length).toBeLessThan(3000);
  });

  it('R3-15: 集計の列で親だけが当たったときは、合計から外したことを知らせる', async () => {
    const columns: GridColumn<Row>[] = [
      { key: 'name', title: '品名', width: 100 },
      { key: 'amount', title: '数量', width: 100, aggFunc: 'sum' },
    ];
    const { tools } = setup(
      { columns, treeData: { getParentKey: (row) => row.parent ?? null, column: 'name' } },
      {},
      [makeRow(1), { ...makeRow(2), parent: 'r1' }, { ...makeRow(3), parent: 'r1' }],
    );
    const result = await call(tools, 'find_rows', find([{ column: 'name', op: 'equals', values: ['品1'] }], { totals: ['amount'] }));
    expect(result).toMatchObject({ ok: true, matched: 1, totals: { amount: { cells: 0 } } });
    expect(result.totalsNote).toContain('1 of the matched rows');
  });
});

describe('serverSide の表の find_rows', () => {
  const serverSetup = (total: number, maxCachedBlocks: number) => {
    const getRows = vi.fn(async ({ startIndex, endIndex }: { startIndex: number; endIndex: number }) => ({
      rows: Array.from({ length: Math.min(endIndex, total) - startIndex }, (_, index) => makeRow(startIndex + index)),
      totalRowCount: total,
    }));
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const dataSource = { getRows, initialRowCount: total, blockSize: 50, maxCachedBlocks } satisfies ServerSideDataSource<Row>;
    const view = render(
      <SpreadsheetGrid<Row>
        ref={ref}
        height={300}
        rowKeyGetter={(row) => row.id}
        dataSource={dataSource}
        columns={baseColumns}
      />,
    );
    const tools = createGridAgentTools({ grid: ref, columns: baseColumns, name: 't', readRows: true });
    return { ref, view, tools, getRows };
  };

  it('R3-03 / R3-04: キャッシュから外れた行も ai.read の文字で読み、20 回を超えて読み、表を動かさない', async () => {
    const { tools, view, getRows } = serverSetup(2500, 6);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    const scroller = view.container.querySelector('.ssg-scroll-container') as HTMLElement;
    const before = scroller.scrollTop;
    const result = await call(tools, 'find_rows', find([{ column: 'owner', op: 'contains', values: ['担当'] }]));
    expect(result).toMatchObject({ ok: true, matched: 2500 });
    expect(result.unreadable).toBeUndefined();
    expect(scroller.scrollTop).toBe(before);
    expect(getRows.mock.calls.length).toBeLessThanOrEqual(51);
    // 見えている行はキャッシュから外れていない。
    expect(view.container.querySelector('[data-row-key="r0"]')).not.toBeNull();
  }, 30_000);

  // 追加(2.8.1 / 2.8.0 の総点検 V1-12)。
  it.each<[string, (grid: SpreadsheetGridHandle<Row>, db: { rows: Row[] }) => void, { matched: number; sum: number }]>([
    ['取り直しで先頭に行が増える', (grid, db) => {
      db.rows = [...Array.from({ length: 30 }, (_, n) => ({ ...makeRow(5000 + n), amount: 1 })), ...db.rows];
      grid.refreshServerSide();
    }, { matched: 630, sum: 30 + (600 * 601 * 10) / 2 }],
    ['取り直しで先頭の行が消える', (grid, db) => {
      db.rows = db.rows.slice(100);
      grid.refreshServerSide();
    }, { matched: 500, sum: (600 * 601 * 10) / 2 - (100 * 101 * 10) / 2 }],
    ['並べ替え', (grid) => grid.applyState({ sort: [{ columnKey: 'amount', direction: 'desc' }] }), { matched: 600, sum: (600 * 601 * 10) / 2 }],
    ['読んだ行のセルの編集', (grid) => {
      grid.setCellValues([{ rowKey: 'r1', columnKey: 'amount', value: 1010 }]);
    }, { matched: 600, sum: (600 * 601 * 10) / 2 + 1000 }],
  ])('V1-12: find_rows の途中で表が変わったら(%s)、混ざった件数や合計を返さず、新しい表で数え直す', async (_name, change, expected) => {
    const db = { rows: Array.from({ length: 600 }, (_, n) => makeRow(n + 1)) };
    let calls = 0;
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const dataSource: ServerSideDataSource<Row> = {
      initialRowCount: 600,
      blockSize: 50,
      getRows: async ({ startIndex, endIndex, query }) => {
        calls += 1;
        if (calls === 8) {
          setTimeout(() => change(ref.current as SpreadsheetGridHandle<Row>, db), 0);
        }
        await new Promise((resolve) => setTimeout(resolve, 5));
        const rows = query.sort?.[0]?.direction === 'desc' ? [...db.rows].reverse() : db.rows;
        return { rows: rows.slice(startIndex, endIndex), totalRowCount: rows.length };
      },
      updateRows: async ({ updates }) => {
        for (const update of updates) {
          db.rows = db.rows.map((row) => (row.id === update.rowKey ? update.row : row));
        }
      },
    };
    render(
      <SpreadsheetGrid<Row>
        ref={ref}
        rows={[]}
        columns={baseColumns.map((column) => ({ ...column, sortable: true }))}
        rowKeyGetter={(row) => row.id}
        height={300}
        dataSource={dataSource}
      />,
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    const tools = createGridAgentTools<Row>({ grid: ref, columns: baseColumns, name: 't', readRows: true });
    expect(await call(tools, 'find_rows', { where: [], totals: ['amount'], groupBy: null, start: 0, count: 0, columns: null })).toMatchObject({
      ok: true,
      matched: expected.matched,
      totals: { amount: { sum: expected.sum } },
    });
    expect(calls).toBeGreaterThan(8);
  });

  it('R3-04: 上限を超える件数の表は、読み込む前に断る', async () => {
    const { tools, getRows } = serverSetup(200_000, 6);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    const calls = getRows.mock.calls.length;
    expect(await call(tools, 'find_rows', find([]))).toMatchObject({ ok: false, error: expect.stringContaining('more than') });
    expect(getRows.mock.calls.length).toBe(calls);
  });
});

describe('変更を読む・戻す道具', () => {
  const columns: GridColumn<Row>[] = [...baseColumns, { key: 'cost', title: '原価', width: 100, exportable: false, editor: { type: 'number' } }];
  const changes = (options: Partial<GridAgentToolsOptions<Row>> = {}) =>
    setup({ columns, trackChanges: { rows: true } }, options);

  it('R3-02: エクスポートに出さない列の中身は返さず、数と列の名前だけを知らせる', async () => {
    const { tools, ref } = changes();
    await act(async () => {
      ref.current?.setCellValues([{ rowKey: 'r1', columnKey: 'cost', value: 98765 }]);
    });
    const result = await call(tools, 'read_changes', { start: null, count: null });
    expect(JSON.stringify(result)).not.toContain('98765');
    expect(result).toMatchObject({ ok: true, notReadable: { columns: ['cost'] } });
    expect(JSON.stringify(result)).toContain('"hiddenCells":1');
  });

  it('R3-08: rowKeys の書き忘れでは何も戻さず、null ならすべて戻す', async () => {
    const { tools, ref, rows } = changes();
    await act(async () => {
      ref.current?.setCellValues([{ rowKey: 'r1', columnKey: 'name', value: '直した' }]);
    });
    expect(await call(tools, 'revert_changes', {})).toMatchObject({ ok: false });
    expect(rows()[0]?.name).toBe('直した');
    expect(await call(tools, 'revert_changes', { rowKeys: null })).toMatchObject({ ok: true });
    expect(rows()[0]?.name).toBe('品1');
  });

  it('R3-07: 聞いている間に足した行へ書き足したら、その行を消さない', async () => {
    const holder: { ref?: RefObject<SpreadsheetGridHandle<Row> | null> } = {};
    const { tools, ref, rows } = changes({
      confirm: async () => {
        flushSync(() => void holder.ref?.current?.setCellValues([{ rowKey: 'new', columnKey: 'name', value: '打ち足した' }]));
        await new Promise((resolve) => setTimeout(resolve, 20));
        return true;
      },
    });
    holder.ref = ref;
    await act(async () => {
      ref.current?.applyRows((prev) => [...prev, { ...makeRow(9), id: 'new', name: '' }]);
    });
    expect(await call(tools, 'revert_changes', { rowKeys: null })).toMatchObject({ ok: false });
    expect(rows().find((row) => row.id === 'new')?.name).toBe('打ち足した');
  });
});

describe('set_cells と確認', () => {
  it('R3-09: value の書き忘れとオブジェクトの値は書かない(null は空にする)', async () => {
    const { tools, rows } = setup();
    expect(await call(tools, 'set_cells', { edits: [{ rowKey: 'r1', column: 'name' }] })).toMatchObject({ ok: false });
    expect(await call(tools, 'set_cells', { edits: [{ rowKey: 'r1', column: 'name', value: { id: 1 } }] })).toMatchObject({ ok: false });
    expect(rows()[0]?.name).toBe('品1');
    expect(await call(tools, 'set_cells', { edits: [{ rowKey: 'r1', column: 'name', value: null }] })).toMatchObject({ ok: true });
    expect(rows()[0]?.name).toBe('');
  });

  it('R3-14: 聞いている間に人が直したセルは上書きしない', async () => {
    const holder: { ref?: RefObject<SpreadsheetGridHandle<Row> | null> } = {};
    const { tools, ref, rows } = setup(
      {},
      {
        confirm: async () => {
          flushSync(() => void holder.ref?.current?.setCellValues([{ rowKey: 'r1', columnKey: 'name', value: '人が直した' }]));
          await new Promise((resolve) => setTimeout(resolve, 20));
          return true;
        },
      },
    );
    holder.ref = ref;
    const result = await call(tools, 'set_cells', { edits: [{ rowKey: 'r1', column: 'name', value: 'AI' }] });
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining('changed while the user was asked') });
    expect(rows()[0]?.name).toBe('人が直した');
  });

  it('R3-12: 道具を作った後に confirm が無くなったら、聞かずに書くことはしない', async () => {
    const holder: { tools?: GridAgentTools } = {};
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const rows = [makeRow(1)];
    const onRowsChange = vi.fn();
    const options: { confirm?: () => boolean } = { confirm: () => true };
    const App = () => {
      holder.tools = useGridAgentTools({ grid: ref, columns: baseColumns, name: 't', readRows: true, editCells: true, ...options });
      return (
        <SpreadsheetGrid<Row> ref={ref} height={300} rowKeyGetter={(row) => row.id} rows={rows} columns={baseColumns} onRowsChange={onRowsChange} />
      );
    };
    const view = render(<App />);
    const kept = holder.tools as GridAgentTools;
    delete options.confirm;
    view.rerender(<App />);
    expect(await call(kept, 'set_cells', { edits: [{ rowKey: 'r1', column: 'name', value: 'AI' }] })).toMatchObject({ ok: false });
    expect(onRowsChange).not.toHaveBeenCalled();
  });

  it('R3-13: onToolCall が投げても、書けた結果をそのまま返す', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { tools, rows } = setup({}, {
      onToolCall: () => {
        throw new Error('log failed');
      },
    });
    expect(await call(tools, 'set_cells', { edits: [{ rowKey: 'r1', column: 'name', value: 'AI' }] })).toMatchObject({ ok: true });
    expect(rows()[0]?.name).toBe('AI');
  });
});

describe('スキーマと検査', () => {
  it('R3-05: $ref のあるスキーマは中身へ置き換え、自分を参照する形でも止まらない', async () => {
    const input = {
      type: 'object',
      properties: { to: { $ref: '#/$defs/person', description: '渡す人' }, tree: { $ref: '#/$defs/node' } },
      required: ['to'],
      additionalProperties: false,
      $defs: {
        person: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
        node: { type: 'object', properties: { child: { $ref: '#/$defs/node' } } },
      },
    };
    const run = vi.fn(() => 'ok');
    const { tools } = setup({}, { actions: [{ name: 'hand', title: '渡す', description: 'x', rows: false, readOnly: true, input, run }] } as never);
    const tool = tools.tools.find((item) => item.name === 't_hand');
    const text = JSON.stringify(tool);
    expect(tool).toBeDefined();
    expect(text).not.toContain('$ref');
    expect(text).not.toContain('$defs');
    expect(text).toContain('"description":"渡す人"');
  });

  it('R3-18: 画面に何も出していないのに AI が文字を読むセルを知らせる', async () => {
    const columns: GridColumn<Row>[] = [
      { key: 'name', title: '品名', width: 100 },
      { key: 'code', title: '番号', width: 100, renderCell: () => null },
    ];
    const { tools, view } = setup({ columns });
    let gaps: unknown;
    await act(async () => {
      gaps = await findAiGaps(view.container, tools);
    });
    expect(gaps).toEqual([{ column: 'code', kind: 'text', screen: '', ai: '001', rowKey: 'r1' }]);
  });
});