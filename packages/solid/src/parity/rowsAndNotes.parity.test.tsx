// 追加(2.2.0 / 行の追加と削除・メモの書き込み): React 版と Solid 版のハンドルの insertRows / deleteRows / getCellNotes /
//   setCellNotes と getCapabilities を同じ操作で動かし、DOM・通知・結果が同じかを見ます。
import { beforeAll, describe, expect, it } from 'vitest';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import type { GridColumn } from '../index';
import { expectParity, type ParityContext } from './harness';

type Row = { id: number; name: string; qty: number; status: string };
type Note = { rowKey: number; columnKey: string; text: string; readOnly?: boolean };

beforeAll(() => {
  installJsdomLayoutStubs({ width: 900, height: 400 });
});

const makeRows = (): Row[] => [
  { id: 1, name: 'ボルト', qty: 10, status: 'ok' },
  { id: 2, name: 'ナット', qty: 4, status: 'ok' },
  { id: 3, name: 'ワッシャー', qty: 0, status: 'hold' },
];

const columns: GridColumn<Row>[] = [
  { key: 'name', title: '品名', width: 140 },
  { key: 'qty', title: '数量', width: 90, editor: { type: 'number', min: 0 }, validationMode: 'reject' },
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
];

const call = (ctx: ParityContext, name: string, ...args: unknown[]) =>
  (ctx.handle()[name] as unknown as (...a: unknown[]) => unknown)(...args);
const rowsOf = (ctx: ParityContext) => (ctx.rows() as Row[]).map((row) => `${row.id}:${row.name}:${row.qty}:${row.status}`).join(' ');

