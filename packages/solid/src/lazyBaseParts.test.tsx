// 追加(/lazy の基本の部品の後読み 2027-01-01): コピーと貼り付け・エディタの画面が後から届く入口 `/lazy` を確かめます。どのテストも
//   ファイルの読み込みを止めておき、届く前に押したキー・打った文字・コピーが、届いた後に同じ順で効くかを見ます。
//   React 版の lazyBaseParts.integration.test.tsx と同じ場面です。どの場面でも Solid の開発時の知らせを出しません。
import { createSignal, flush } from 'solid-js';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import type { GridFeatureLoadError } from './lazy';
import type { GridColumn, SpreadsheetGridHandle, SpreadsheetGridProps } from './index';

type Row = { id: number; name: string; qty: number };
const initialRows: Row[] = [
  { id: 1, name: 'alpha', qty: 3 },
  { id: 2, name: 'beta', qty: 1 },
  { id: 3, name: 'gamma', qty: 2 },
];
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 160, editable: true },
  { key: 'qty', title: '数量', width: 100, editable: true, editor: { type: 'number' } },
];
const rowKeyGetter = (row: Row) => row.id;
type Handle = SpreadsheetGridHandle<Row>;

const PARTS = ['clipboardPart', 'cellEditorPart', 'dateTimeEditors', 'selectSearch'] as const;
const hold = (name: (typeof PARTS)[number]) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  vi.doMock(`./features/${name}`, async (importOriginal) => {
    await gate;
    return importOriginal();
  });
  return () => release();
};
const RETRY_WAIT = { timeout: 4000 };
type TestingLibraryModule = typeof import('@solidjs/testing-library');
let testing: TestingLibraryModule;
const act = (action: () => void) => {
  action();
  flush();
};
const waitUntil = (check: () => void, options?: { timeout: number }) =>
  testing.waitFor(() => {
    flush();
    check();
  }, options);
const settle = async (ms: number) => {
  await new Promise((resolve) => setTimeout(resolve, ms));
  flush();
};

const mountGrid = async (
  props: Partial<SpreadsheetGridProps<Row>> = {},
  onFeatureLoadError?: (event: GridFeatureLoadError) => void,
) => {
  vi.resetModules();
  testing = await import('@solidjs/testing-library');
  const { SpreadsheetGrid } = await import('./lazy');
  let handle: Handle | undefined;
  const changes = vi.fn();
  const [rows, setRows] = createSignal(initialRows);
  const { container, getByTestId, unmount } = testing.render(() => (
    <>
      <SpreadsheetGrid<Row>
        ref={(value: Handle) => {
          handle = value;
        }}
        rows={rows()}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        height={300}
        onRowsChange={(next: Row[]) => {
          changes(next);
          setRows(next);
        }}
        onFeatureLoadError={onFeatureLoadError}
        {...props}
      />
      <input data-testid="outside" />
    </>
  ));
  flush();
  return {
    container,
    unmount,
    changes,
    outside: getByTestId('outside'),
    handle: () => handle as Handle,
    setRows: (next: Row[]) => act(() => setRows(next)),
    shell: () => container.querySelector('.ssg-shell') as HTMLElement,
    texts: (key = 'name') =>
      Array.from(container.querySelectorAll(`.ssg-body-cell[data-ssg-col-key="${key}"]`), (cell) => cell.textContent),
    // 表の要素のどれか(フォーカスのある所)へキーを送ります。
    key: (name: string, init: KeyboardEventInit = {}) => {
      const active = document.activeElement;
      const target = active !== null && container.contains(active) ? active : (container.querySelector('.ssg-shell') as Element);
      const passed = testing.fireEvent.keyDown(target, { key: name, ...init });
      flush();
      return passed;
    },
    select: (row: number, col: number) => {
      act(() => {
        handle?.focus();
        handle?.selectCell(row, col);
      });
    },
    editor: () => container.querySelector<HTMLInputElement>('.ssg-cell-editor input, input.ssg-cell-editor'),
  };
};
const typeText = (grid: { key: (name: string) => boolean }, text: string) => [...text].forEach((char) => grid.key(char));
const paste = (target: Element, text: string) =>
  act(() => testing.fireEvent.paste(target, { clipboardData: { getData: () => text } }));

