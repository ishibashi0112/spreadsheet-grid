// 追加(1.20.0 / 行単位の編集 editMode: 'row' と validateRow、行ごとの高さ getRowHeight、列の wrapText): React 版と Solid 版を
//   同じ操作で動かして、DOM と通知が同じかを見ます。帯(保存・取消)と編集中の行の印、Tab で下書きへ書いて rows を変えないこと、
//   Enter で 1 回の onRowsChange と元に戻す 1 回、validateRow のエラーの帯と欄の印、Escape と帯のボタン、ハンドルの stopRowEdit、
//   まとめて書く操作(Delete・setCellValues)の行の検査と下書きへの回し方、行ごとの高さ(固定行も)と折り返すセル。
import { beforeAll, describe, it } from 'vitest';
import { fireEvent } from '@solidjs/testing-library';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import { expectParity, type ParityContext } from './harness';

type Row = { id: number; name: string; qty: number | null; memo: string };

const makeRows = (): Row[] => [
  { id: 1, name: 'alpha', qty: 1, memo: '' },
  { id: 2, name: 'beta', qty: 2, memo: '' },
  { id: 3, name: 'gamma', qty: 3, memo: '' },
];

const columns = [
  { key: 'id', title: 'ID', width: 60, readOnly: true },
  { key: 'name', title: '名前', width: 120 },
  { key: 'qty', title: '数量', width: 80, editor: { type: 'number' } },
  { key: 'memo', title: 'メモ', width: 120 },
];

// 名前は必須・数量は 0 以上。
const validateRow = (row: Row) => ({
  name: row.name === '' ? '名前は必須です' : null,
  qty: row.qty !== null && row.qty < 0 ? '0 以上にしてください' : null,
});

beforeAll(() => {
  installJsdomLayoutStubs({ width: 900, height: 400 });
});

const call = (ctx: ParityContext, name: string, ...args: unknown[]) =>
  (ctx.handle()[name] as unknown as (...a: unknown[]) => unknown)(...args);

const press = async (ctx: ParityContext, label: string, init: KeyboardEventInit & { key: string }, target?: Element) => {
  let notPrevented = true;
  await ctx.act(() => {
    notPrevented = fireEvent.keyDown(target ?? ctx.shell(), init);
  });
  ctx.log(label, { prevented: !notPrevented });
};
const editorInput = (ctx: ParityContext): HTMLInputElement => {
  const element = ctx.container.querySelector<HTMLInputElement>('.ssg-cell-editor-input');
  if (!element) {
    throw new Error(`[${ctx.framework}] エディタがありません`);
  }
  return element;
};
const typeInto = async (ctx: ParityContext, text: string) => {
  await ctx.act(() => {
    fireEvent.input(editorInput(ctx), { target: { value: text } });
  });
};
const startEdit = async (ctx: ParityContext, row: number, col: number) => {
  await ctx.act(() => {
    call(ctx, 'setActiveCell', { row, col });
  });
  await press(ctx, `F2 (${row}, ${col})`, { key: 'F2' });
};
const stripButton = (ctx: ParityContext, name: 'save' | 'cancel'): HTMLElement => {
  const element = ctx.container.querySelector<HTMLElement>(`[data-ssg-row-edit-button="${name}"]`);
  if (!element) {
    throw new Error(`[${ctx.framework}] 帯の ${name} がありません`);
  }
  return element;
};
const logState = (ctx: ParityContext, label: string) => {
  ctx.log(label, {
    rows: ctx.rows().map((row) => {
      const r = row as Row;
      return [r.id, r.name, r.qty, r.memo];
    }),
    active: call(ctx, 'getActiveCell'),
    editingStrip: ctx.container.querySelector('[data-ssg-row-edit-strip]') !== null,
    editingRow: ctx.container.querySelector('.ssg-body-row--row-editing')?.getAttribute('data-row-key') ?? null,
  });
};

const props =
  (overrides: Record<string, unknown> = {}) =>
  () => ({
    rows: makeRows(),
    columns,
    rowKeyGetter: (row: Row) => row.id,
    editMode: 'row',
    height: 300,
    ...overrides,
  });

