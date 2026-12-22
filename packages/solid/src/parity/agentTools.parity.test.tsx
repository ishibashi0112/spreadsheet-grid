// 追加(1.14.0 / エージェントの道具): React 版と Solid 版のハンドルの getRowCounts / getRowKey / setCellValues /
//   getExportData の rows と、/ai の createGridAgentTools の道具を同じ操作で動かし、DOM・通知・結果が同じかを見ます。
import { beforeAll, describe, expect, it } from 'vitest';
import { findAiGaps, installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import { createGridAgentTools, type GridAgentAction, type GridAgentTarget } from '../ai';
import type { GridColumn } from '../index';
import { expectParity, type ParityContext } from './harness';

type Row = { id: string; name: string; qty: number; status: string; tags: string[] };

beforeAll(() => {
  installJsdomLayoutStubs({ width: 900, height: 400 });
});

const makeRows = (): Row[] => [
  { id: 'A-1', name: 'ボルト', qty: 10, status: 'ok', tags: [] },
  { id: 'A-2', name: 'ナット', qty: 4, status: 'ok', tags: ['x'] },
  { id: 'A-3', name: 'ワッシャー', qty: 0, status: 'hold', tags: [] },
];

const columns: GridColumn<Row>[] = [
  { key: 'id', title: '品番', width: 80, readOnly: true },
  { key: 'name', title: '品名', width: 140, filterType: 'textSet' },
  { key: 'qty', title: '数量', width: 90, filterType: 'numberSet', editor: { type: 'number', min: 0 }, validationMode: 'reject' },
  {
    key: 'status',
    title: '状態',
    width: 100,
    editor: {
      type: 'select',
      options: [
        { value: 'ok', label: '通常' },
        { value: 'hold', label: '保留' },
      ],
    },
  },
  {
    key: 'tags',
    title: 'タグ',
    width: 120,
    editor: {
      type: 'select',
      multiple: true,
      options: [
        { value: 'x', label: 'X' },
        { value: 'y', label: 'Y' },
      ],
    },
  },
];

const call = (ctx: ParityContext, name: string, ...args: unknown[]) =>
  (ctx.handle()[name] as unknown as (...a: unknown[]) => unknown)(...args);

const props = (overrides: Record<string, unknown> = {}) => () => ({
  rows: makeRows(),
  columns,
  rowKeyGetter: (row: Row) => row.id,
  trackChanges: true,
  enableColumnFilter: true,
  height: 300,
  ...overrides,
});

describe('React 版と同じエージェントの道具', () => {
  it('setCellValues・getRowCounts・getRowKey・getExportData の rows', async () => {
    await expectParity({
      features: ['export', 'changeTracking', 'multiSelect', 'filtering'],
      props: props(),
      watch: ['onRowsChange', 'onChangesChange'],
      steps: async (ctx) => {
        ctx.log('getRowCounts', call(ctx, 'getRowCounts'));
        ctx.log('getRowKey(1)', call(ctx, 'getRowKey', 1));
        await ctx.act(() => {
          const result = call(ctx, 'setCellValues', [
              { rowKey: 'A-1', columnKey: 'name', value: 'ボルト M6' },
              { rowKey: 'A-2', columnKey: 'qty', value: '１２' },
              { rowKey: 'A-3', columnKey: 'status', value: '通常' },
              { rowKey: 'A-1', columnKey: 'tags', value: ['Y', 'x'] },
              { rowKey: 'A-1', columnKey: 'id', value: 'Z' },
              { rowKey: 'A-2', columnKey: 'status', value: 'lost' },
              { rowKey: 'A-3', columnKey: 'qty', value: -5 },
              { rowKey: 'A-9', columnKey: 'name', value: 'x' },
          ]) as { written: number; skipped: unknown[] };
          // 両方とも 4 つ書いて 4 つ飛ばす(比べる前に、両方が同じく失敗していないことを確かめる)。
          expect([result.written, result.skipped.length]).toEqual([4, 4]);
          ctx.log('setCellValues', result);
        });
        ctx.snapshot('まとめて書いた(印つき)');
        ctx.log('getExportData rows', call(ctx, 'getExportData', { rows: { start: 1, count: 5 }, includeRowKeys: true }));
        await ctx.act(() => {
          call(ctx, 'undo');
        });
        ctx.snapshot('元に戻す 1 回で戻る');
      },
    });
  });

  it('createGridAgentTools の道具(見え方を読む / 変える・行へ移る・読む・書く)', async () => {
    await expectParity({
      features: ['export', 'changeTracking', 'multiSelect', 'filtering'],
      props: props(),
      watch: ['onRowsChange'],
      steps: async (ctx) => {
        const agent = createGridAgentTools<Row>({
          grid: () => ctx.handle() as unknown as GridAgentTarget,
          columns,
          name: 'parts',
          readRows: true,
          readSelection: true,
          editCells: true,
        });
        const run = async (name: string, input: unknown) => {
          await ctx.act(async () => {
            const output = await agent.execute(name, input);
            expect(output.ok, `${ctx.framework} ${name}`).toBe(true);
            ctx.log(name, output);
          });
        };
        await run('parts_get_view', {});
        await run('parts_set_view', {
          mode: 'replace',
          filters: [{ column: 'qty', op: '>', value: '1', values: null, to: null }],
          sort: [{ column: 'qty', direction: 'asc' }],
          search: null,
          hide: [],
          show: [],
        });
        ctx.snapshot('絞り込んで並べた');
        await run('parts_read_rows', { start: 0, count: 10, columns: null });
        await run('parts_find_rows', { where: [{ column: 'name', op: 'notEquals', values: [''] }], totals: null, groupBy: 'name', start: 0, count: 2, columns: null });
        await run('parts_go_to_row', { rowKey: 'A-1', index: null, column: 'status' });
        ctx.snapshot('A-1 の状態へ移った');
        await run('parts_read_selection', {});
        await run('parts_set_cells', {
          edits: [
            { rowKey: 'A-1', column: 'status', value: 'hold' },
            { rowKey: 'A-3', column: 'name', value: 'x' },
          ],
        });
        ctx.snapshot('書いた');
      },
    });
  });

  // 追加(2.2.0 / エージェントの道具を広げる): 未保存の変更を読む / 戻す・行の選択の道具。
  it('read_changes・revert_changes・select_rows と get_view の行の選択', async () => {
    await expectParity({
      features: ['export', 'changeTracking', 'multiSelect', 'filtering'],
      props: props({ enableRowSelection: true }),
      watch: ['onRowsChange', 'onRowSelectionChange'],
      steps: async (ctx) => {
        const agent = createGridAgentTools<Row>({
          grid: () => ctx.handle() as unknown as GridAgentTarget,
          columns,
          name: 'parts',
          readRows: true,
          editCells: true,
          allowRowSelection: true,
        });
        const run = async (name: string, input: unknown, pick?: (output: Record<string, unknown>) => unknown) => {
          await ctx.act(async () => {
            const output = await agent.execute(name, input);
            expect(output.ok, `${ctx.framework} ${name}`).toBe(true);
            ctx.log(name, pick ? pick(output as Record<string, unknown>) : output);
          });
        };
        await run('parts_set_cells', { edits: [{ rowKey: 'A-2', column: 'status', value: '保留' }] });
        await run('parts_read_changes', { start: 0, count: 10 });
        await run('parts_select_rows', { action: 'set', keys: ['A-1', 'A-3'] });
        await run('parts_get_view', {}, (output) => (output.view as Record<string, unknown>).rowSelection);
        ctx.snapshot('行を選んだ');
        // 戻した後の件数は描き直しの後に読む(React の act の中では親の描き直しが act の終わりまで走らないため)。
        await run('parts_revert_changes', { rowKeys: ['A-2'] }, (output) => output.undoable);
        ctx.log('getChanges after revert', (call(ctx, 'getChanges') as { rowCount: number }).rowCount);
        ctx.snapshot('戻した');
      },
    });
  });

  // 追加(2.2.0 / メモの書き込みと行の追加・削除): set_notes・add_rows・delete_rows と read_rows のメモ。
  it('set_notes・add_rows・delete_rows と read_rows のメモ', async () => {
    let nextId = 1;
    type Note = { rowKey: string; columnKey: string; text: string };
    let pending: Note[] | null = null;
    const onCellNotesChange = (next: Note[]) => {
      pending = next;
    };
    await expectParity({
      features: ['export', 'cellNotes', 'multiSelect', 'filtering'],
      props: props({
        trackChanges: false,
        createRow: () => ({ id: `N-${nextId++}`, name: '', qty: 0, status: 'ok', tags: [] }),
        cellNotes: [{ rowKey: 'A-2', columnKey: 'name', text: '確認中' }],
        onCellNotesChange,
      }),
      watch: ['onRowsChange', 'onCellNotesChange'],
      steps: async (ctx) => {
        nextId = 1;
        const agent = createGridAgentTools<Row>({
          grid: () => ctx.handle() as unknown as GridAgentTarget,
          columns,
          name: 'parts',
          readRows: true,
          editNotes: true,
          addRows: true,
          deleteRows: true,
        });
        const run = async (name: string, input: unknown, pick?: (output: Record<string, unknown>) => unknown) => {
          await ctx.act(async () => {
            const output = await agent.execute(name, input);
            expect(output.ok, `${ctx.framework} ${name}`).toBe(true);
            ctx.log(name, pick ? pick(output as Record<string, unknown>) : output);
          });
        };
        await run('parts_get_view', {}, (output) => output.allowed);
        await run('parts_read_rows', { start: 0, count: 3, columns: ['name'] });
        await run('parts_set_notes', {
          notes: [
            { rowKey: 'A-1', column: 'qty', text: '数え直す' },
            { rowKey: 'A-2', column: 'name', text: '' },
          ],
        });
        if (pending !== null) {
          const next = pending;
          pending = null;
          await ctx.setProps({ cellNotes: next, onCellNotesChange });
        }
        ctx.snapshot('メモを書いた');
        // 足した後の件数と隠れた行は描き直しの後に読む(React の act の中では親の描き直しが act の終わりまで走らないため)。
        const pickWrite = (output: Record<string, unknown>) =>
          Object.fromEntries(
            Object.entries(output).filter(([key]) => !['rowCounts', 'hidden', 'hiddenNote', 'pendingNote'].includes(key)),
          );
        await run(
          'parts_add_rows',
          {
            rows: [{ cells: [{ column: 'name', value: 'スプリング' }, { column: 'qty', value: '５' }, { column: 'status', value: 'z' }] }],
            before: 'A-2',
            after: null,
          },
          pickWrite,
        );
        ctx.log('getRowCounts', call(ctx, 'getRowCounts'));
        ctx.log('rows', (ctx.rows() as Row[]).map((row) => `${row.id}:${row.name}:${row.qty}:${row.status}`).join(' '));
        ctx.snapshot('行を足した');
        await run('parts_delete_rows', { rowKeys: ['A-3', 'N-1', 'nothing'] }, pickWrite);
        ctx.log('getRowCounts', call(ctx, 'getRowCounts'));
        ctx.log('rows', (ctx.rows() as Row[]).map((row) => row.id).join(' '));
        ctx.snapshot('行を消した');
      },
    });
  });

  // 追加(2.6.0 / カスタムした表も AI が扱えるように): 列の ai・アプリの操作・オブジェクトの値の守り・getRow・findAiGaps。
  it('カスタムした列の ai と、アプリの操作 actions', async () => {
    type Range = { min: number; max: number };
    const words: Record<string, string> = { ok: '通常品', hold: '保留品' };
    const custom = columns.map((column): GridColumn<Row> => {
      if (column.key === 'qty') {
        return {
          ...column,
          filterType: 'custom',
          filterFn: (row, filter) => {
            const { min, max } = (filter as { value: Range }).value;
            return row.qty >= min && row.qty <= max;
          },
          filterValueFormatter: (value) => `${(value as Range).min}〜${(value as Range).max}`,
          ai: {
            filter: {
              description: 'Quantity range.',
              schema: {
                type: 'object',
                properties: { min: { type: 'number' }, max: { type: 'number' } },
                required: ['min', 'max'],
                additionalProperties: false,
              },
            },
          },
        };
      }
      return column.key === 'status'
        ? { ...column, renderCell: (ctx) => words[ctx.row.status], ai: { hint: 'Stock status', read: (row) => words[row.status] } }
        : column;
    });
    // 値がオブジェクトの列(文字から作る方法を書いていないので、AI は書けない)。
    custom.push({
      key: 'maker',
      title: 'メーカー',
      width: 100,
      getValue: (row) => ({ code: row.id }) as unknown as string,
      setValue: (row, value) => ({ ...row, maker: value }) as Row,
      renderCell: (ctx) => `M-${ctx.row.id}`,
    });
    await expectParity({
      features: ['export', 'changeTracking', 'multiSelect', 'filtering'],
      props: props({ columns: custom }),
      watch: ['onRowsChange'],
      steps: async (ctx) => {
        const hold: GridAgentAction<Row> = {
          name: 'hold',
          title: '保留にする',
          description: 'Put items on hold.',
          available: (row) => row.status === 'ok' || 'もう保留です',
          run: ({ rows, rowKeys }) => {
            call(ctx, 'setCellValues', rowKeys.map((rowKey) => ({ rowKey, columnKey: 'status', value: 'hold' })));
            return rows.map((row) => row.name);
          },
        };
        const agent = createGridAgentTools<Row>({
          grid: () => ctx.handle() as unknown as GridAgentTarget,
          columns: custom,
          name: 'parts',
          readRows: true,
          editCells: true,
          confirm: (request) => {
            ctx.log('confirm', { ...request, signal: undefined });
            return true;
          },
          actions: [hold],
        });
        const run = async (name: string, input: unknown, pick?: (output: Record<string, unknown>) => unknown) => {
          await ctx.act(async () => {
            const output = await agent.execute(name, input);
            expect(output.ok, `${ctx.framework} ${name}: ${JSON.stringify(output)}`).toBe(true);
            ctx.log(name, pick ? pick(output as Record<string, unknown>) : output);
          });
        };
        ctx.log('getRow', [call(ctx, 'getRow', 'A-2'), call(ctx, 'getRow', 'nothing')]);
        await run('parts_get_view', {});
        await run('parts_read_rows', { start: 0, count: 10, columns: null });
        let gaps: unknown;
        await ctx.act(async () => {
          gaps = await findAiGaps(ctx.container, agent);
        });
        expect(gaps).toEqual([{ column: 'maker', kind: 'text', screen: 'M-A-1', ai: '', rowKey: 'A-1' }]);
        await run('parts_set_cells', {
          edits: [
            { rowKey: 'A-1', column: 'maker', value: '新しい' },
            { rowKey: 'A-1', column: 'name', value: 'ボルト M8' },
          ],
        });
        await run('parts_hold', { rowKeys: ['A-1', 'A-3', 'A-9'] }, ({ done, skipped, notFound, result }) => ({
          done,
          skipped,
          notFound,
          result,
        }));
        ctx.snapshot('書いて、保留にした');
        await run('parts_set_view', {
          mode: 'replace',
          filters: [],
          customFilters: [{ column: 'qty', value: { min: 1, max: 5 } }],
          sort: null,
          search: null,
          hide: [],
          show: [],
        });
        ctx.snapshot('自前の絞り込み');
      },
    });
  });
});