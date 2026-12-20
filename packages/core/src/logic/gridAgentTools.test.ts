// 追加(1.14.0 / エージェントの道具): registerGridAgentTools(WebMCP への登録)と、ハンドルの偽物で動かす道具の単体テストです。
//   本物のグリッドでの確かめは React 版の ai/gridAgentTools.integration.test.tsx と Solid 版の比較テスト。
// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createGridAgentTools, registerGridAgentTools, type GridAgentTarget } from './gridAgentTools';
import type { GridColumn } from '../model/gridTypes.unbound';

type Row = { id: number; name: string };
const columns: GridColumn<Row>[] = [
  { key: 'id', title: 'ID', width: 80 },
  { key: 'name', title: '名前', width: 120, filterType: 'textSet' },
];

// unhandled rejection を見張るための Node の process(core のテストの型には Node が無い)。
type NodeProcess = {
  on: (event: 'unhandledRejection', listener: (reason: unknown) => void) => void;
  off: (event: 'unhandledRejection', listener: (reason: unknown) => void) => void;
};
const nodeProcess = (globalThis as unknown as { process: NodeProcess }).process;

const fakeTarget = (overrides: Partial<GridAgentTarget> = {}): GridAgentTarget => ({
  getState: () => ({ version: 2, columnWidths: {}, filters: { globalText: '', columnFilters: {} }, sort: [] }),
  applyState: vi.fn(),
  getRowCounts: () => ({ shown: 2, total: 2, loading: false }),
  getRowKey: (index) => (index === 0 ? 1 : index === 1 ? 2 : null),
  getViewRowIndex: (key) => (key === 1 ? 0 : key === 2 ? 1 : -1),
  getColIndex: (key) => (key === 'id' ? 0 : key === 'name' ? 1 : -1),
  getActiveCell: () => null,
  getSelection: () => null,
  revealRow: vi.fn(),
  scrollToRow: vi.fn(),
  getExportData: () => ({ columns: [], rows: [] }),
  setCellValues: vi.fn(() => ({ written: 0, skipped: [], marked: [] })),
  ...overrides,
});

afterEach(() => {
  delete (document as unknown as { modelContext?: unknown }).modelContext;
  delete (navigator as unknown as { modelContext?: unknown }).modelContext;
  vi.restoreAllMocks();
});

