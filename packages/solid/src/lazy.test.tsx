// 追加(後から読む入口 段 6): Solid 版の入口 `/lazy`(src/lazy.ts)を確かめます(React 版の lazy.integration.test.tsx と同じ場面 +
//   Solid 版だけの作りの場面)。
//   - 後から読む機能が要らない表は、全部入りと同じ DOM を同期で描く(ref もすぐ使える)。
//   - 要る機能があれば骨組み(行も通知も無く、操作できない)を出し、そろったら本物の表を新しく作る。ref はそれまで呼ばない。
//   - 先に読んでおけば最初の描画から本物の表。表ができた後に props で増えた機能は、表を作り直さずに差し込む(届くまで loading)。
//   - ハンドルの print() は呼ばれたときに印刷の機能を読む。読み込みの失敗は console.error で、その機能なしで描く。
//   - 表の機能はその表が使う機能だけ(段 9 で React 版と同じに)。別の表が読んだ機能はその表には入らず、使い始めたらその場で
//     差し込む(並べ替え・選択・ハンドルはそのまま)。どの場面でも Solid の開発時の知らせを出さない。
//   読み込みの状態はページで 1 つ(モジュールの中)なので、テストごとに vi.resetModules で読み直します(@solidjs/testing-library も
//   一緒に読み直す。lazyPopups.test.tsx と同じ理由 = ポータルの中のイベントの委譲を読み直した部品とそろえる)。
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createSignal, flush } from 'solid-js';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import type { GridColumn, ServerSideDataSource, SpreadsheetGridHandle } from './index';

type Row = { id: number; parentId: number | null; name: string; qty: number };
const rows: Row[] = [
  { id: 1, parentId: null, name: 'alpha', qty: 3 },
  { id: 2, parentId: 1, name: 'beta', qty: 1 },
  { id: 3, parentId: null, name: 'gamma', qty: 2 },
];
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 160, filterType: 'text', editable: true },
  { key: 'qty', title: '数量', width: 100, filterType: 'number', editable: true },
];
const rowKeyGetter = (row: Row) => row.id;
const treeData = { getParentKey: (row: Row) => row.parentId, column: 'name' };

type GridFeatureLoadError = import('./lazy').GridFeatureLoadError;
type LazyModule = typeof import('./lazy');
type IndexModule = typeof import('./index');
type TestingLibraryModule = typeof import('@solidjs/testing-library');
let testing: TestingLibraryModule;
const loadLazy = async (): Promise<LazyModule> => {
  vi.resetModules();
  testing = await import('@solidjs/testing-library');
  return import('./lazy');
};
const loadIndex = (): Promise<IndexModule> => import('./index');

const mount = (element: () => ReturnType<LazyModule['SpreadsheetGrid']>) => {
  const view = testing.render(element);
  flush();
  return view;
};
const settle = async (ms = 30) => {
  flush();
  await new Promise((resolve) => setTimeout(resolve, ms));
  flush();
};

// データ行のセルの文字(合計行は除き、ツリーの開閉の印は外す)。Solid 版は左と中央のペインで行が分かれないので、そのまま数える。
const cellTexts = (container: HTMLElement, key = 'name') =>
  Array.from(container.querySelectorAll(`.ssg-body-cell[data-ssg-col-key="${key}"]`))
    .filter((cell) => cell.closest('[data-ssg-total-row]') === null)
    .map((cell) => cell.textContent?.replace(/[▾▸]/g, ''));
// 描くたびに変わる id と、それを指す属性は比べない。
const normalizeHtml = (html: string) => html.replace(/ (id|for|aria-[a-z]+|data-ssg-portal-id)="[^"]*"/g, '');

// Solid の開発時の知らせ(STRICT_READ_UNTRACKED / EFFECT_RELAY_TEAR / REACTIVE_WRITE_IN_OWNED_SCOPE ほか)と、グリッドの
//   console.error / console.warn を集める。
const logs: string[] = [];
const watchConsole = () => {
  logs.length = 0;
  const record = (...args: unknown[]) => {
    logs.push(args.map(String).join(' ').slice(0, 300));
  };
  vi.spyOn(console, 'error').mockImplementation(record);
  vi.spyOn(console, 'warn').mockImplementation(record);
};

