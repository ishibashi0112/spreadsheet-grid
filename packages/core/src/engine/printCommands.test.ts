// 追加(1.21.0 / 印刷): ハンドルの print() のテストです(印刷の元・行の多いときの確認と止め・見えない枠のページ・外したハンドル)。
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGridApi, type GridApiArgs } from './gridApi';
import { createExportCommands } from './exportCommands';
import { createPrintCommands, PRINT_CONFIRM_ROWS, PRINT_MAX_ROWS } from './printCommands';
import type { GridColumn, RowModel } from '../model/gridTypes.unbound';
import { createInitialGridUiState } from '../model/gridReducer';
import { createUniformRowMetrics } from '../logic/verticalGeometry';
import { createDetailIndexCache } from '../logic/detailRow';
import type { GridPaneLayout } from '../logic/geometry';
import { PRINT_FRAME_CLASS } from '../controllers/printController';
import { createAdvancedFilterStage } from './advancedFilterStage';

type Row = { id: number; name: string; amount: number; secret: string };

const columns: GridColumn<Row>[] = [
  { key: 'name', title: '担当', width: 80 },
  { key: 'amount', title: '金額', width: 80, editor: { type: 'number' } },
  { key: 'secret', title: '社内', width: 80, exportable: false },
];

const makeRows = (count: number): Row[] =>
  Array.from({ length: count }, (_, i) => ({ id: i + 1, name: `担当${i + 1}`, amount: (i + 1) * 100, secret: `s${i + 1}` }));

const makeArgs = (rows: Row[], overrides: Partial<GridApiArgs<Row>> = {}) => {
  const rowModel: RowModel<Row> = {
    getRowCount: () => rows.length,
    getRow: (i) => rows[i],
    getSourceIndex: (i) => i,
    getRowKey: (i) => rows[i]?.id ?? i,
  };
  const paneLayout: GridPaneLayout<Row> = {
    left: { pane: 'left', entries: [], totalWidth: 0 },
    center: {
      pane: 'center',
      entries: columns.map((column, logicalIndex) => ({
        column,
        logicalIndex,
        paneLocalStart: logicalIndex * 80,
        paneLocalSize: 80,
        paneLocalEnd: logicalIndex * 80 + 80,
      })),
      totalWidth: 240,
    },
    right: { pane: 'right', entries: [], totalWidth: 0 },
  };
  const shell = document.createElement('div');
  shell.className = 'ssg-shell';
  const scroller = document.createElement('div');
  shell.appendChild(scroller);
  document.body.appendChild(shell);
  const args: GridApiArgs<Row> = {
    scrollContainerRef: { current: scroller },
    dispatch: vi.fn(),
    rowModel,
    viewRowCount: rows.length,
    leafRowCount: rows.length,
    groupTree: null,
    rowMetrics: createUniformRowMetrics(rows.length, 30),
    paneLayout,
    orderedColumns: columns,
    columns,
    onColumnsChange: undefined,
    uiState: createInitialGridUiState(),
    headerHeight: 36,
    verticalScaleFactor: 1,
    leftPaneTotalWidth: 0,
    rightPaneTotalWidth: 0,
    centerLeadingWidth: 56,
    windowFirstRow: 0,
    windowLastRow: 2,
    physicalBodyHeight: 90,
    rows,
    isServerSide: false,
    serverSideRefresh: vi.fn(),
    serverSideRetryFailed: vi.fn(),
    resolvedRowKeyGetter: (row) => row.id,
    isRowExportable: undefined,
    activeToolPanelTab: null,
    openToolPanel: vi.fn(),
    closeToolPanel: vi.fn(),
    undoRows: vi.fn(),
    redoRows: vi.fn(),
    canUndoRows: () => false,
    canRedoRows: () => false,
    clearUndoHistory: vi.fn(),
    detailRowEnabled: false,
    detailIsExpandable: undefined,
    detailIndexCacheRef: { current: createDetailIndexCache() },
    moveRowByKey: vi.fn(),
    commitRowSelection: vi.fn(),
    markApiScroll: vi.fn(),
    find: { open: vi.fn(), close: vi.fn(), next: vi.fn(), prev: vi.fn() },
    ...overrides,
  };
  return { args, shell };
};