describe('React 版と同じ行単位の編集(editMode="row")', () => {
  it('帯と行の印・Tab は下書き(rows は変えない)・Enter で 1 回の onRowsChange・元に戻す 1 回', async () => {
    await expectParity({
      features: ['rowEdit'],
      props: props(),
      watch: ['onRowsChange', 'onRowEditStart', 'onRowEditStop'],
      steps: async (ctx) => {
        await startEdit(ctx, 0, 1);
        ctx.snapshot('行の編集を始めた');
        await typeInto(ctx, 'ALPHA');
        await press(ctx, 'Tab', { key: 'Tab' }, editorInput(ctx));
        logState(ctx, 'Tab の後(下書き)');
        ctx.snapshot('下書きを見せる');
        await typeInto(ctx, '9');
        await press(ctx, 'Enter', { key: 'Enter' }, editorInput(ctx));
        logState(ctx, 'Enter で保存');
        ctx.snapshot('保存した後');
        await press(ctx, 'Ctrl+Z', { key: 'z', ctrlKey: true });
        logState(ctx, '元に戻した(1 回で行ごと戻る)');
      },
    });
  });

  // 追加(2.0.1 / SS-6): 並べ替えた表で、保存した値で行が動くとき(アクティブセルは動いた行へ付いていかない)。
  it('並べ替えた表の Enter の保存で行が動いても、アクティブセルは付いていかない(SS-6)', async () => {
    await expectParity({
      features: ['rowEdit'],
      props: props({ initialState: { sort: [{ columnKey: 'qty', direction: 'asc' }] } }),
      // onActiveCellChange は見ません(中身はセル単位の確定の比べで見る)。保存で行が動いたときの onRowEditStop との順は
      //   Solid 版で逆です(1.20.0 から。どちらもイベントの後のマイクロタスクで、記録だけ = SS-7)。アクティブセルは logState で比べます。
      watch: ['onRowsChange', 'onRowEditStop'],
      steps: async (ctx) => {
        await startEdit(ctx, 0, 2);
        await typeInto(ctx, '9');
        await press(ctx, 'Enter', { key: 'Enter' }, editorInput(ctx));
        logState(ctx, 'Enter で保存(行は最後へ)');
        ctx.snapshot('保存した後');
      },
    });
  });

  it('validateRow のエラーの帯と欄の印・保存できない・Escape で取り消す', async () => {
    await expectParity({
      features: ['rowEdit'],
      props: props({ validateRow }),
      watch: ['onRowsChange', 'onRowEditStop'],
      steps: async (ctx) => {
        await startEdit(ctx, 1, 1);
        await typeInto(ctx, '');
        await press(ctx, 'Tab', { key: 'Tab' }, editorInput(ctx));
        await typeInto(ctx, '-5');
        await press(ctx, 'Enter', { key: 'Enter' }, editorInput(ctx));
        logState(ctx, 'エラーで保存できない');
        ctx.snapshot('エラーの帯と赤い欄');
        // 帯のエラーを押すとその欄へ。
        await ctx.act(() => {
          const message = ctx.container.querySelectorAll<HTMLElement>('.ssg-row-edit-strip-error')[1];
          if (!message) {
            throw new Error(`[${ctx.framework}] 帯のエラーがありません`);
          }
          fireEvent.click(message);
        });
        logState(ctx, 'エラーを押した');
        await press(ctx, 'Escape(エディタ)', { key: 'Escape' }, editorInput(ctx));
        await press(ctx, 'Escape(行)', { key: 'Escape' });
        logState(ctx, 'Escape で取り消した');
        ctx.snapshot('取り消した後');
      },
    });
  });

  // 追加(2.0.2 / 総点検 P1-03): 通らない行のまま見出しのフィルター欄を押すと、欄は開かずに帯の「保存」へフォーカスを移す。
  it('通らない行のまま見出しのフィルター欄を押すと、帯の「保存」へフォーカスが移り、打った文字がセルに入らない', async () => {
    await expectParity({
      features: ['rowEdit', 'filtering', 'headerFilters'],
      props: props({
        validateRow,
        headerFilters: true,
        columns: columns.map((column) => (column.key === 'memo' ? { ...column, filterType: 'text' } : column)),
      }),
      watch: ['onRowsChange', 'onRowEditStop'],
      steps: async (ctx) => {
        await startEdit(ctx, 1, 1);
        await typeInto(ctx, '');
        const filterInput = ctx.container.querySelector<HTMLInputElement>(
          '[data-ssg-header-filter-key="memo"] input.ssg-header-filter-input',
        );
        if (!filterInput) {
          throw new Error(`[${ctx.framework}] 見出しのフィルター欄がありません`);
        }
        let allowed = true;
        await ctx.act(() => {
          const down = fireEvent.pointerDown(filterInput, { button: 0, pointerId: 1, isPrimary: true });
          const mouse = fireEvent.mouseDown(filterInput, { button: 0 });
          fireEvent.pointerUp(filterInput, { button: 0, pointerId: 1, isPrimary: true });
          fireEvent.mouseUp(filterInput, { button: 0 });
          fireEvent.click(filterInput, { button: 0 });
          allowed = down && mouse;
        });
        await ctx.act(() => new Promise((resolve) => setTimeout(resolve, 30)));
        const save = stripButton(ctx, 'save');
        if (allowed || ctx.container.querySelector('.ssg-cell-editor-input') !== null || document.activeElement !== save) {
          throw new Error(`[${ctx.framework}] 帯の「保存」へフォーカスが移っていない`);
        }
        ctx.log('止めた', { allowed, focus: document.activeElement === save ? 'save' : document.activeElement?.className });
        // 打った文字はセルに入らない(帯のボタンには文字が入らない)。
        await press(ctx, 'g', { key: 'g' }, save);
        logState(ctx, '見出しの欄を押した後');
        // 文字の後の Space(変換)/ Enter では「保存」を押さない(別視点の見直し)。
        await press(ctx, 'Space', { key: ' ' }, save);
        await ctx.act(() => {
          fireEvent.click(save, { detail: 0 });
        });
        await press(ctx, 'Enter', { key: 'Enter' }, save);
        await ctx.act(() => {
          fireEvent.click(save, { detail: 0 });
        });
        await ctx.act(() => new Promise((resolve) => setTimeout(resolve, 30)));
        ctx.log('文字の後の Space / Enter', {
          editor: ctx.container.querySelector('.ssg-cell-editor-input') !== null,
          focus: document.activeElement === save ? 'save' : document.activeElement?.className,
        });
      },
    });
  });

  it('帯の「保存」「取消」とハンドルの stopRowEdit', async () => {
    await expectParity({
      features: ['rowEdit'],
      props: props(),
      watch: ['onRowsChange', 'onRowEditStop'],
      steps: async (ctx) => {
        await startEdit(ctx, 0, 3);
        await typeInto(ctx, 'メモ 1');
        await ctx.act(() => {
          fireEvent.click(stripButton(ctx, 'save'));
        });
        logState(ctx, '帯の保存');
        await startEdit(ctx, 1, 3);
        await typeInto(ctx, '捨てる');
        await ctx.act(() => {
          fireEvent.click(stripButton(ctx, 'cancel'));
        });
        logState(ctx, '帯の取消');
        await startEdit(ctx, 2, 1);
        await typeInto(ctx, 'GAMMA');
        await ctx.act(() => {
          ctx.log('stopRowEdit()', call(ctx, 'stopRowEdit'));
        });
        logState(ctx, 'stopRowEdit で保存');
        await startEdit(ctx, 2, 1);
        await typeInto(ctx, 'xxx');
        await ctx.act(() => {
          ctx.log('stopRowEdit({ cancel: true })', call(ctx, 'stopRowEdit', { cancel: true }));
        });
        logState(ctx, 'stopRowEdit で取り消し');
        ctx.snapshot('終わり');
      },
    });
  });

  it('まとめて書く操作: Delete は行の検査で書かない・編集中の行への setCellValues は下書きへ', async () => {
    await expectParity({
      features: ['rowEdit'],
      props: props({ validateRow, enableRangeSelection: true }),
      watch: ['onRowsChange'],
      steps: async (ctx) => {
        // 名前を消すと検査を通らないので書かない(数量は書ける)。
        await ctx.act(() => {
          call(ctx, 'selectRange', { start: { row: 0, col: 1 }, end: { row: 1, col: 2 } });
        });
        await press(ctx, 'Delete', { key: 'Delete' });
        logState(ctx, 'Delete の後');
        ctx.snapshot('Delete の後');
        await startEdit(ctx, 2, 3);
        await typeInto(ctx, '下書き');
        await press(ctx, 'Tab', { key: 'Tab' }, editorInput(ctx));
        await ctx.act(() => {
          ctx.log(
            'setCellValues(編集中の行)',
            call(ctx, 'setCellValues', [{ rowKey: 3, columnKey: 'qty', value: 30 }]),
          );
        });
        logState(ctx, 'setCellValues の後(下書きに入る)');
        ctx.snapshot('下書きに入った');
      },
    });
  });
});

