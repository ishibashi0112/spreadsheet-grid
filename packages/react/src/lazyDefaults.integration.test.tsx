// 追加(/lazy の初回を軽くする 2026-12-28): 書かなくても効く 9 つの機能(列メニュー・フィルター・ツールパネル・自動調整・列の
//   並べ替え・Excel のキー・複数の範囲・動き・集計)を、表を描いた後に読む入口 `/lazy` を確かめます。どのテストも、機能のファイルの
//   読み込みを止めておき、届く前の操作 → 届いた後の動きの順に見ます(Solid 版の lazyDefaults.test.tsx と同じ場面)。
// @vitest-environment jsdom
import { createRef } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { installJsdomLayoutStubs } from './testing';
import type { GridFeatureLoadError } from './lazy';
import type { GridColumn, SpreadsheetGridHandle, SpreadsheetGridProps } from './model/gridTypes';

type Row = { id: number; name: string; qty: number };
const rows: Row[] = [
  { id: 1, name: 'alpha', qty: 3 },
  { id: 2, name: 'beta', qty: 1 },
  { id: 3, name: 'gamma', qty: 2 },
];
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 160, filterType: 'text', editable: true },
  { key: 'qty', title: '数量', width: 100, filterType: 'number', editable: true },
];
const rowKeyGetter = (row: Row) => row.id;
type Handle = SpreadsheetGridHandle<Row>;
type Props = Partial<SpreadsheetGridProps<Row>>;

const MOCKED = ['columnMenu', 'toolPanel', 'filteringLate', 'excelShortcuts', 'multiRangeSelection', 'columnAutosize', 'columnReorder'] as const;
// 機能のファイルの読み込みを、release() を呼ぶまで止めます(遅い回線の代わり)。
const hold = (name: (typeof MOCKED)[number]) => {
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

const cellTexts = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('.ssg-body-cell[data-ssg-col-key="name"]'), (cell) => cell.textContent);
const menuButton = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('.ssg-header-cell[data-ssg-col-key="name"] [data-ssg-tooltip="列メニュー"]');
const menuPanel = () => document.querySelector('[role="menu"]');
const toolPanel = () => document.querySelector('[aria-label="フィルターを追加する列を選択"]');
const RETRY_WAIT = { timeout: 4000 };

const run = (action: () => void) => {
  act(action);
};
const waitUntil = waitFor;
const settle = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));
const cleanupGrids = cleanup;
const press = (button: HTMLElement) => {
  fireEvent.pointerDown(button, { button: 0, pointerId: 1, pointerType: 'mouse' });
  fireEvent.pointerUp(button, { button: 0, pointerId: 1, pointerType: 'mouse' });
  fireEvent.click(button, { detail: 1 });
};
const key = (container: HTMLElement, name: string) =>
  fireEvent.keyDown(container.querySelector('.ssg-shell') as HTMLElement, { key: name, ctrlKey: true });
const quiet = () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
};
// 読み込みの状態はページで 1 つ(モジュールの中)なので、描くたびに読み直します(keepModules は同じページの 2 つ目の表)。
const mountGrid = async (props: Props, onFeatureLoadError?: (event: GridFeatureLoadError) => void, keepModules = false) => {
  if (!keepModules) vi.resetModules();
  const { SpreadsheetGrid } = await import('./lazy');
  const ref = createRef<Handle>();
  const { container } = render(
    <SpreadsheetGrid<Row>
      ref={ref}
      rows={rows}
      columns={columns}
      rowKeyGetter={rowKeyGetter}
      height={300}
      onFeatureLoadError={onFeatureLoadError}
      {...props}
    />,
  );
  return { container, handle: () => ref.current as Handle };
};

let restore: () => void;
beforeAll(() => {
  restore = installJsdomLayoutStubs();
});
afterAll(() => {
  restore();
});
afterEach(() => {
  cleanup();
  for (const name of MOCKED) vi.doUnmock(`./features/${name}`);
  vi.restoreAllMocks();
});