const features = { export: { createExportCommands }, print: { createPrintCommands }, advancedFilter: undefined };

// jsdom の枠の window.print は「実装されていない」ので、枠の window を読んだときに print を差し替えます。
let printSpy: ReturnType<typeof vi.fn<() => void>>;
let restoreContentWindow: () => void;
beforeEach(() => {
  printSpy = vi.fn<() => void>();
  const descriptor = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow')!;
  Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
    configurable: true,
    get(this: HTMLIFrameElement) {
      const win = descriptor.get!.call(this) as Window | null;
      if (win) {
        win.print = printSpy;
        win.focus = () => {};
      }
      return win;
    },
  });
  restoreContentWindow = () => Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', descriptor);
});
afterEach(() => {
  restoreContentWindow();
  document.body.innerHTML = '';
});

// セルの近くの案内は次のフレームで文を入れる。
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

const frameDocument = (): Document => {
  const frame = document.querySelector<HTMLIFrameElement>(`iframe.${PRINT_FRAME_CLASS}`);
  expect(frame).not.toBeNull();
  return frame!.contentDocument!;
};

describe('print()', () => {
  it('見えない枠に表と要約を書き、ブラウザの印刷の画面を開く(exportable: false の列は入れない)', async () => {
    const api = createGridApi<Row>(features);
    const { args } = makeArgs(makeRows(3));
    api.update(args);
    const result = await api.handle.print({ title: '担当の一覧' });
    expect(result).toEqual({ status: 'opened', rowCount: 3 });
    expect(printSpy).toHaveBeenCalledTimes(1);
    const doc = frameDocument();
    expect(doc.querySelector('.ssg-print-title')?.textContent).toBe('担当の一覧');
    expect(doc.querySelector('.ssg-print-summary')?.textContent).toMatch(/^3 行・印刷 \d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    expect(Array.from(doc.querySelectorAll('thead th'), (th) => th.textContent)).toEqual(['担当', '金額']);
    expect(doc.querySelectorAll('tbody tr')).toHaveLength(3);
    expect(doc.head.innerHTML).toContain('size: portrait');
  });

  // 追加(1.21.0 / 詳細フィルター): 要約の「絞り込み」に詳細フィルターを入れるのは、機能 advancedFilter があり、シェルが
  //   詳細フィルターの効く表(print.advancedFilter)と言うときだけ。
  it('詳細フィルターの効く表は要約に「詳細: …」を入れ、機能が無い・効かない表は入れない', async () => {
    const ui = createInitialGridUiState();
    const uiState = {
      ...ui,
      filters: {
        ...ui.filters,
        advancedFilter: { join: 'and' as const, items: [{ columnKey: 'name', filter: { kind: 'text' as const, value: '担当1' } }] },
      },
    };
    const withFeature = createGridApi<Row>({ ...features, advancedFilter: { createAdvancedFilterStage } });
    const on = makeArgs(makeRows(2), { uiState, print: { advancedFilter: true } });
    withFeature.update(on.args);
    await withFeature.handle.print();
    expect(frameDocument().querySelector('.ssg-print-summary')?.textContent).toContain('詳細: 担当: "担当1" を含む');
    document.body.innerHTML = '';

    const off = makeArgs(makeRows(2), { uiState, print: { advancedFilter: false } });
    withFeature.update(off.args);
    await withFeature.handle.print();
    expect(frameDocument().querySelector('.ssg-print-summary')?.textContent).not.toContain('詳細');
    document.body.innerHTML = '';

    const withoutFeature = createGridApi<Row>(features);
    const plain = makeArgs(makeRows(2), { uiState, print: { advancedFilter: true } });
    withoutFeature.update(plain.args);
    await withoutFeature.handle.print();
    expect(frameDocument().querySelector('.ssg-print-summary')?.textContent).not.toContain('詳細');
  });

  it('列を key で選べる(exportable: false の列も)・横向き・要約なし・印刷の画面を閉じたら枠を外す', async () => {
    vi.useFakeTimers();
    try {
      const api = createGridApi<Row>(features);
      api.update(makeArgs(makeRows(2)).args);
      await api.handle.print({ columns: ['secret', 'name', 'nope'], orientation: 'landscape', summary: false });
      const doc = frameDocument();
      expect(Array.from(doc.querySelectorAll('thead th'), (th) => th.textContent)).toEqual(['社内', '担当']);
      expect(doc.querySelector('.ssg-print-summary')).toBeNull();
      expect(doc.head.innerHTML).toContain('size: landscape');
      doc.defaultView!.dispatchEvent(new Event('afterprint'));
      vi.runAllTimers();
      expect(document.querySelector(`iframe.${PRINT_FRAME_CLASS}`)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("scope 'selection' は選んだ範囲(無ければ案内して 'empty')", async () => {
    const api = createGridApi<Row>(features);
    const { args, shell } = makeArgs(makeRows(5));
    api.update(args);
    expect(await api.handle.print({ scope: 'selection' })).toEqual({ status: 'empty', rowCount: 0 });
    await nextFrame();
    expect(shell.querySelector('[role="status"]')?.textContent).toBe('印刷する行がありません');
    expect(printSpy).not.toHaveBeenCalled();
    const uiState = {
      ...createInitialGridUiState(),
      selection: { type: 'cell' as const, range: { start: { row: 1, col: 0 }, end: { row: 2, col: 1 } } },
    };
    api.update({ ...args, uiState });
    expect(await api.handle.print({ scope: 'selection' })).toEqual({ status: 'opened', rowCount: 2 });
    expect(Array.from(frameDocument().querySelectorAll('tbody td'), (td) => td.textContent)).toEqual([
      '担当2',
      '200',
      '担当3',
      '300',
    ]);
  });

  it("固定行と合計行も入れる(合計行は 'view' だけ・includeTotalRow: false で外す)", async () => {
    const api = createGridApi<Row>(features);
    const { args } = makeArgs(makeRows(2), {
      pinnedRowsExport: { top: [{ id: 0, name: '目標', amount: 999, secret: '' }], bottom: [] },
      totalRowExport: { cells: new Map([['amount', { kind: 'sum' as const, value: 300 }]]), label: '合計' },
      uiState: {
        ...createInitialGridUiState(),
        selection: { type: 'cell' as const, range: { start: { row: 0, col: 0 }, end: { row: 0, col: 1 } } },
      },
    });
    api.update(args);
    await api.handle.print();
    const bodyText = () => Array.from(frameDocument().querySelectorAll('tbody tr'), (tr) => tr.textContent);
    expect(bodyText()).toEqual(['目標999', '担当1100', '担当2200', '合計300']);
    expect(frameDocument().querySelector('tbody tr')?.className).toBe('ssg-print-pinned');
    expect(frameDocument().querySelector('.ssg-print-summary')?.textContent).toMatch(/^2 行・/);
    await api.handle.print({ includeTotalRow: false });
    expect(bodyText()).toEqual(['目標999', '担当1100', '担当2200']);
    await api.handle.print({ scope: 'selection' });
    expect(bodyText()).toEqual(['担当1100']);
  });

  it(`${PRINT_MAX_ROWS.toLocaleString()} 行を超えたら組み立てずに案内して 'tooMany'`, async () => {
    const api = createGridApi<Row>(features);
    const count = PRINT_MAX_ROWS + 1;
    const { args, shell } = makeArgs([], {
      rowModel: { getRowCount: () => count, getRow: (i) => ({ id: i, name: '', amount: 0, secret: '' }), getSourceIndex: (i) => i, getRowKey: (i) => i },
      viewRowCount: count,
      leafRowCount: count,
    });
    api.update(args);
    expect(await api.handle.print()).toEqual({ status: 'tooMany', rowCount: count });
    await nextFrame();
    expect(shell.querySelector('[role="status"]')?.textContent).toBe(
      `${count.toLocaleString()} 行は多すぎるため印刷できません(上限 ${PRINT_MAX_ROWS.toLocaleString()} 行)。絞り込むか、CSV で書き出してください。`,
    );
    expect(printSpy).not.toHaveBeenCalled();
  });

  it(`${PRINT_CONFIRM_ROWS.toLocaleString()} 行を超えたら確かめる(やめる = 'cancelled'・印刷する = 'opened')`, async () => {
    const api = createGridApi<Row>(features);
    const { args, shell } = makeArgs(makeRows(PRINT_CONFIRM_ROWS + 1));
    api.update(args);
    const first = api.handle.print();
    await Promise.resolve();
    const dialog = shell.querySelector('dialog.ssg-print-confirm');
    expect(dialog?.textContent).toContain(`${(PRINT_CONFIRM_ROWS + 1).toLocaleString()} 行を印刷します`);
    // 確かめている間の 2 回目は何もしない。
    expect(await api.handle.print()).toEqual({ status: 'cancelled', rowCount: 0 });
    shell.querySelector<HTMLButtonElement>('.ssg-print-confirm-cancel')!.click();
    expect(await first).toEqual({ status: 'cancelled', rowCount: PRINT_CONFIRM_ROWS + 1 });
    expect(shell.querySelector('dialog')).toBeNull();
    expect(printSpy).not.toHaveBeenCalled();

    const second = api.handle.print();
    await Promise.resolve();
    shell.querySelector<HTMLButtonElement>('.ssg-print-confirm-continue')!.click();
    // 印刷の画面を開くまでの間は「印刷の準備をしています…」を描かせてから(AF1-02)。開いた後は外す。
    await vi.waitFor(() => expect(shell.querySelector('[role="status"]')?.textContent).toBe('印刷の準備をしています…'), { interval: 1 });
    expect(printSpy).not.toHaveBeenCalled();
    expect(await second).toEqual({ status: 'opened', rowCount: PRINT_CONFIRM_ROWS + 1 });
    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(shell.querySelector('[role="status"]')).toBeNull();
  });

  it("本体のデータの行が無ければ固定行があっても 'empty'", async () => {
    const api = createGridApi<Row>(features);
    const { args } = makeArgs([], {
      pinnedRowsExport: { top: [{ id: 0, name: '目標', amount: 999, secret: '' }], bottom: [] },
    });
    api.update(args);
    expect(await api.handle.print()).toEqual({ status: 'empty', rowCount: 0 });
    expect(printSpy).not.toHaveBeenCalled();
  });

  it('serverSide は読み込んだ行だけを数える(上限を超える表でも読み込んだ行が少なければ印刷できる)', async () => {
    const api = createGridApi<Row>(features);
    const count = PRINT_MAX_ROWS + 10;
    const loaded = makeRows(3);
    const { args } = makeArgs([], {
      rowModel: { getRowCount: () => count, getRow: (i) => loaded[i], getSourceIndex: (i) => i, getRowKey: (i) => loaded[i]?.id ?? i },
      viewRowCount: count,
      leafRowCount: count,
      isServerSide: true,
    });
    api.update(args);
    expect(await api.handle.print()).toEqual({ status: 'opened', rowCount: 3 });
    const summary = frameDocument().querySelector('.ssg-print-summary')?.textContent ?? '';
    expect(summary).toContain('3 行');
    expect(summary).toContain(`読み込んでいない ${(count - 3).toLocaleString()} 行は入っていません`);
  });

  it("外したグリッド・機能の無い構成・付ける前は 'unavailable'", async () => {
    const api = createGridApi<Row>(features);
    expect(await api.handle.print()).toEqual({ status: 'unavailable', rowCount: 0 });
    api.update(makeArgs(makeRows(1)).args);
    api.dispose();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await api.handle.print()).toEqual({ status: 'unavailable', rowCount: 0 });
    warn.mockRestore();
    const lite = createGridApi<Row>({ export: { createExportCommands } });
    lite.update(makeArgs(makeRows(1)).args);
    expect(await lite.handle.print()).toEqual({ status: 'unavailable', rowCount: 0 });
    expect(printSpy).not.toHaveBeenCalled();
  });

  it('グリッドを外すと開いている確認の画面を閉じる', async () => {
    const api = createGridApi<Row>(features);
    const { args, shell } = makeArgs(makeRows(PRINT_CONFIRM_ROWS + 1));
    api.update(args);
    const pending = api.handle.print();
    await Promise.resolve();
    expect(shell.querySelector('dialog')).not.toBeNull();
    api.dispose();
    expect(await pending).toEqual({ status: 'cancelled', rowCount: PRINT_CONFIRM_ROWS + 1 });
    expect(shell.querySelector('dialog')).toBeNull();
  });
});