describe('React 版と同じ serverSide とページ送りの行の編集(1.20.0 の見直し)', () => {
  it('2 ページ目の編集中の行への setCellValues は下書きへ・保存で updateRows 1 回・ほかのページの行はそのまま書く', async () => {
    const all: Row[] = Array.from({ length: 6 }, (_, i) => ({ id: i + 1, name: `r${i + 1}`, qty: i, memo: '' }));
    const updates: unknown[] = [];
    await expectParity({
      features: ['rowEdit', 'serverSide', 'pagination'],
      watch: ['onRowEditStop'],
      controlledRows: false,
      props: () => ({
        columns,
        rowKeyGetter: (row: Row) => row.id,
        editMode: 'row',
        height: 300,
        motion: 'off',
        showSaveStatus: false,
        pagination: { pageSize: 2 },
        dataSource: {
          getRows: async (params: { startIndex: number; endIndex: number }) => ({
            rows: all.slice(params.startIndex, params.endIndex),
            totalRowCount: all.length,
          }),
          updateRows: async (params: { updates: { rowKey: unknown; row: Row }[] }) => {
            updates.push(params.updates.map((update) => ({ rowKey: update.rowKey, row: update.row })));
          },
        },
      }),
      steps: async (ctx) => {
        updates.length = 0;
        await ctx.act(() => {}, 100);
        await ctx.act(() => {
          call(ctx, 'setPage', 1);
        }, 100);
        await startEdit(ctx, 2, 1);
        await typeInto(ctx, 'draft');
        await press(ctx, 'Tab', { key: 'Tab' }, editorInput(ctx));
        await ctx.act(() => {
          ctx.log(
            'setCellValues(編集中の行とほかのページの行)',
            call(ctx, 'setCellValues', [
              { rowKey: 3, columnKey: 'memo', value: 'from api' },
              { rowKey: 6, columnKey: 'memo', value: 'other page' },
            ]),
          );
        }, 50);
        ctx.log('updateRows(保存の前)', JSON.stringify(updates));
        ctx.snapshot('下書きに入った');
        await ctx.act(() => {
          ctx.log('stopRowEdit()', call(ctx, 'stopRowEdit'));
        }, 50);
        ctx.log('updateRows(保存の後)', JSON.stringify(updates));
        ctx.snapshot('保存した後');
      },
    });
  });
});