beforeAll(() => {
  installJsdomLayoutStubs({ width: 1600, height: 900 });
});
afterEach(() => {
  testing?.cleanup();
  vi.doUnmock('./features/print');
  vi.doUnmock('./features/totalRow');
  vi.doUnmock('./features/rowEdit');
  vi.doUnmock('./features/serverSide');
  vi.restoreAllMocks();
});

// 読み込みに失敗すると 1 秒後に 1 回読み直してから知らせるので、長めに待つ。
const RETRY_WAIT = { timeout: 4000 };

describe('/lazy の入口(Solid 版)', () => {
  it('SpreadsheetGrid と preloadGridFeatures を公開し、コンポーネント以外は全部入りの入口と同じものを公開する', async () => {
    const lazy = await loadLazy();
    const index = await loadIndex();
    const common = await import('./common');
    expect(typeof lazy.SpreadsheetGrid).toBe('function');
    expect(typeof lazy.preloadGridFeatures).toBe('function');
    expect(typeof lazy.preloadGridPopups).toBe('function');
    const lazyNames = Object.keys(lazy).filter((name) => name !== 'SpreadsheetGrid' && name !== 'preloadGridFeatures');
    expect(lazyNames.sort()).toEqual(Object.keys(common).sort());
    // 全部入りの入口も同じもの(common.ts)を公開する(preloadGridPopups だけはそれぞれの入口の部品を読む)。
    for (const name of lazyNames) {
      expect(name in index).toBe(true);
      if (name !== 'preloadGridPopups') expect(lazy[name as keyof LazyModule]).toBe(index[name as keyof IndexModule]);
    }
  });

  it('後から読む機能が要らない表は、最初の描画から全部入りと同じ DOM で、ref もすぐ使える', async () => {
    watchConsole();
    const { SpreadsheetGrid } = await loadLazy();
    let handle: SpreadsheetGridHandle<Row> | undefined;
    const lazyView = mount(() => (
      <SpreadsheetGrid<Row>
        rows={rows}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        height={300}
        ref={(h) => {
          handle = h;
        }}
      />
    ));
    expect(cellTexts(lazyView.container)).toEqual(['alpha', 'beta', 'gamma']);
    expect(handle?.getRowCounts().shown).toBe(3);
    const lazyHtml = normalizeHtml(lazyView.container.innerHTML);
    testing.cleanup();
    const { SpreadsheetGrid: FullSpreadsheetGrid } = await loadIndex();
    const fullView = mount(() => <FullSpreadsheetGrid<Row> rows={rows} columns={columns} rowKeyGetter={rowKeyGetter} height={300} />);
    expect(lazyHtml).toBe(normalizeHtml(fullView.container.innerHTML));
    expect(logs).toEqual([]);
  });

  it('要る機能(ツリーデータ)が届くまでは骨組み、届いたら本物の表を作り ref を渡す', async () => {
    watchConsole();
    const { SpreadsheetGrid } = await loadLazy();
    let handle: SpreadsheetGridHandle<Row> | undefined;
    const onStateChange = vi.fn();
    const { container } = mount(() => (
      <SpreadsheetGrid<Row>
        rows={rows}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        treeData={treeData}
        height={300}
        onStateChange={onStateChange}
        ref={(h) => {
          handle = h;
        }}
      />
    ));
    // 骨組み: 行は無く、読み込み中の表示で、操作できない(inert)。ref は呼ばない。
    expect(cellTexts(container)).toEqual([]);
    expect(container.querySelector('.ssg-root--loading')).not.toBeNull();
    expect(container.querySelector('[inert]')).not.toBeNull();
    expect(handle).toBeUndefined();
    // 骨組みの間の通知は呼ばない(本物の表の通知だけ)。
    expect(onStateChange).not.toHaveBeenCalled();
    await testing.waitFor(() => expect(container.querySelector('.ssg-tree-toggle')).not.toBeNull());
    flush();
    expect(cellTexts(container)).toEqual(['alpha', 'beta', 'gamma']);
    expect(container.querySelector('[inert]')).toBeNull();
    expect(container.querySelector('.ssg-root--loading')).toBeNull();
    expect(container.querySelectorAll('.ssg-root')).toHaveLength(1);
    expect(handle?.getRowCounts().shown).toBe(3);
    handle?.collapseAllTreeRows();
    flush();
    expect(cellTexts(container)).toEqual(['alpha', 'gamma']);
    await settle();
    expect(onStateChange).toHaveBeenCalled();
    expect(logs).toEqual([]);
  });

  it('先に preloadGridFeatures で読んでおけば、最初の描画から本物の表', async () => {
    const { SpreadsheetGrid, preloadGridFeatures } = await loadLazy();
    await preloadGridFeatures(['treeData']);
    let handle: SpreadsheetGridHandle<Row> | undefined;
    const { container } = mount(() => (
      <SpreadsheetGrid<Row>
        rows={rows}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        treeData={treeData}
        height={300}
        ref={(h) => {
          handle = h;
        }}
      />
    ));
    expect(container.querySelector('.ssg-tree-toggle')).not.toBeNull();
    expect(handle).not.toBeUndefined();
  });

  it('表ができた後に props で増えた機能は、表を作り直さずに差し込む(届くまで loading)', async () => {
    watchConsole();
    const { SpreadsheetGrid } = await loadLazy();
    const handles: SpreadsheetGridHandle<Row>[] = [];
    const [totalRow, setTotalRow] = createSignal(false);
    const { container } = mount(() => (
      <SpreadsheetGrid<Row>
        rows={rows}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        height={300}
        totalRow={totalRow()}
        ref={(h) => {
          handles.push(h);
        }}
      />
    ));
    expect(handles).toHaveLength(1);
    const handle = handles[0] as SpreadsheetGridHandle<Row>;
    const root = container.querySelector('.ssg-root');
    handle.applyState({ sort: [{ columnKey: 'qty', direction: 'asc' }] });
    handle.selectCell(1, 0);
    flush();
    const selection = handle.getSelectionRanges();
    expect(cellTexts(container)).toEqual(['beta', 'gamma', 'alpha']);
    setTotalRow(true);
    flush();
    expect(container.querySelector('.ssg-root--loading')).not.toBeNull();
    await testing.waitFor(() => expect(container.querySelector('.ssg-total-row')).not.toBeNull());
    flush();
    expect(container.querySelector('.ssg-root--loading')).toBeNull();
    // 並べ替え・選択・ハンドル・根の要素はそのまま(表を作り直していない)。
    expect(container.querySelector('.ssg-root')).toBe(root);
    expect(cellTexts(container)).toEqual(['beta', 'gamma', 'alpha']);
    expect(handles).toHaveLength(1);
    expect(handle.getState().sort).toEqual([{ columnKey: 'qty', direction: 'asc' }]);
    expect(selection).toHaveLength(1);
    expect(handle.getSelectionRanges()).toEqual(selection);
    expect(logs).toEqual([]);
  });

  // 追加(段 9 / D3-02): props に足した直後(読み終わる前)に機能のメソッドを呼ぶと何もしないので、開発時に 1 回知らせる。
  it('機能を足した直後に、その機能のメソッドを呼ぶと読み込む前だと知らせ、読んだ後は知らせない', async () => {
    watchConsole();
    const { SpreadsheetGrid } = await loadLazy();
    let handle: SpreadsheetGridHandle<Row> | undefined;
    const [find, setFind] = createSignal(false);
    const { container } = mount(() => (
      <SpreadsheetGrid<Row>
        rows={rows}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        height={300}
        find={find()}
        ref={(h) => {
          handle = h;
        }}
      />
    ));
    setFind(true);
    flush();
    handle?.findNext();
    handle?.findNext();
    flush();
    expect(logs.filter((log) => log.includes('`findNext()`'))).toHaveLength(1);
    expect(logs.some((log) => log.includes("preloadGridFeatures(['find'])"))).toBe(true);
    await testing.waitFor(() => {
      logs.length = 0;
      handle?.findNext();
      expect(logs).toEqual([]);
    });
    handle?.openFind();
    await settle();
    expect(container.querySelector('.ssg-find-bar')).not.toBeNull();
    expect(logs).toEqual([]);
  });

  it('表ができた後にフィルハンドル・行ドラッグ・右クリックを足すと、表を作り直さずに中身が届く', async () => {
    watchConsole();
    const { SpreadsheetGrid } = await loadLazy();
    const handles: SpreadsheetGridHandle<Row>[] = [];
    const onSelect = vi.fn();
    const [more, setMore] = createSignal(false);
    const { container } = mount(() => (
      <SpreadsheetGrid<Row>
        rows={rows}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        height={300}
        onRowsChange={() => {}}
        fillHandle={more()}
        enableRowDrag={more()}
        enableContextMenu={more()}
        getContextMenuItems={() => [{ label: '選ぶ', onSelect }]}
        ref={(h) => {
          handles.push(h);
        }}
      />
    ));
    handles[0]?.selectRange({ start: { row: 0, col: 0 }, end: { row: 1, col: 1 } });
    flush();
    expect(container.querySelector('.ssg-fill-handle')).toBeNull();
    setMore(true);
    flush();
    await testing.waitFor(() => expect(container.querySelector('.ssg-fill-handle')).not.toBeNull());
    flush();
    expect(container.querySelector('[data-ssg-col-key="__ssg_row_drag_handle__"]')).not.toBeNull();
    expect(handles).toHaveLength(1);
    const cell = container.querySelector<HTMLElement>('.ssg-body-cell[data-ssg-col-key="qty"]');
    testing.fireEvent.contextMenu(cell as HTMLElement, { clientX: 10, clientY: 10, button: 2 });
    flush();
    const menu = await testing.waitFor(() => {
      const found = document.querySelector('[role="menu"]');
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    expect(menu.textContent).toContain('選ぶ');
    expect(logs).toEqual([]);
  });

  it('serverSide の表は届くまで骨組み、届いたら行を取りに行く', async () => {
    const { SpreadsheetGrid } = await loadLazy();
    const getRows = vi.fn<ServerSideDataSource<Row>['getRows']>((params) =>
      Promise.resolve({ rows: rows.slice(params.startIndex, params.endIndex), totalRowCount: rows.length }),
    );
    let handle: SpreadsheetGridHandle<Row> | undefined;
    const { container } = mount(() => (
      <SpreadsheetGrid<Row>
        rows={[]}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        height={300}
        dataSource={{ getRows }}
        ref={(h) => {
          handle = h;
        }}
      />
    ));
    expect(container.querySelector('.ssg-root--loading')).not.toBeNull();
    expect(handle).toBeUndefined();
    expect(getRows).not.toHaveBeenCalled();
    await testing.waitFor(() => {
      flush();
      expect(cellTexts(container)).toEqual(['alpha', 'beta', 'gamma']);
    });
    expect(getRows).toHaveBeenCalled();
    expect(handle?.getRowCounts().total).toBe(3);
  });

  it('ハンドルの print() は呼ばれたときに印刷の機能を読んでから印刷する', async () => {
    const print = vi.fn(() => Promise.resolve({ status: 'printed' as const, rowCount: 3 }));
    const dispose = vi.fn();
    vi.doMock('./features/print', () => ({
      printFeature: { createPrintCommands: () => ({ print, dispose }) },
    }));
    const { SpreadsheetGrid } = await loadLazy();
    let handle: SpreadsheetGridHandle<Row> | undefined;
    mount(() => (
      <SpreadsheetGrid<Row>
        rows={rows}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        height={300}
        ref={(h) => {
          handle = h;
        }}
      />
    ));
    const result = await handle?.print({ title: '在庫' });
    expect(print).toHaveBeenCalledWith({ title: '在庫' });
    expect(result).toEqual({ status: 'printed', rowCount: 3 });
    // 2 回目は読み込み済みなのですぐ(印刷の機能は表の機能へ差し込まれている)。
    await settle();
    await handle?.print();
    expect(print).toHaveBeenCalledTimes(2);
    testing.cleanup();
    expect(dispose).toHaveBeenCalled();
  });

  it('機能の読み込みに失敗したら console.error に出し、その機能なしで表を描く', async () => {
    vi.doMock('./features/totalRow', () => {
      throw new Error('network');
    });
    watchConsole();
    const { SpreadsheetGrid } = await loadLazy();
    const { container } = mount(() => (
      <SpreadsheetGrid<Row> rows={rows} columns={columns} rowKeyGetter={rowKeyGetter} totalRow height={300} />
    ));
    await testing.waitFor(() => {
      flush();
      expect(cellTexts(container)).toEqual(['alpha', 'beta', 'gamma']);
    }, RETRY_WAIT);
    expect(container.querySelector('.ssg-total-row')).toBeNull();
    expect(logs.filter((message) => message.includes('totalRow'))).toHaveLength(1);
    expect(logs).toHaveLength(1);
  });

  // 追加(2.8.0 / L1-02): 人が操作したときに初めて効く機能だけの表は、読むのを待たない(React 版と同じ)。
  it('検索・右クリック・フィルハンドル・日付のエディタは待たずに行を描き、届いたら全部入りと同じ DOM になる', async () => {
    watchConsole();
    const { SpreadsheetGrid } = await loadLazy();
    const { SpreadsheetGrid: FullSpreadsheetGrid } = await loadIndex();
    let grid: SpreadsheetGridHandle<Row> | undefined;
    const dateColumns: GridColumn<Row>[] = [
      columns[0]!,
      { key: 'qty', title: '日付', width: 120, editable: true, editor: { type: 'date' } },
    ];
    const onRowsChange = vi.fn();
    const props = {
      rows,
      columns: dateColumns,
      rowKeyGetter,
      onRowsChange,
      height: 300,
      find: true,
      fillHandle: true,
      enableContextMenu: 'standard',
      copyFormat: 'rich',
      printShortcut: true,
    } as const;
    const { container } = mount(() => (
      <SpreadsheetGrid<Row>
        {...props}
        ref={(handle: SpreadsheetGridHandle<Row>) => {
          grid = handle;
        }}
      />
    ));
    expect(cellTexts(container)).toEqual(['alpha', 'beta', 'gamma']);
    expect(grid).toBeDefined();
    expect(container.querySelector('.ssg-root--loading')).toBeNull();
    grid?.startEditing(0, 0);
    flush();
    expect(container.querySelector('.ssg-cell-editor-input')).toBeNull();
    grid?.setCellValues([{ rowKey: 1, columnKey: 'name', value: '書けた' }]);
    flush();
    expect(onRowsChange).toHaveBeenCalledTimes(1);
    await testing.waitFor(() => {
      grid?.startEditing(0, 0);
      flush();
      expect(container.querySelector('.ssg-cell-editor-input')).not.toBeNull();
    });
    testing.cleanup();
    const lazy = mount(() => <SpreadsheetGrid<Row> {...props} />);
    const all = mount(() => <FullSpreadsheetGrid<Row> {...props} />);
    await settle();
    expect(normalizeHtml(lazy.container.innerHTML)).toBe(normalizeHtml(all.container.innerHTML));
    expect(logs).toEqual([]);
  });

  // 追加(2.8.0): 検索を待たずに表を描くので、描いた直後(検索を読んでいる間)の openFind() は、届いたら開く。
  it('描いた直後に呼んだ openFind() は、検索が届いたら開く(置換の段も。closeFind で取り消せる)', async () => {
    watchConsole();
    const { SpreadsheetGrid } = await loadLazy();
    const mountGrid = (use: (grid: SpreadsheetGridHandle<Row>) => void) => {
      let grid: SpreadsheetGridHandle<Row> | undefined;
      const { container } = mount(() => (
        <SpreadsheetGrid<Row>
          rows={rows}
          columns={columns}
          rowKeyGetter={rowKeyGetter}
          onRowsChange={() => {}}
          height={300}
          find={{ replace: true }}
          ref={(handle: SpreadsheetGridHandle<Row>) => {
            grid = handle;
          }}
        />
      ));
      use(grid!);
      flush();
      return container;
    };
    const opened = mountGrid((grid) => grid.openFind({ query: 'beta', replace: true }));
    const canceled = mountGrid((grid) => {
      grid.openFind('beta');
      grid.closeFind();
    });
    expect(opened.querySelector('.ssg-find-bar')).toBeNull();
    await testing.waitFor(() => {
      expect(opened.querySelector<HTMLInputElement>('.ssg-find-bar input')?.value).toBe('beta');
    });
    expect(opened.querySelector('.ssg-find-bar [aria-expanded="true"]')).not.toBeNull();
    expect(canceled.querySelector('.ssg-find-bar')).toBeNull();
    expect(logs).toEqual([]);
  });

  it('骨組みの行の数は、この後に出す行の数と同じ(L1-06 / L2-04)', async () => {
    const { SpreadsheetGrid } = await loadLazy();
    const { container } = mount(() => (
      <SpreadsheetGrid<Row> rows={rows} columns={columns} rowKeyGetter={rowKeyGetter} totalRow height="auto" />
    ));
    const indexes = Array.from(container.querySelectorAll('[data-skeleton-row]')).map((row) => row.getAttribute('data-row-index'));
    expect(new Set(indexes).size).toBe(3);
  });

  it('onFeatureLoadError: 読めなかった機能と理由を知らせ、retry() で読めたら表を作り直さずに戻る', async () => {
    let broken = true;
    vi.doMock('./features/rowEdit', async (importOriginal) => {
      if (broken) {
        throw new Error('network');
      }
      return importOriginal();
    });
    watchConsole();
    const { SpreadsheetGrid } = await loadLazy();
    let grid: SpreadsheetGridHandle<Row> | undefined;
    const onFeatureLoadError = vi.fn<(event: GridFeatureLoadError) => void>();
    const { container } = mount(() => (
      <SpreadsheetGrid<Row>
        ref={(handle: SpreadsheetGridHandle<Row>) => {
          grid = handle;
        }}
        rows={rows}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        validateRow={() => null}
        onRowsChange={() => {}}
        onFeatureLoadError={onFeatureLoadError}
        height={300}
      />
    ));
    await testing.waitFor(() => expect(onFeatureLoadError).toHaveBeenCalledTimes(1), RETRY_WAIT);
    flush();
    const event = onFeatureLoadError.mock.calls[0]![0];
    expect(event.features).toEqual(['rowEdit']);
    expect(event.locked).toBe(true);
    const root = container.querySelector('.ssg-root');
    grid?.startEditing(0, 0);
    flush();
    expect(container.querySelector('.ssg-cell-editor-input')).toBeNull();
    broken = false;
    event.retry();
    await testing.waitFor(() => {
      flush();
      grid?.startEditing(0, 0);
      flush();
      expect(container.querySelector('.ssg-cell-editor-input')).not.toBeNull();
    }, RETRY_WAIT);
    expect(container.querySelector('.ssg-root')).toBe(root);
    expect(onFeatureLoadError).toHaveBeenCalledTimes(1);
    // 知らせは読み込みの失敗の 1 つだけ(Solid の開発時の知らせは無い)。
    expect(logs).toHaveLength(1);
  });

  it('V1-01: 失敗の知らせの中ですぐ retry() を呼んでも読み直す', async () => {
    let broken = true;
    vi.doMock('./features/rowEdit', async (importOriginal) => {
      if (broken) {
        throw new Error('network');
      }
      return importOriginal();
    });
    watchConsole();
    const { SpreadsheetGrid } = await loadLazy();
    let grid: SpreadsheetGridHandle<Row> | undefined;
    const onFeatureLoadError = vi.fn((event: GridFeatureLoadError) => {
      broken = false;
      event.retry();
    });
    const { container } = mount(() => (
      <SpreadsheetGrid<Row>
        ref={(handle: SpreadsheetGridHandle<Row>) => {
          grid = handle;
        }}
        rows={rows}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        validateRow={() => null}
        onRowsChange={() => {}}
        onFeatureLoadError={onFeatureLoadError}
        height={300}
      />
    ));
    await testing.waitFor(() => {
      flush();
      expect(cellTexts(container)).toEqual(['alpha', 'beta', 'gamma']);
    }, RETRY_WAIT);
    grid?.startEditing(0, 0);
    flush();
    expect(container.querySelector('.ssg-cell-editor-input')).not.toBeNull();
    expect(onFeatureLoadError).toHaveBeenCalledTimes(1);
    expect(logs).toHaveLength(1);
  });

  it('V1-02: 読めなかった機能の prop を外すと、読み取り専用も戻る(足し直すとまた読み取り専用)', async () => {
    vi.doMock('./features/rowEdit', () => {
      throw new Error('network');
    });
    watchConsole();
    const { SpreadsheetGrid } = await loadLazy();
    let grid: SpreadsheetGridHandle<Row> | undefined;
    const onRowsChange = vi.fn();
    const [checked, setChecked] = createSignal(true);
    const { container } = mount(() => (
      <SpreadsheetGrid<Row>
        ref={(handle: SpreadsheetGridHandle<Row>) => {
          grid = handle;
        }}
        rows={rows}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        validateRow={checked() ? () => null : undefined}
        onRowsChange={onRowsChange}
        height={300}
      />
    ));
    const write = () => {
      grid?.setCellValues([{ rowKey: 1, columnKey: 'name', value: '書けた' }]);
      flush();
      return onRowsChange.mock.calls.length;
    };
    await testing.waitFor(() => {
      flush();
      expect(cellTexts(container)).toEqual(['alpha', 'beta', 'gamma']);
    }, RETRY_WAIT);
    expect(write()).toBe(0);
    setChecked(false);
    flush();
    expect(write()).toBe(1);
    setChecked(true);
    flush();
    expect(write()).toBe(1);
  });

  it('L1-01 / L2-01: 行の検査を読めなかった表は読み取り専用、サーバーの行の機能を読めなかった表は読み込み中のまま', async () => {
    vi.doMock('./features/rowEdit', () => {
      throw new Error('network');
    });
    vi.doMock('./features/serverSide', () => {
      throw new Error('network');
    });
    watchConsole();
    const { SpreadsheetGrid } = await loadLazy();
    let grid: SpreadsheetGridHandle<Row> | undefined;
    const onRowsChange = vi.fn();
    const { container } = mount(() => (
      <SpreadsheetGrid<Row>
        ref={(handle: SpreadsheetGridHandle<Row>) => {
          grid = handle;
        }}
        rows={rows}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        validateRow={() => 'だめ'}
        onRowsChange={onRowsChange}
        height={300}
      />
    ));
    await testing.waitFor(() => {
      flush();
      expect(cellTexts(container)).toEqual(['alpha', 'beta', 'gamma']);
    }, RETRY_WAIT);
    grid?.setCellValues([{ rowKey: 1, columnKey: 'name', value: '書けた' }]);
    grid?.startEditing(0, 0);
    flush();
    expect(container.querySelector('.ssg-cell-editor-input')).toBeNull();
    expect(onRowsChange).not.toHaveBeenCalled();
    expect(logs.filter((message) => message.includes('読み取り専用'))).toHaveLength(1);

    const server = mount(() => (
      <SpreadsheetGrid<Row>
        rows={[]}
        dataSource={{ getRows: async () => ({ rows, totalRowCount: 3 }) }}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        height={300}
      />
    ));
    await testing.waitFor(() => {
      flush();
      expect(logs.some((message) => message.includes('serverSide'))).toBe(true);
    }, RETRY_WAIT);
    flush();
    expect(server.container.querySelector('.ssg-root--loading')).not.toBeNull();
    expect(server.container.textContent).not.toContain('表示する行がありません');
  });

  // 変更(段 9 / R2-03): 表の機能セットは使う機能だけ(React 版と同じ)。前はページで読んだすべての機能を入れていて、別の表が
  //   機能を読むたびに、その機能を使わない表もエンジンの部品と導く関数を作り直していた(行の並べ替えもやり直す)。
  it('別の表が読んだ機能はこの表に入れず(並べ替えをやり直さない)、使い始めたらその場で差し込む', async () => {
    watchConsole();
    const { SpreadsheetGrid } = await loadLazy();
    const handles: SpreadsheetGridHandle<Row>[] = [];
    const [second, setSecond] = createSignal(false);
    const [firstTree, setFirstTree] = createSignal(false);
    // 1 つ目の表の並べ替えの列の値の読み口(並べ替えをやり直すと呼ばれる)。
    const readQty = vi.fn((row: Row) => row.qty);
    const firstColumns: GridColumn<Row>[] = [
      { key: 'name', title: '名前', width: 160, filterType: 'text', editable: true },
      { key: 'qty', title: '数量', width: 100, filterType: 'number', getValue: readQty },
    ];
    const { container } = mount(() => (
      <>
        <div data-testid="first">
          <SpreadsheetGrid<Row>
            rows={rows}
            columns={firstColumns}
            rowKeyGetter={rowKeyGetter}
            treeData={firstTree() ? treeData : undefined}
            height={300}
            ref={(h) => {
              handles.push(h);
            }}
          />
        </div>
        {second() ? (
          <div data-testid="second">
            <SpreadsheetGrid<Row> rows={rows} columns={columns} rowKeyGetter={rowKeyGetter} treeData={treeData} height={300} />
          </div>
        ) : null}
      </>
    ));
    const first = container.querySelector<HTMLElement>('[data-testid="first"]') as HTMLElement;
    const root = first.querySelector('.ssg-root');
    const handle = handles[0] as SpreadsheetGridHandle<Row>;
    handle.applyState({ sort: [{ columnKey: 'qty', direction: 'desc' }] });
    handle.selectCell(2, 1);
    flush();
    const selection = handle.getSelectionRanges();
    expect(cellTexts(first)).toEqual(['alpha', 'gamma', 'beta']);
    await settle();
    const readsBefore = readQty.mock.calls.length;
    setSecond(true);
    flush();
    await testing.waitFor(() => expect(container.querySelector('[data-testid="second"] .ssg-tree-toggle')).not.toBeNull());
    await settle();
    // 1 つ目の表はツリーの機能を使っていないので、機能セットも行の並びも変わらない(作り直さず、並べ替えもやり直さない)。
    expect(first.querySelector('.ssg-root')).toBe(root);
    expect(handles).toHaveLength(1);
    expect(first.querySelector('.ssg-tree-toggle')).toBeNull();
    expect(readQty.mock.calls.length).toBe(readsBefore);
    expect(cellTexts(first)).toEqual(['alpha', 'gamma', 'beta']);
    // 使い始めたら、読み込み済みなのでその場で差し込む(読み込み中にしない・作り直さない)。
    setFirstTree(true);
    flush();
    expect(first.querySelector('.ssg-root--loading')).toBeNull();
    await settle();
    expect(first.querySelector('.ssg-tree-toggle')).not.toBeNull();
    expect(first.querySelector('.ssg-root')).toBe(root);
    expect(handles).toHaveLength(1);
    expect(handle.getState().sort).toEqual([{ columnKey: 'qty', direction: 'desc' }]);
    expect(handle.getSelectionRanges()).toEqual(selection);
    expect(logs).toEqual([]);
  });

  // 追加(段 9 / R2-01・R2-02): 骨組みは最初からの機能だけで描く(読み込み済みの機能の開発時の警告を、通知を外した骨組みの props に
  //   対して出さない)。
  it('一部の機能だけが読み込み済みでも、骨組みは機能の警告を出さない', async () => {
    watchConsole();
    const { SpreadsheetGrid, preloadGridFeatures } = await loadLazy();
    await preloadGridFeatures(['newRow']);
    const onRowsChange = vi.fn();
    const { container } = mount(() => (
      <SpreadsheetGrid<Row>
        rows={rows}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        totalRow
        newRow
        createRow={() => ({ id: 9, parentId: null, name: '', qty: 0 })}
        onRowsChange={onRowsChange}
        height={300}
      />
    ));
    expect(container.querySelector('.ssg-root--loading')).not.toBeNull();
    await testing.waitFor(() => expect(container.querySelector('.ssg-total-row')).not.toBeNull());
    await settle();
    expect(container.querySelector('.ssg-body-row--new')).not.toBeNull();
    expect(logs).toEqual([]);
  });

  // 追加(段 9 / D3-03): 後から届いたエディタの部品(検索できる選択・カレンダーの日付)で開いても、開発時の知らせを出さない。
  it('後から読んだエディタで開いても、Solid の開発時の知らせを出さない', async () => {
    watchConsole();
    const { SpreadsheetGrid } = await loadLazy();
    type EditRow = { id: number; kind: string; day: string };
    const editRows: EditRow[] = [{ id: 1, kind: 'a', day: '2026-12-01' }];
    const editColumns: GridColumn<EditRow>[] = [
      {
        key: 'kind',
        title: '種類',
        width: 120,
        editable: true,
        editor: { type: 'select', search: true, options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
      },
      { key: 'day', title: '日付', width: 140, editable: true, editor: { type: 'date', picker: 'calendar' } },
    ];
    const handles: SpreadsheetGridHandle<EditRow>[] = [];
    const { container } = mount(() => (
      <SpreadsheetGrid<EditRow>
        rows={editRows}
        columns={editColumns}
        rowKeyGetter={(row) => row.id}
        onRowsChange={() => {}}
        height={300}
        ref={(h) => {
          handles.push(h);
        }}
      />
    ));
    await testing.waitFor(() => expect(handles).toHaveLength(1));
    await settle();
    const handle = handles[0] as SpreadsheetGridHandle<EditRow>;
    for (const col of [0, 1]) {
      handle.selectCell(0, col);
      handle.startEditing();
      flush();
      await settle();
      expect(container.querySelector('.ssg-cell-editor')).not.toBeNull();
      handle.focus();
      testing.fireEvent.keyDown(document.activeElement ?? container, { key: 'Escape' });
      flush();
      await settle();
    }
    expect(logs).toEqual([]);
  });
});