let restore: () => void;
const writeText = vi.fn<(text: string) => Promise<void>>();
beforeAll(() => {
  restore = installJsdomLayoutStubs();
});
afterAll(() => {
  restore();
});
// Solid の開発時の知らせと、グリッドの console.error / console.warn を集めます。読み込みの失敗を確かめるテストのほかは出ないこと。
let logs: string[] = [];
beforeEach(() => {
  logs = [];
  const collect = (...args: unknown[]) => {
    logs.push(args.map(String).join(' '));
  };
  vi.spyOn(console, 'error').mockImplementation(collect);
  vi.spyOn(console, 'warn').mockImplementation(collect);
});
afterEach(() => {
  testing.cleanup();
  flush();
  expect(logs).toEqual([]);
  for (const name of PARTS) vi.doUnmock(`./features/${name}`);
  vi.restoreAllMocks();
  writeText.mockReset();
});
const mockClipboard = () => {
  writeText.mockResolvedValue();
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
};

describe('/lazy: エディタの画面が後から届く表', () => {
  it('届く前に打った文字・Enter・次のセルの文字が、届いた後に打った順で入る', async () => {
    const release = hold('cellEditorPart');
    const grid = await mountGrid();
    grid.select(0, 0);
    typeText(grid, 'xyz');
    grid.key('Enter');
    typeText(grid, 'pq');
    grid.key('Enter');
    expect(grid.changes).not.toHaveBeenCalled();
    release();
    await waitUntil(() => expect(grid.texts()).toEqual(['xyz', 'pq', 'gamma']), RETRY_WAIT);
    expect(grid.changes).toHaveBeenCalledTimes(2);
  });

  it('日付の列で、日付のエディタの機能が届く前に打った文字も、届いた後に入る', async () => {
    const release = hold('dateTimeEditors');
    const grid = await mountGrid({
      columns: [columns[0], { key: 'qty', title: '納期', width: 140, editable: true, editor: { type: 'date' } }] as GridColumn<Row>[],
    });
    grid.select(0, 1);
    typeText(grid, '2027/3/4');
    grid.key('Enter');
    await settle(50);
    expect(grid.changes).not.toHaveBeenCalled();
    release();
    await waitUntil(() => expect(grid.changes).toHaveBeenCalledTimes(1), RETRY_WAIT);
    expect(grid.changes.mock.calls[0][0][0].qty).toBe('2027-03-04');
  });

  it('検索できる選択の列で、機能が届く前に打った文字も、届いた後に入る', async () => {
    const release = hold('selectSearch');
    const options = ['東京', '大阪', '名古屋'].map((name) => ({ value: name, label: name }));
    const grid = await mountGrid({
      columns: [{ ...columns[0], editor: { type: 'select', search: true, options } }, columns[1]] as GridColumn<Row>[],
    });
    grid.select(0, 0);
    typeText(grid, '大阪');
    grid.key('Enter');
    await settle(50);
    expect(grid.changes).not.toHaveBeenCalled();
    release();
    await waitUntil(() => expect(grid.texts()[0]).toBe('大阪'), RETRY_WAIT);
    expect(grid.changes).toHaveBeenCalledTimes(1);
  });

  it('日付の列がある表でも、文字の列の編集は日付の機能を待たない', async () => {
    const release = hold('dateTimeEditors');
    const grid = await mountGrid({
      columns: [columns[0], { key: 'qty', title: '納期', width: 140, editable: true, editor: { type: 'date' } }] as GridColumn<Row>[],
    });
    grid.select(0, 0);
    typeText(grid, 'xyz');
    grid.key('Enter');
    await waitUntil(() => expect(grid.texts()[0]).toBe('xyz'), RETRY_WAIT);
    release();
  });

  it('ダブルクリックと F2 は、届いたら今の値でエディタが開く', async () => {
    const release = hold('cellEditorPart');
    const grid = await mountGrid();
    grid.select(1, 0);
    grid.key('F2');
    expect(grid.editor()).toBeNull();
    release();
    await waitUntil(() => expect(grid.editor()?.value).toBe('beta'), RETRY_WAIT);
    await waitUntil(() => expect(document.activeElement).toBe(grid.editor()));
  });

  it('届く前の Escape は編集をやめ、届いてもエディタを開かない。次のキーは表に効く', async () => {
    const release = hold('cellEditorPart');
    const grid = await mountGrid();
    grid.select(0, 0);
    typeText(grid, 'xy');
    grid.key('Escape');
    release();
    await settle(150);
    expect(grid.editor()).toBeNull();
    expect(grid.changes).not.toHaveBeenCalled();
    grid.key('ArrowDown');
    typeText(grid, 'q');
    await waitUntil(() => expect(grid.editor()?.value).toBe('q'));
  });

  it('打たずに表の外へ移ったら編集をやめ、打ってから移ったら届いた後に確定してフォーカスは外のまま', async () => {
    const release = hold('cellEditorPart');
    const first = await mountGrid();
    first.select(0, 0);
    first.key('F2');
    act(() => first.outside.focus());
    await settle(20);
    act(() => first.handle().selectCell(1, 0));
    act(() => first.handle().focus());
    typeText(first, 'new');
    act(() => first.outside.focus());
    release();
    await waitUntil(() => expect(first.texts()).toEqual(['alpha', 'new', 'gamma']), RETRY_WAIT);
    await settle(100);
    expect(document.activeElement).toBe(first.outside);
    expect(first.editor()).toBeNull();
  });

  it('届く前に編集中の行が消えたら、打った文字をほかの行へ書かない', async () => {
    const release = hold('cellEditorPart');
    const grid = await mountGrid();
    grid.select(1, 0);
    typeText(grid, 'zzz');
    grid.key('Enter');
    grid.setRows([initialRows[0]!, initialRows[2]!]);
    release();
    await settle(200);
    expect(grid.texts()).toEqual(['alpha', 'gamma']);
  });

  it('読めなかったら編集をやめて読み取り専用にし、名前を知らせる', async () => {
    vi.doMock('./features/cellEditorPart', () => {
      throw new Error('network');
    });
    const onFeatureLoadError = vi.fn<(event: GridFeatureLoadError) => void>();
    const grid = await mountGrid({}, onFeatureLoadError);
    grid.select(0, 0);
    typeText(grid, 'xy');
    await waitUntil(() => expect(onFeatureLoadError).toHaveBeenCalled(), RETRY_WAIT);
    expect(onFeatureLoadError.mock.calls[0]?.[0]).toMatchObject({ features: ['cellEditor'], locked: true });
    await settle(50);
    // 控えは捨てるので、キーは表に戻る。
    grid.key('ArrowDown');
    typeText(grid, 'q');
    await settle(50);
    expect(grid.changes).not.toHaveBeenCalled();
    expect(grid.editor()).toBeNull();
    expect(logs.length).toBeGreaterThan(0);
    logs = [];
  });
});