describe('registerGridAgentTools', () => {
  it('WebMCP の無いブラウザでは何もせず false', async () => {
    const agent = createGridAgentTools<Row>({ grid: () => fakeTarget(), columns });
    expect(await registerGridAgentTools(agent)).toBe(false);
  });

  it('document.modelContext.registerTool に道具ごとに登録し、execute は道具を呼ぶ', async () => {
    const registered: Record<string, unknown>[] = [];
    const registerTool = vi.fn(async (tool: Record<string, unknown>, options?: { signal?: AbortSignal }) => {
      registered.push({ ...tool, registeredWith: options });
    });
    (document as unknown as { modelContext: unknown }).modelContext = { registerTool };
    const agent = createGridAgentTools<Row>({ grid: () => fakeTarget(), columns, name: 'people' });
    const controller = new AbortController();
    expect(await registerGridAgentTools(agent, { signal: controller.signal })).toBe(true);
    expect(registered.map((tool) => tool.name)).toEqual([
      'people_get_view',
      'people_set_view',
      'people_set_advanced_filter',
      'people_set_page',
      'people_open_rows',
      'people_go_to_row',
    ]);
    // この呼び出しの AbortController の signal で登録する(外の signal の abort で外れる)。
    const registeredSignal = (registered[0]?.registeredWith as { signal: AbortSignal }).signal;
    expect(registeredSignal.aborted).toBe(false);
    controller.abort();
    expect(registeredSignal.aborted).toBe(true);
    expect(registered[0]?.annotations).toEqual({ readOnlyHint: true });
    const execute = registered[0]?.execute as (input: unknown, client?: unknown) => Promise<{ ok: boolean }>;
    expect((await execute({}, {})).ok).toBe(true);
  });

  it('navigator.modelContext(古い実装)にも登録し、abort で unregisterTool も呼ぶ', async () => {
    const unregisterTool = vi.fn();
    (navigator as unknown as { modelContext: unknown }).modelContext = { registerTool: vi.fn(), unregisterTool };
    const agent = createGridAgentTools<Row>({ grid: () => fakeTarget(), columns });
    const controller = new AbortController();
    await registerGridAgentTools(agent, { signal: controller.signal });
    controller.abort();
    expect(unregisterTool.mock.calls.map((call) => call[0])).toEqual([
      'grid_get_view',
      'grid_set_view',
      'grid_set_advanced_filter',
      'grid_set_page',
      'grid_open_rows',
      'grid_go_to_row',
    ]);
  });

  it('1 つでも登録できなければこの表の道具をすべて外して false(開発時に警告)、もう abort していたら登録しない', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const signals: AbortSignal[] = [];
    const registerTool = vi.fn((tool: Record<string, unknown>, options?: { signal?: AbortSignal }) => {
      if (tool.name === 'grid_set_view') {
        throw new Error('duplicate');
      }
      if (options?.signal) {
        signals.push(options.signal);
      }
    });
    (document as unknown as { modelContext: unknown }).modelContext = { registerTool };
    const agent = createGridAgentTools<Row>({ grid: () => fakeTarget(), columns });
    expect(await registerGridAgentTools(agent)).toBe(false);
    // 実アプリの点検 AT4-07: 先に登録した get_view も外す(2 つの表の道具が混ざらない)。
    expect(registerTool).toHaveBeenCalledTimes(2);
    expect(signals.every((signal) => signal.aborted)).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
    const controller = new AbortController();
    controller.abort();
    registerTool.mockClear();
    expect(await registerGridAgentTools(agent, { signal: controller.signal })).toBe(false);
    expect(registerTool).not.toHaveBeenCalled();
  });

  it('AT2-07 / AT4-08: 登録を待つ間に自分で abort した失敗(StrictMode の掛け直し)は警告しない', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const controller = new AbortController();
    const registerTool = vi.fn(
      (_tool: Record<string, unknown>, options?: { signal?: AbortSignal }) =>
        new Promise<void>((_resolve, reject) => {
          options?.signal?.addEventListener('abort', () => reject(new DOMException('signal is aborted without reason', 'AbortError')));
        }),
    );
    (document as unknown as { modelContext: unknown }).modelContext = { registerTool };
    const agent = createGridAgentTools<Row>({ grid: () => fakeTarget(), columns });
    const pending = registerGridAgentTools(agent, { signal: controller.signal });
    controller.abort();
    expect(await pending).toBe(false);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('createGridAgentTools(偽のハンドル)', () => {
  it('思わぬ例外は { ok: false } にして onToolCall にも渡す', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onToolCall = vi.fn();
    const agent = createGridAgentTools<Row>({
      grid: () =>
        fakeTarget({
          getState: () => {
            throw new Error('boom');
          },
        }),
      columns,
      onToolCall,
    });
    expect(await agent.execute('grid_get_view', {})).toEqual({ ok: false, error: 'boom' });
    expect(onToolCall).toHaveBeenCalledWith({ name: 'grid_get_view', input: {}, output: { ok: false, error: 'boom' } });
    expect(error).toHaveBeenCalled();
  });

  it('description は道具の説明に入り、ref の形({ current })も受ける', async () => {
    const agent = createGridAgentTools<Row>({ grid: { current: fakeTarget() }, columns, description: '社員の表' });
    expect(agent.definitions.every((tool) => tool.description.includes('Table: 社員の表.'))).toBe(true);
    expect((await agent.execute('grid_get_view', undefined)).ok).toBe(true);
  });

  it('go_to_row は数のキーを文字で書いても見つけ、見せた後にセルを選ぶ列を渡す', async () => {
    const target = fakeTarget();
    const agent = createGridAgentTools<Row>({ grid: () => target, columns, readRows: true });
    const output = await agent.execute('grid_go_to_row', { rowKey: '2', index: null, column: null });
    expect(output).toMatchObject({ ok: true, rowKey: 2, column: 'id' });
    expect(target.revealRow).toHaveBeenCalledWith(2, { columnKey: 'id' });
  });

  it('set_cells は見せない列に書かず、数のキーを文字で書いても行を見つける', async () => {
    const target = fakeTarget();
    const agent = createGridAgentTools<Row>({ grid: () => target, columns, editCells: true, columnHints: { id: false } });
    await agent.execute('grid_set_cells', {
      edits: [
        { rowKey: '1', column: 'name', value: 'A' },
        { rowKey: 1, column: 'id', value: 5 },
      ],
    });
    expect(target.setCellValues).toHaveBeenCalledWith([{ rowKey: 1, columnKey: 'name', value: 'A' }]);
  });
});

describe('別視点のレビューの修正(1.14.0)', () => {
  it('L-1: 登録を待つ間に abort されたら(古い実装)すぐ外し、外すのが失敗しても unhandled rejection にしない', async () => {
    const controller = new AbortController();
    const unregisterTool = vi.fn<(name: string) => Promise<void>>(() => Promise.reject(new Error('gone')));
    const registerTool = vi.fn(async () => {
      controller.abort();
    });
    (navigator as unknown as { modelContext: unknown }).modelContext = { registerTool, unregisterTool };
    const unhandled = vi.fn();
    nodeProcess.on('unhandledRejection', unhandled);
    const agent = createGridAgentTools<Row>({ grid: () => fakeTarget(), columns });
    expect(await registerGridAgentTools(agent, { signal: controller.signal })).toBe(false);
    // 1 つ目を登録している間に止めたので、2 つ目からは登録しない。1 つ目はすぐ外す。
    expect(registerTool).toHaveBeenCalledTimes(1);
    expect(unregisterTool.mock.calls.map((call) => call[0])).toEqual(['grid_get_view']);
    await new Promise((resolve) => setTimeout(resolve, 0));
    nodeProcess.off('unhandledRejection', unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });

  it('L-4: 上限 0 はその道具を出さない', () => {
    const agent = createGridAgentTools<Row>({
      grid: () => fakeTarget(),
      columns,
      readRows: { maxRows: 0 },
      readSelection: { maxCells: 0 },
      editCells: { maxCells: 2 },
    });
    expect(agent.definitions.map((tool) => tool.name)).toEqual([
      'grid_get_view',
      'grid_set_view',
      'grid_set_advanced_filter',
      'grid_set_page',
      'grid_open_rows',
      'grid_go_to_row',
      'grid_set_cells',
      'grid_revert_changes',
    ]);
  });

  it('L-6: requestAnimationFrame が止まっていても(裏のタブ)道具は返る', async () => {
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
    const target = fakeTarget();
    const agent = createGridAgentTools<Row>({ grid: () => target, columns });
    const output = await agent.execute('grid_go_to_row', { rowKey: null, index: 0, column: 'name' });
    expect(output).toMatchObject({ ok: true, column: 'name' });
    expect(raf).toHaveBeenCalled();
  });

  it('R1-11: 行のキーを見せない設定では go_to_row の rowKey を断る(index は使える)', async () => {
    const target = fakeTarget();
    const agent = createGridAgentTools<Row>({ grid: () => target, columns });
    expect(await agent.execute('grid_go_to_row', { rowKey: 1, index: null, column: 'name' })).toMatchObject({
      ok: false,
      error: expect.stringContaining('Row keys are not available'),
    });
    expect(target.revealRow).not.toHaveBeenCalled();
    const withKeys = createGridAgentTools<Row>({ grid: () => target, columns, readRows: true });
    expect(await withKeys.execute('grid_go_to_row', { rowKey: 1, index: null, column: 'name' })).toMatchObject({ ok: true });
  });

  it('L-7: 英数字の無い名前は grid にして開発時に知らせる', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const agent = createGridAgentTools<Row>({ grid: () => fakeTarget(), columns, name: '在庫' });
    expect(agent.definitions[0]?.name).toBe('grid_get_view');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(createGridAgentTools<Row>({ grid: () => fakeTarget(), columns, name: '在庫_v2' }).definitions[0]?.name).toBe(
      '___v2_get_view',
    );
  });

  it('L-8: 止めた set_view は何も変えずに失敗を返す', async () => {
    const target = fakeTarget();
    const agent = createGridAgentTools<Row>({ grid: () => target, columns });
    const controller = new AbortController();
    controller.abort();
    const output = await agent.execute(
      'grid_set_view',
      { filters: [], sort: null, search: 'a', hide: [], show: [], refine: false },
      { signal: controller.signal },
    );
    expect(output).toEqual({ ok: false, error: 'Stopped before the tool ran. Nothing was changed.' });
    expect(target.applyState).not.toHaveBeenCalled();
  });

  it('本物の Claude での確かめ(2.2.0): 形の違う set_view の入力は、どの項目がどう違うかを返して何も変えない', async () => {
    const target = fakeTarget();
    const agent = createGridAgentTools<Row>({ grid: () => target, columns });
    const output = (await agent.execute('grid_set_view', {
      mode: 'replace',
      filters: '',
      sort: 'name',
      search: null,
      hide: '',
      show: [],
    })) as { ok: boolean; error: string };
    expect(output.ok).toBe(false);
    expect(output.error).toContain('filters must be an array of conditions ([] for none), not the string ""');
    expect(output.error).toContain('sort must be an array of {column, direction} or null, not the string "name"');
    expect(output.error).toContain('hide must be an array of column keys');
    expect(output.error).not.toContain('show must');
    expect(output.error).toContain('Nothing was changed.');
    expect(target.applyState).not.toHaveBeenCalled();

    const missing = (await agent.execute('grid_set_view', {})) as { ok: boolean; error: string };
    expect(missing.error).toContain('mode ("replace" or "refine") and filters (an array, [] for none) are missing');
    // JSON として読めない入力も、画面の文言(日本語)ではなく英語で返す。
    const unreadable = (await agent.execute('grid_set_view', 'not json')) as { ok: boolean; error: string };
    expect(unreadable).toEqual({
      ok: false,
      error: 'The input must be a JSON object with mode, filters, sort, search, hide and show (see the input schema). Nothing was changed.',
    });
    expect(target.applyState).not.toHaveBeenCalled();
  });

  it('M-4: serverSide で読み込み中の間は件数が届くまで待つ', async () => {
    let loadingChecks = 0;
    const target = fakeTarget({
      getRowCounts: () => {
        loadingChecks += 1;
        return loadingChecks < 4 ? { shown: 2, total: 2, loading: true } : { shown: 1, total: 1, loading: false };
      },
    });
    const agent = createGridAgentTools<Row>({ grid: () => target, columns });
    const output = await agent.execute('grid_set_view', {
      filters: [],
      sort: null,
      search: 'a',
      hide: [],
      show: [],
      refine: false,
    });
    expect(target.applyState).toHaveBeenCalledTimes(1);
    expect(output).toMatchObject({ ok: true, changed: true, rowCounts: { shown: 1, total: 1, loading: false } });
  });

  it('M-7: 読む / 書く道具を許していなければ、行のキーを返さない', async () => {
    const target = fakeTarget({
      getActiveCell: () => ({ row: 1, col: 1 }),
      getSelection: () => ({ type: 'cell', range: { start: { row: 0, col: 0 }, end: { row: 1, col: 1 } } }),
      getExportData: () => ({ columns: [], rows: [[]], rowKeys: [1] }),
    });
    const viewOnly = createGridAgentTools<Row>({ grid: () => target, columns });
    const view = await viewOnly.execute('grid_get_view', {});
    expect(view).toMatchObject({ activeCell: { column: 'name' }, selection: { rows: 2, columns: ['id', 'name'] } });
    expect(JSON.stringify(view)).not.toContain('RowKey');
    expect(JSON.stringify(view)).not.toContain('rowKey');
    const moved = await viewOnly.execute('grid_go_to_row', { rowKey: null, index: 0, column: null });
    expect(moved).toEqual({ ok: true, column: 'name' });
    const reader = createGridAgentTools<Row>({ grid: () => target, columns, readRows: true });
    expect(await reader.execute('grid_get_view', {})).toMatchObject({
      activeCell: { rowKey: 2, column: 'name' },
      selection: { firstRowKey: 1, lastRowKey: 2 },
    });
  });

  it('M-3: go_to_row の index は read_rows と同じデータの行の位置(エクスポートの行のキー)', async () => {
    const getExportData = vi.fn((options?: { rows?: { start: number; count: number } }) =>
      options?.rows?.start === 1 ? { columns: [], rows: [[]], rowKeys: [2] } : { columns: [], rows: [] },
    );
    const target = fakeTarget({ getExportData, getRowKey: () => 'group-row' });
    const agent = createGridAgentTools<Row>({ grid: () => target, columns, readRows: true });
    expect(await agent.execute('grid_go_to_row', { rowKey: null, index: 1, column: 'id' })).toEqual({
      ok: true,
      rowKey: 2,
      column: 'id',
    });
    expect(getExportData).toHaveBeenCalledWith({ scope: 'view', rows: { start: 1, count: 1 }, includeRowKeys: true });
    expect(await agent.execute('grid_go_to_row', { rowKey: null, index: 5, column: 'id' })).toMatchObject({ ok: false });
  });

  it('M-1: 今の表示に無いキーは revealRow で開いてから引く(数と文字の両方の形を試す)', async () => {
    let opened = false;
    const revealRow = vi.fn((key: unknown) => {
      if (key === 3) {
        opened = true;
      }
    });
    const target = fakeTarget({
      revealRow,
      getViewRowIndex: (key) => (key === 1 ? 0 : key === 2 ? 1 : key === 3 && opened ? 2 : -1),
      setCellValues: vi.fn(() => ({ written: 1, skipped: [], marked: [] })),
    });
    const agent = createGridAgentTools<Row>({ grid: () => target, columns, editCells: true });
    const output = await agent.execute('grid_set_cells', { edits: [{ rowKey: '3', column: 'name', value: 'C' }] });
    expect(revealRow.mock.calls.map((call) => call[0])).toEqual(['3', 3]);
    expect(target.setCellValues).toHaveBeenCalledWith([{ rowKey: 3, columnKey: 'name', value: 'C' }]);
    expect(output).toMatchObject({ ok: true, written: 1 });
    const missing = await agent.execute('grid_go_to_row', { rowKey: 9, index: null, column: null });
    expect(missing).toMatchObject({ ok: false });
  });

  it('M-2: read_rows の more は 1 行多く読んで決める(件数とずれても正しい)', async () => {
    const getExportData = vi.fn((options?: { rows?: { start: number; count: number } }) => {
      const all = [1, 2, 3];
      const start = options?.rows?.start ?? 0;
      const keys = all.slice(start, start + (options?.rows?.count ?? all.length));
      return {
        columns: [{ key: 'id', title: 'ID' }],
        rows: keys.map((key) => [{ text: String(key), value: key }]),
        rowKeys: keys,
      };
    });
    // 件数(当たった行だけ)は 1 でも、親を含めて 3 行を出す表(ツリーデータの絞り込み)。
    const target = fakeTarget({ getExportData, getRowCounts: () => ({ shown: 1, total: 3, loading: false }) });
    const agent = createGridAgentTools<Row>({ grid: () => target, columns, readRows: true });
    expect(await agent.execute('grid_read_rows', { start: 0, count: 2, columns: null })).toMatchObject({
      rows: [
        { key: 1, cells: ['1'] },
        { key: 2, cells: ['2'] },
      ],
      more: true,
    });
    expect(await agent.execute('grid_read_rows', { start: 2, count: 2, columns: null })).toMatchObject({
      rows: [{ key: 3, cells: ['3'] }],
      more: false,
    });
  });

  it('L-3: 列がセルの上限より多い選択は、左から上限の数の列だけ読む', async () => {
    const wide = Array.from({ length: 5 }, (_, index) => ({ key: `c${index}`, title: `C${index}`, width: 60 }));
    const getExportData = vi.fn(() => ({
      columns: wide.map((column) => ({ key: column.key, title: column.title })),
      rows: [wide.map((column) => ({ text: column.key, value: column.key }))],
      rowKeys: [1],
    }));
    const target = fakeTarget({
      getExportData,
      getSelection: () => ({ type: 'cell', range: { start: { row: 0, col: 0 }, end: { row: 0, col: 4 } } }),
    });
    const agent = createGridAgentTools<{ [key: string]: string }>({
      grid: () => target,
      columns: wide,
      readSelection: { maxCells: 3 },
    });
    expect(await agent.execute('grid_read_selection', {})).toMatchObject({
      columns: ['c0', 'c1', 'c2'],
      rows: [{ key: 1, cells: ['c0', 'c1', 'c2'] }],
      truncated: true,
    });
  });

  it('M-5: 書いたが検査に掛かったセルを marked で返す', async () => {
    const target = fakeTarget({
      setCellValues: vi.fn(() => ({
        written: 1,
        skipped: [],
        marked: [{ rowKey: 1, columnKey: 'name', message: '必須です' }],
      })),
    });
    const agent = createGridAgentTools<Row>({ grid: () => target, columns, editCells: true });
    expect(await agent.execute('grid_set_cells', { edits: [{ rowKey: 1, column: 'name', value: '' }] })).toMatchObject({
      ok: true,
      written: 1,
      marked: [{ rowKey: 1, column: 'name', message: '必須です' }],
      skipped: [],
      undoable: true,
    });
  });
});

describe('実アプリの点検の修正(1.14.0)', () => {
  it('AT2-04: serverSide の書き戻しが失敗したら ok: false、決着しなければ saved: pending、取り消せないことを undoable: false で返す', async () => {
    let settle: (saved: boolean) => void = () => {};
    const target = fakeTarget({
      setCellValues: vi.fn(() => ({
        written: 1,
        skipped: [],
        marked: [],
        saved: new Promise<boolean>((resolve) => {
          settle = resolve;
        }),
      })),
    });
    const agent = createGridAgentTools<Row>({ grid: () => target, columns, editCells: true });
    const failed = agent.execute('grid_set_cells', { edits: [{ rowKey: 1, column: 'name', value: 'x' }] });
    await new Promise((resolve) => setTimeout(resolve, 120));
    settle(false);
    expect(await failed).toMatchObject({ ok: false });
    const good = agent.execute('grid_set_cells', { edits: [{ rowKey: 1, column: 'name', value: 'x' }] });
    await new Promise((resolve) => setTimeout(resolve, 120));
    settle(true);
    expect(await good).toMatchObject({ ok: true, written: 1, undoable: false, saved: true });
  });

  it('AT2-12: AI の側で止めたら確認の答えを待たずに返し、確認には signal を渡す', async () => {
    const target = fakeTarget({
      setCellValues: vi.fn(() => ({ written: 1, skipped: [], marked: [] })),
    });
    let seenSignal: AbortSignal | undefined;
    const confirm = vi.fn((request: { signal?: AbortSignal | undefined }) => {
      seenSignal = request.signal;
      return new Promise<boolean>(() => {});
    });
    const agent = createGridAgentTools<Row>({ grid: () => target, columns, editCells: true, confirm });
    const controller = new AbortController();
    const pending = agent.execute('grid_set_cells', { edits: [{ rowKey: 1, column: 'name', value: 'x' }] }, { signal: controller.signal });
    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(seenSignal).toBe(controller.signal);
    controller.abort();
    expect(await pending).toEqual({ ok: false, error: 'Stopped. Nothing was written.' });
    // 書く呼び出しは dryRun の 1 回だけ。
    expect((target.setCellValues as ReturnType<typeof vi.fn>).mock.calls.map((call) => call[1])).toEqual([{ dryRun: true }]);
  });

  it('AT2-11: 列は書けるのに行で止められたセルには理由の文を添える', async () => {
    const target = fakeTarget({
      setCellValues: vi.fn(() => ({ written: 0, skipped: [{ rowKey: 1, columnKey: 'name', reason: 'readOnly' as const }], marked: [] })),
    });
    const agent = createGridAgentTools<Row>({ grid: () => target, columns, editCells: true });
    const output = await agent.execute('grid_set_cells', { edits: [{ rowKey: 1, column: 'name', value: 'x' }] });
    expect(output).toMatchObject({ ok: true, skipped: [{ rowKey: 1, column: 'name', reason: 'readOnly', message: expect.any(String) }] });
  });
});
// 追加(2.2.0 / 実アプリ 4 本の点検 D1〜D4): docs/audits/2026-12-20-agent-tools-2/README.md の所見の直しです。
describe('実アプリの点検の修正(2.2.0)', () => {
  const view = { filters: [], sort: null, search: 'a', hide: [], show: [], refine: false };

  it('D1-01 / D4-02: 道具は呼ばれた順に 1 つずつ動き、確認を待つ間は次の道具も待つ', async () => {
    const target = fakeTarget({ setCellValues: vi.fn(() => ({ written: 1, skipped: [], marked: [] })) });
    let answer: (accepted: boolean) => void = () => {};
    const confirm = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          answer = resolve;
        }),
    );
    const agent = createGridAgentTools<Row>({ grid: () => target, columns, editCells: true, confirm });
    const write = agent.execute('grid_set_cells', { edits: [{ rowKey: 1, column: 'name', value: 'x' }] });
    const change = agent.execute('grid_set_view', view);
    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(confirm).toHaveBeenCalledTimes(1);
    // 確認を待つ間、後から呼んだ set_view は表を変えない。
    expect(target.applyState).not.toHaveBeenCalled();
    answer(true);
    expect(await write).toMatchObject({ ok: true, written: 1 });
    expect(await change).toMatchObject({ ok: true });
    const written = (target.setCellValues as ReturnType<typeof vi.fn>).mock.invocationCallOrder.at(-1) ?? 0;
    const applied = (target.applyState as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0] ?? 0;
    expect(written).toBeLessThan(applied);
  });

  it('順番を待つ間に止めた呼び出しは動かずに断り、前の道具が投げても次は動く', async () => {
    let answer: (accepted: boolean) => void = () => {};
    const target = fakeTarget({ setCellValues: vi.fn(() => ({ written: 1, skipped: [], marked: [] })) });
    const agent = createGridAgentTools<Row>({
      grid: () => target,
      columns,
      editCells: true,
      confirm: () =>
        new Promise<boolean>((resolve) => {
          answer = resolve;
        }),
    });
    const write = agent.execute('grid_set_cells', { edits: [{ rowKey: 1, column: 'name', value: 'x' }] });
    const controller = new AbortController();
    const stopped = agent.execute('grid_set_view', view, { signal: controller.signal });
    controller.abort();
    await new Promise((resolve) => setTimeout(resolve, 120));
    answer(false);
    expect(await write).toMatchObject({ ok: false });
    expect(await stopped).toEqual({ ok: false, error: 'Stopped before the tool ran. Nothing was changed.' });
    expect(target.applyState).not.toHaveBeenCalled();

    const throwing = createGridAgentTools<Row>({
      grid: () =>
        fakeTarget({
          getRowCounts: () => {
            throw new Error('boom');
          },
        }),
      columns,
    });
    const first = throwing.execute('grid_get_view', {});
    const second = throwing.execute('grid_get_view', {});
    await expect(first).resolves.toMatchObject({ ok: false });
    await expect(second).resolves.toMatchObject({ ok: false });
  });

  it('D4-06: set_cells に同じセルを 2 回渡すと何も書かずに断る(数のキーを文字で書いても同じセル)', async () => {
    const target = fakeTarget({ setCellValues: vi.fn(() => ({ written: 1, skipped: [], marked: [] })) });
    const agent = createGridAgentTools<Row>({ grid: () => target, columns, editCells: true });
    const output = await agent.execute('grid_set_cells', {
      edits: [
        { rowKey: 1, column: 'name', value: 'x' },
        { rowKey: '1', column: 'name', value: 'y' },
      ],
    });
    expect(output).toMatchObject({ ok: false, error: expect.stringContaining('given twice') });
    expect(target.setCellValues).not.toHaveBeenCalled();
  });

  it('D3-07: go_to_row は rowKey と index の両方・整数でない index を断る', async () => {
    const target = fakeTarget();
    const agent = createGridAgentTools<Row>({ grid: () => target, columns, readRows: true });
    expect(await agent.execute('grid_go_to_row', { rowKey: 1, index: 0, column: null })).toMatchObject({ ok: false });
    expect(await agent.execute('grid_go_to_row', { rowKey: null, index: 1.5, column: null })).toMatchObject({ ok: false });
    expect(await agent.execute('grid_go_to_row', { rowKey: null, index: '1', column: null })).toMatchObject({ ok: false });
    expect(target.scrollToRow).not.toHaveBeenCalled();
  });

  it('D1-07: read_rows の start / count は 0 以上の整数か null だけ', async () => {
    const getExportData = vi.fn(() => ({
      columns: [
        { key: 'id', title: 'ID' },
        { key: 'name', title: '名前' },
      ],
      rows: [],
    }));
    const agent = createGridAgentTools<Row>({ grid: () => fakeTarget({ getExportData }), columns, readRows: true });
    for (const input of [{ start: '10' }, { start: -1 }, { start: 1.5 }, { count: '5' }, { count: -2 }]) {
      const output = await agent.execute('grid_read_rows', { start: null, count: null, columns: null, ...input });
      expect(output).toMatchObject({ ok: false, error: expect.stringContaining('whole number') });
    }
    expect(getExportData).not.toHaveBeenCalled();
    expect(await agent.execute('grid_read_rows', { start: null, count: null, columns: null })).toMatchObject({ ok: true });
  });

  it('D2-01: 列を隠す表でも、作るときに options の getter を読まない(使うときに読む)', () => {
    let reads = 0;
    const options = {
      grid: () => fakeTarget(),
      columns,
      columnHints: { name: false as const },
      get localeText() {
        reads += 1;
        return undefined;
      },
      get allowSort() {
        reads += 1;
        return true;
      },
    };
    createGridAgentTools<Row>(options);
    expect(reads).toBe(0);
  });

  it('D4-05: グリッドがつながっていないときは、読み込み中の可能性も言う', async () => {
    const agent = createGridAgentTools<Row>({ grid: () => null, columns });
    expect(await agent.execute('grid_get_view', {})).toMatchObject({ ok: false, error: expect.stringContaining('still loading') });
  });
});

describe('registerGridAgentTools の持ち主(2.2.0 / D3-02)', () => {
  it('同じ名前で登録し直した後に前の登録を止めても、新しい登録の道具を外さない', async () => {
    const unregisterTool = vi.fn();
    (navigator as unknown as { modelContext: unknown }).modelContext = { registerTool: vi.fn(), unregisterTool };
    const first = createGridAgentTools<Row>({ grid: () => fakeTarget(), columns });
    const second = createGridAgentTools<Row>({ grid: () => fakeTarget(), columns });
    const firstController = new AbortController();
    const secondController = new AbortController();
    expect(await registerGridAgentTools(first, { signal: firstController.signal })).toBe(true);
    expect(await registerGridAgentTools(second, { signal: secondController.signal })).toBe(true);
    firstController.abort();
    expect(unregisterTool).not.toHaveBeenCalled();
    secondController.abort();
    expect(unregisterTool).toHaveBeenCalledTimes(6);
  });
});