describe('/lazy: 書かなくても効く機能が後から届く表', () => {
  it('列メニューのボタンは最初から場所を取り、届く前に押したら、届いたときに開く', async () => {
    const release = hold('columnMenu');
    const { container } = await mountGrid({});
    expect(cellTexts(container)).toEqual(['alpha', 'beta', 'gamma']);
    const button = menuButton(container);
    expect(button).not.toBeNull();
    press(button!);
    expect(menuPanel()).toBeNull();
    release();
    await waitUntil(() => expect(menuPanel()).not.toBeNull(), RETRY_WAIT);
    // ボタンは同じ要素のまま(届いたときに見出しを作り直さない)。
    expect(menuButton(container)).toBe(button);
  });

  it('届く前に別の所を押したら控えを捨て、届いても開かない。待ちきれず 2 回押したら、1 回だけ開く', async () => {
    const release = hold('columnMenu');
    const first = await mountGrid({});
    press(menuButton(first.container)!);
    press(document.body);
    release();
    await settle(100);
    expect(menuPanel()).toBeNull();
    cleanupGrids();

    const releaseSecond = hold('columnMenu');
    const second = await mountGrid({});
    press(menuButton(second.container)!);
    press(menuButton(second.container)!);
    releaseSecond();
    await waitUntil(() => expect(menuPanel()).not.toBeNull(), RETRY_WAIT);
  });

  it('届く前の openFilterManager() は届いたら開き、closeFilterManager() で取り消せる', async () => {
    const release = hold('toolPanel');
    const first = await mountGrid({});
    run(() => first.handle().openFilterManager());
    run(() => first.handle().closeFilterManager());
    release();
    await settle(150);
    expect(toolPanel()).toBeNull();
    cleanupGrids();

    const releaseSecond = hold('toolPanel');
    const second = await mountGrid({});
    run(() => second.handle().openFilterManager());
    await settle(50);
    expect(toolPanel()).toBeNull();
    releaseSecond();
    await waitUntil(() => expect(toolPanel()).not.toBeNull(), RETRY_WAIT);
  });

  it('Excel のキーが届く前の Ctrl+R / Ctrl+D は、ブラウザの動きにも値の書き込みにもしない(届いたら効く)', async () => {
    const release = hold('excelShortcuts');
    const onRowsChange = vi.fn();
    const { container, handle } = await mountGrid({ onRowsChange });
    run(() => handle().selectRange({ start: { row: 0, col: 0 }, end: { row: 1, col: 1 } }));
    // fireEvent は、preventDefault されたら false を返す。
    expect(key(container, 'r')).toBe(false);
    expect(key(container, 'd')).toBe(false);
    expect(onRowsChange).not.toHaveBeenCalled();
    release();
    await waitUntil(() => {
      key(container, 'd');
      expect(onRowsChange).toHaveBeenCalled();
    });
    expect((onRowsChange.mock.calls[0]?.[0] as Row[]).map((row) => row.name)).toEqual(['alpha', 'alpha', 'gamma']);
  });

  it('excelShortcuts={false} の表と、Excel のキーを読めなかった表は、Ctrl+R をブラウザに任せる', async () => {
    const off = await mountGrid({ excelShortcuts: false, onRowsChange: () => {} });
    run(() => off.handle().selectCell(0, 0));
    expect(key(off.container, 'r')).toBe(true);
    cleanupGrids();

    vi.doMock('./features/excelShortcuts', () => {
      throw new Error('network');
    });
    quiet();
    const onFeatureLoadError = vi.fn();
    const lost = await mountGrid({ onRowsChange: () => {} }, onFeatureLoadError);
    run(() => lost.handle().selectCell(0, 0));
    expect(key(lost.container, 'r')).toBe(false);
    await waitUntil(() => expect(onFeatureLoadError).toHaveBeenCalled(), RETRY_WAIT);
    expect(onFeatureLoadError.mock.calls[0]?.[0]).toMatchObject({ features: ['excelShortcuts'], locked: false });
    await settle(20);
    expect(key(lost.container, 'r')).toBe(true);
  });

  it('列メニューを読めなかった表はボタンを出さず、retry() で読めたら出て開く', async () => {
    vi.doMock('./features/columnMenu', () => {
      throw new Error('network');
    });
    quiet();
    const onFeatureLoadError = vi.fn<(event: GridFeatureLoadError) => void>();
    const { container } = await mountGrid({}, onFeatureLoadError);
    expect(menuButton(container)).not.toBeNull();
    press(menuButton(container)!);
    await waitUntil(() => expect(onFeatureLoadError).toHaveBeenCalled(), RETRY_WAIT);
    await waitUntil(() => expect(menuButton(container)).toBeNull());
    expect(cellTexts(container)).toEqual(['alpha', 'beta', 'gamma']);
    vi.doUnmock('./features/columnMenu');
    run(() => onFeatureLoadError.mock.calls[0]?.[0].retry());
    await waitUntil(() => expect(menuButton(container)).not.toBeNull(), RETRY_WAIT);
    // 失敗の前に押した分は、後から開かない(時間がたってから急に開かないように)。
    await settle(50);
    expect(menuPanel()).toBeNull();
    press(menuButton(container)!);
    await waitUntil(() => expect(menuPanel()).not.toBeNull(), RETRY_WAIT);
  });

  it('初めから絞り込みのある表は、絞り込む前の行を見せずに待つ', async () => {
    const release = hold('filteringLate');
    const { container } = await mountGrid({
      initialState: { filters: { columnFilters: { name: { kind: 'text', value: 'et' } } } },
    });
    expect(container.querySelector('.ssg-root--loading')).not.toBeNull();
    await settle(50);
    expect(cellTexts(container)).toEqual([]);
    release();
    await waitUntil(() => expect(cellTexts(container)).toEqual(['beta']));
    expect(container.querySelector('.ssg-root--loading')).toBeNull();
  });

  it('初めから絞り込みのある表は、サーバーでは骨組みを描き、ハイドレーションは食い違わない(絞り込みの無い表は行を描く)', async () => {
    vi.resetModules();
    const { SpreadsheetGrid, preloadGridFeatures } = await import('./lazy');
    const grid = (props: Props) => (
      <SpreadsheetGrid<Row> rows={rows} columns={columns} rowKeyGetter={rowKeyGetter} height={300} {...props} />
    );
    const plain = renderToString(grid({}));
    expect(plain).toContain('data-row-key="3"');
    expect(plain).not.toContain('ssg-root--loading');
    const element = grid({ initialState: { filters: { columnFilters: { name: { kind: 'text', value: 'et' } } } } });
    const html = renderToString(element);
    expect(html).toContain('ssg-root--loading');
    expect(html).not.toContain('data-row-key');
    await preloadGridFeatures(['filtering']);
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const recoverable = vi.fn();
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      root = hydrateRoot(host, element, { onRecoverableError: recoverable });
    });
    await waitUntil(() => expect(cellTexts(host)).toEqual(['beta']));
    expect(recoverable).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    act(() => {
      root?.unmount();
    });
    host.remove();
  });

  it('autoSizeColumns の表は、幅が後から変わらないように自動調整を待つ', async () => {
    const release = hold('columnAutosize');
    const { container } = await mountGrid({ autoSizeColumns: 'onMount' });
    await settle(50);
    expect(cellTexts(container)).toEqual([]);
    release();
    await waitUntil(() => expect(cellTexts(container)).toEqual(['alpha', 'beta', 'gamma']));
  });

  it('届く前に applyState() で絞り込むと、届くまで読み込み中になり、届いたら絞り込んだ行になる', async () => {
    const release = hold('filteringLate');
    const { container, handle } = await mountGrid({});
    expect(container.querySelector('.ssg-root--loading')).toBeNull();
    run(() => handle().applyState({ filters: { columnFilters: { name: { kind: 'text', value: 'et' } } } }));
    expect(container.querySelector('.ssg-root--loading')).not.toBeNull();
    release();
    await waitUntil(() => expect(cellTexts(container)).toEqual(['beta']));
    expect(container.querySelector('.ssg-root--loading')).toBeNull();
  });

  it('届く前の selectRanges() は最後の範囲を選び、届いたらすべてを選ぶ(その前に選び直したらそのまま)', async () => {
    const ranges = [
      { type: 'cell' as const, range: { start: { row: 0, col: 0 }, end: { row: 0, col: 1 } } },
      { type: 'cell' as const, range: { start: { row: 2, col: 0 }, end: { row: 2, col: 1 } } },
    ];
    const release = hold('multiRangeSelection');
    const { handle } = await mountGrid({});
    run(() => handle().selectRanges(ranges));
    expect(handle().getSelectionRanges()).toHaveLength(1);
    release();
    await waitUntil(() => expect(handle().getSelectionRanges()).toHaveLength(2));
    cleanupGrids();

    const releaseSecond = hold('multiRangeSelection');
    const second = await mountGrid({});
    run(() => second.handle().selectRanges(ranges));
    run(() => second.handle().selectCell(1, 0));
    releaseSecond();
    await settle(150);
    expect(second.handle().getSelectionRanges()).toHaveLength(1);
  });

  it('切った機能は読まない(preloadGridFeatures を呼ばなければ、ファイルを取りに行かない)', async () => {
    const requested = vi.fn();
    vi.doMock('./features/columnMenu', async (importOriginal) => {
      requested();
      return importOriginal();
    });
    const { container } = await mountGrid({ enableColumnMenu: false });
    await settle(150);
    expect(requested).not.toHaveBeenCalled();
    expect(menuButton(container)).toBeNull();
  });

  // 追加(別視点の見直し): 機能セットの控えを使い回しても、先に描いた表の excelShortcuts={false} や骨組みに引きずられない。
  it('excelShortcuts={false} の表の後に描いた表と、骨組みから描いた表も、届く前の Ctrl+R を受け止める', async () => {
    hold('excelShortcuts');
    const grid = await mountGrid({ excelShortcuts: false, onRowsChange: () => {} });
    run(() => grid.handle().selectCell(0, 0));
    expect(key(grid.container, 'r')).toBe(true);
    // ほかの機能が届くまで待つ(読み込み済みの組み合わせが、次の表と同じになる)。
    await settle(150);
    const next = await mountGrid({ onRowsChange: () => {} }, undefined, true);
    run(() => next.handle().selectCell(0, 0));
    expect(key(next.container, 'r')).toBe(false);
    cleanupGrids();

    // 骨組み(機能を 1 つも使わない)が先に描かれた場合。何も読み終わらないうちに次の表を描く。
    for (const name of MOCKED) hold(name);
    await mountGrid({ autoSizeColumns: 'onMount' });
    const plain = await mountGrid({ onRowsChange: () => {} }, undefined, true);
    run(() => plain.handle().selectCell(0, 0));
    expect(key(plain.container, 'r')).toBe(false);
  });

  it('コードから呼んだ openFilterManager() は、届く前に利用者が別の所を押しても残る(操作の中から呼んだものは捨てる)', async () => {
    const release = hold('toolPanel');
    const { container, handle } = await mountGrid({});
    run(() => handle().openFilterManager());
    key(container, 'x');
    release();
    await waitUntil(() => expect(toolPanel()).not.toBeNull(), RETRY_WAIT);
  });

  it('列の並べ替えが届く前に掴み手を押しても、列の範囲を選ばない', async () => {
    const release = hold('columnReorder');
    const { container, handle } = await mountGrid({ onColumnsChange: () => {} });
    const grip = container.querySelector('.ssg-header-cell[data-ssg-col-key="name"] .ssg-header-grip') as HTMLElement;
    run(() => press(grip));
    expect(handle().getSelection()).toBeNull();
    release();
  });

  it('届く前に applyState() で絞り込むと getRowCounts() は loading になる(AI の道具が絞り込む前の件数を答えない)', async () => {
    const release = hold('filteringLate');
    const { handle } = await mountGrid({});
    expect(handle().getRowCounts().loading).toBe(false);
    run(() => handle().applyState({ filters: { globalText: 'alpha' } }));
    expect(handle().getRowCounts().loading).toBe(true);
    release();
    await waitUntil(() => expect(handle().getRowCounts()).toEqual({ shown: 1, total: 3, loading: false }), RETRY_WAIT);
  });

  it('初めから絞り込みのある表がフィルターを読めなかったら、絞り込む前の行を見せずに読み込み中のままにする', async () => {
    vi.doMock('./features/filteringLate', () => {
      throw new Error('network');
    });
    quiet();
    const onFeatureLoadError = vi.fn();
    const { container } = await mountGrid(
      { initialState: { filters: { globalText: 'alpha', columnFilters: {} } } },
      onFeatureLoadError,
    );
    await waitUntil(() => expect(onFeatureLoadError).toHaveBeenCalled(), RETRY_WAIT);
    expect(onFeatureLoadError.mock.calls[0]?.[0]).toMatchObject({ features: ['filtering'], locked: true });
    await settle(50);
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
  });
});