describe('React 版と同じ行ごとの高さ(getRowHeight)と折り返す列(wrapText)', () => {
  it('行ごとの高さ・固定行の高さ・折り返すセル・背の高い行の揃え', async () => {
    await expectParity({
      features: ['rowHeights', 'pinnedRows'],
      props: () => ({
        rows: makeRows(),
        columns: [
          { key: 'id', title: 'ID', width: 60, readOnly: true },
          { key: 'name', title: '名前', width: 120, wrapText: true },
          { key: 'qty', title: '数量', width: 80, verticalAlign: 'top' },
          { key: 'memo', title: 'メモ', width: 120 },
        ],
        rowKeyGetter: (row: Row) => row.id,
        height: 300,
        pinnedTopRows: [{ id: 900, name: '上', qty: null, memo: '' }],
        pinnedBottomRows: [{ id: 901, name: '下', qty: null, memo: '' }],
        getRowHeight: (row: Row, ctx: { pinned?: string }) =>
          ctx.pinned === 'top' ? 48 : row.id === 2 ? 72 : row.id === 3 ? 20 : null,
      }),
      steps: async (ctx) => {
        ctx.snapshot('行ごとの高さ');
        await ctx.setProps({ getRowHeight: (row: Row) => (row.id === 1 ? 60 : null) });
        ctx.snapshot('getRowHeight を替えた');
        await ctx.setProps({ verticalAlign: 'top' });
        ctx.snapshot('verticalAlign top');
      },
    });
  });
});