describe('/lazy: コピーと貼り付けが後から届く表', () => {
  it('届く前の Ctrl+C → 移動 → Ctrl+V は、押した時点の範囲をコピーし、その文字を移った先へ貼る', async () => {
    mockClipboard();
    const release = hold('clipboardPart');
    const grid = await mountGrid();
    grid.select(0, 0);
    grid.key('c', { ctrlKey: true });
    grid.select(2, 0);
    paste(grid.shell(), '前のクリップボード');
    expect(writeText).not.toHaveBeenCalled();
    release();
    await waitUntil(() => expect(grid.texts()).toEqual(['alpha', 'beta', 'alpha']), RETRY_WAIT);
    expect(writeText).toHaveBeenCalledWith('alpha');
  });

  it('届く前の貼り付けだけなら、イベントの文字を貼る。行が動いていたら貼らない', async () => {
    mockClipboard();
    const release = hold('clipboardPart');
    const grid = await mountGrid();
    grid.select(1, 0);
    paste(grid.shell(), 'P1');
    grid.select(0, 0);
    paste(grid.shell(), 'P2');
    // 2 行目の番号が別の行を指すようにする。
    grid.setRows([initialRows[0]!, { id: 9, name: 'nine', qty: 9 }, initialRows[1]!]);
    release();
    await waitUntil(() => expect(grid.texts()[0]).toBe('P2'), RETRY_WAIT);
    await settle(50);
    expect(grid.texts()).toEqual(['P2', 'nine', 'beta']);
  });

  it('読み取り専用の表はエディタの画面を読まず、コピーはできる', async () => {
    mockClipboard();
    const requested = vi.fn();
    vi.doMock('./features/cellEditorPart', async (importOriginal) => {
      requested();
      return importOriginal();
    });
    const grid = await mountGrid({ readOnly: true });
    grid.select(1, 0);
    grid.key('c', { ctrlKey: true });
    await waitUntil(() => expect(writeText).toHaveBeenCalledWith('beta'), RETRY_WAIT);
    await settle(100);
    expect(requested).not.toHaveBeenCalled();
  });
});