describe('React 版と同じ行の追加と削除・メモの書き込み', () => {
  it('insertRows・deleteRows・元に戻す・変更の追跡の印・選んだセル', async () => {
    let nextId = 100;
    await expectParity({
      features: ['changeTracking'],
      watch: ['onRowsChange', 'onChangesChange', 'onActiveCellChange'],
      // 1 回の操作で別々の通知(onChangesChange と onActiveCellChange)が呼ばれる順番は React 版と違う(docs/solid/README.md
      //   「残した違い(通知の順番)」)。
      callOrder: 'byName',
      props: () => ({
        rows: makeRows(),
        columns,
        rowKeyGetter: (row: Row) => row.id,
        trackChanges: { rows: true },
        createRow: () => ({ id: nextId++, name: '', qty: 0, status: 'ok' }),
        height: 300,
      }),
      steps: async (ctx) => {
        nextId = 100;
        ctx.log('getCapabilities', call(ctx, 'getCapabilities'));
        await ctx.act(() => {
          const result = call(ctx, 'insertRows', {
            values: [{ name: 'スペーサー', qty: '１２', status: '保留' }, { qty: -1, status: 'lost', nope: 1 }],
            after: 1,
          }) as { inserted: number; skipped: unknown[] };
          expect([result.inserted, result.skipped.length]).toEqual([2, 3]);
          ctx.log('insertRows', result);
        });
        ctx.log('行', rowsOf(ctx));
        ctx.snapshot('2 行を足した(追加の印・足した行を選ぶ)');
        await ctx.act(() => {
          ctx.log('insertRows dryRun', call(ctx, 'insertRows', { count: 2, dryRun: true }));
          ctx.log('insertRows tooMany', call(ctx, 'insertRows', { count: 1001 }));
        });
        await ctx.act(() => {
          const result = call(ctx, 'deleteRows', [3, 2, 3, 99]) as { deleted: number };
          expect(result.deleted).toBe(2);
          ctx.log('deleteRows', result);
        });
        ctx.log('行', rowsOf(ctx));
        ctx.snapshot('2 行を消した');
        await ctx.act(() => {
          call(ctx, 'undo');
        });
        ctx.log('行', rowsOf(ctx));
        await ctx.act(() => {
          call(ctx, 'undo');
        });
        ctx.log('行', rowsOf(ctx));
        ctx.snapshot('元に戻す 2 回で元どおり');
      },
    });
  });

  it('読み込み中と読み取り専用では足さず消さない', async () => {
    await expectParity({
      watch: ['onRowsChange'],
      props: () => ({
        rows: makeRows(),
        columns,
        rowKeyGetter: (row: Row) => row.id,
        createRow: () => ({ id: 100, name: '', qty: 0, status: 'ok' }),
        loading: true,
        height: 300,
      }),
      steps: async (ctx) => {
        await ctx.act(() => {
          ctx.log('loading insertRows', call(ctx, 'insertRows'));
          ctx.log('loading deleteRows', call(ctx, 'deleteRows', [1]));
        });
        await ctx.setProps({ loading: false, readOnly: true });
        await ctx.act(() => {
          ctx.log('readOnly getCapabilities', call(ctx, 'getCapabilities'));
          ctx.log('readOnly insertRows', call(ctx, 'insertRows'));
          ctx.log('readOnly deleteRows', call(ctx, 'deleteRows', [1]));
        });
        ctx.log('行', rowsOf(ctx));
      },
    });
  });

  it('行のキーの無い表は、前の変更が描かれるまで次の追加・削除を止める(2.2.0 の見直し R1-02)', async () => {
    let nextId = 100;
    await expectParity({
      watch: ['onRowsChange'],
      props: () => ({
        rows: makeRows(),
        columns,
        createRow: () => ({ id: nextId++, name: '', qty: 0, status: 'ok' }),
        height: 300,
      }),
      steps: async (ctx) => {
        nextId = 100;
        await ctx.act(() => {
          ctx.log('deleteRows 1', call(ctx, 'deleteRows', [0]));
          const second = call(ctx, 'deleteRows', [0]) as { deleted: number; reason?: string };
          expect([second.deleted, second.reason]).toEqual([0, 'busy']);
          ctx.log('deleteRows 2', second);
        });
        ctx.log('行', rowsOf(ctx));
        await ctx.act(() => {
          ctx.log('insertRows 1', call(ctx, 'insertRows', { values: [{ qty: 5, status: 'nope' }], after: 0 }));
          const second = call(ctx, 'insertRows', { after: 0 }) as { inserted: number; reason?: string };
          expect([second.inserted, second.reason]).toEqual([0, 'busy']);
          ctx.log('insertRows 2', second);
        });
        ctx.log('行', rowsOf(ctx));
      },
    });
  });

  it('getCellNotes・setCellNotes(前の変更を重ねた通知・理由・dryRun)', async () => {
    let pending: Note[] | null = null;
    const onCellNotesChange = (next: Note[]) => {
      pending = next;
    };
    await expectParity({
      features: ['cellNotes'],
      watch: ['onCellNotesChange'],
      props: () => ({
        rows: makeRows(),
        columns,
        rowKeyGetter: (row: Row) => row.id,
        cellNotes: [
          { rowKey: 1, columnKey: 'name', text: '確認中' },
          { rowKey: 3, columnKey: 'qty', text: '数え直す', readOnly: true },
        ],
        onCellNotesChange,
        height: 300,
      }),
      steps: async (ctx) => {
        ctx.log('getCellNotes', call(ctx, 'getCellNotes'));
        ctx.log('getCapabilities', call(ctx, 'getCapabilities'));
        await ctx.act(() => {
          ctx.log(
            'setCellNotes dryRun',
            call(ctx, 'setCellNotes', [{ rowKey: 2, columnKey: 'qty', text: '多い' }], { dryRun: true }),
          );
          ctx.log(
            'setCellNotes',
            call(ctx, 'setCellNotes', [
              { rowKey: 2, columnKey: 'qty', text: '多い' },
              { rowKey: 1, columnKey: 'name', text: '確認済み' },
              { rowKey: 1, columnKey: 'status', text: '' },
              { rowKey: 3, columnKey: 'qty', text: '直す' },
              { rowKey: 9, columnKey: 'name', text: 'x' },
              { rowKey: 2, columnKey: 'nope', text: 'x' },
            ]),
          );
        });
        if (pending !== null) {
          const next = pending;
          pending = null;
          await ctx.setProps({ cellNotes: next, onCellNotesChange });
        }
        ctx.log('getCellNotes', call(ctx, 'getCellNotes'));
        ctx.snapshot('メモを書いた(印)');
        await ctx.act(() => {
          ctx.log('setCellNotes delete', call(ctx, 'setCellNotes', [{ rowKey: 2, columnKey: 'qty', text: '' }]));
        });
        if (pending !== null) {
          const next = pending;
          pending = null;
          await ctx.setProps({ cellNotes: next, onCellNotesChange });
        }
        ctx.log('getCellNotes', call(ctx, 'getCellNotes'));
        ctx.log('canUndo', call(ctx, 'canUndo'));
      },
    });
  });
});