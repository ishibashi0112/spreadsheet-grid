// 追加(後から読む入口 2026-12-17): 入口 `/lazy`(src/lazy.ts)を確かめます。
//   - 後から読む機能が要らない表は、全部入りと同じ DOM を同期で描く(ref もすぐ使える)。
//   - 要る機能があれば骨組み(行も通知も無く、操作できない)を出し、そろったら本物の表を新しく作る。ref はそれまで null。
//   - 先に読んでおけば最初の描画から本物の表。表ができた後に props で増えた機能は、表を作り直さずに差し込む(届くまで loading)。
//   - ハンドルの print() は呼ばれたときに印刷の機能を読む。読み込みの失敗は console.error で、その機能なしで描く。
//   - 追加(段 4): フックの 4 つの機能(フィルハンドル・行ドラッグ・右クリック・serverSide)は、入口がフックだけを最初から持ち、
//     中身が後から届いてもフックの順番が変わらない(表を作り直さない・React の警告が出ない)。
//   読み込みの状態はページで 1 つ(モジュールの中)なので、テストごとに vi.resetModules で読み直します。
// @vitest-environment jsdom
import { StrictMode, createRef, useEffect, useRef } from 'react';
import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import { render, cleanup, act, waitFor, fireEvent } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { SpreadsheetGrid as FullSpreadsheetGrid } from './SpreadsheetGrid';
import * as full from './index';
import { installJsdomLayoutStubs } from './testing';
import type { GridFeatureLoadError } from './lazy';
import type {
  GridColumn,
  ServerSideDataSource,
  SpreadsheetGridHandle,
  SpreadsheetGridProps,
} from './model/gridTypes';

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

type LazyModule = typeof import('./lazy');
const loadLazy = async (): Promise<LazyModule> => {
  vi.resetModules();
  return import('./lazy');
};

// データ行のセルの文字(合計行は除き、ツリーの開閉の印は外す)。
const cellTexts = (container: HTMLElement, key = 'name') =>
  Array.from(container.querySelectorAll(`.ssg-body-cell[data-ssg-col-key="${key}"]`))
    .filter((cell) => cell.closest('[data-ssg-total-row]') === null)
    .map((cell) => cell.textContent?.replace(/[▾▸]/g, ''));
// useId で付く id と、それを指す属性は描くたびに違うので比べない。
const normalizeHtml = (html: string) => html.replace(/ (id|for|aria-[a-z]+|data-ssg-portal-id)="[^"]*"/g, '');

let restore: () => void;
beforeAll(() => {
  restore = installJsdomLayoutStubs();
});
afterAll(() => {
  restore();
});
afterEach(() => {
  cleanup();
  vi.doUnmock('./features/print');
  vi.doUnmock('./features/totalRow');
  vi.doUnmock('./features/rowEdit');
  vi.doUnmock('./features/serverSide');
  vi.restoreAllMocks();
});

// 読み込みに失敗すると 1 秒後に 1 回読み直してから知らせるので、長めに待つ。
const RETRY_WAIT = { timeout: 4000 };

describe('/lazy の入口', () => {
  it('SpreadsheetGrid と preloadGridFeatures を公開し、コンポーネント以外は全部入りの入口と同じ名前で公開する', async () => {
    const lazy = await loadLazy();
    expect(typeof lazy.SpreadsheetGrid).toBe('function');
    expect(typeof lazy.preloadGridFeatures).toBe('function');
    expect(typeof lazy.preloadGridPopups).toBe('function');
    const fullNames = Object.keys(full).filter((name) => name !== 'SpreadsheetGrid');
    const lazyNames = Object.keys(lazy).filter((name) => name !== 'SpreadsheetGrid' && name !== 'preloadGridFeatures');
    expect(lazyNames.sort()).toEqual(fullNames.sort());
  });

  it('後から読む機能が要らない表は、最初の描画から全部入りと同じ DOM で、ref もすぐ使える', async () => {
    const { SpreadsheetGrid } = await loadLazy();
    const props: SpreadsheetGridProps<Row> = { rows, columns, rowKeyGetter, height: 300 };
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const lazyView = render(<SpreadsheetGrid<Row> {...props} ref={ref} />);
    expect(cellTexts(lazyView.container)).toEqual(['alpha', 'beta', 'gamma']);
    expect(ref.current?.getRowCounts().shown).toBe(3);
    const lazyHtml = normalizeHtml(lazyView.container.innerHTML);
    cleanup();
    const fullView = render(<FullSpreadsheetGrid<Row> {...props} />);
    expect(lazyHtml).toBe(normalizeHtml(fullView.container.innerHTML));
  });

  it('要る機能(ツリーデータ)が届くまでは骨組み、届いたら本物の表を作り ref を渡す', async () => {
    const { SpreadsheetGrid } = await loadLazy();
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const onStateChange = vi.fn();
    const { container } = render(
      <SpreadsheetGrid<Row>
        rows={rows}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        treeData={treeData}
        height={300}
        onStateChange={onStateChange}
        ref={ref}
      />,
    );
    // 骨組み: 行は無く、読み込み中の表示で、操作できない(inert)。ref は null。
    expect(cellTexts(container)).toEqual([]);
    expect(container.querySelector('.ssg-root--loading')).not.toBeNull();
    expect(container.querySelector('[inert]')).not.toBeNull();
    expect(ref.current).toBeNull();
    // 骨組みの間の通知は呼ばない(本物の表の通知だけ)。
    expect(onStateChange).not.toHaveBeenCalled();
    await waitFor(() => expect(container.querySelector('.ssg-tree-toggle')).not.toBeNull());
    expect(cellTexts(container)).toEqual(['alpha', 'beta', 'gamma']);
    expect(container.querySelector('[inert]')).toBeNull();
    expect(container.querySelector('.ssg-root--loading')).toBeNull();
    expect(ref.current?.getRowCounts().shown).toBe(3);
    act(() => {
      ref.current?.collapseAllTreeRows();
    });
    expect(cellTexts(container)).toEqual(['alpha', 'gamma']);
    expect(onStateChange).toHaveBeenCalled();
  });

  it('先に preloadGridFeatures で読んでおけば、最初の描画から本物の表', async () => {
    const { SpreadsheetGrid, preloadGridFeatures } = await loadLazy();
    await preloadGridFeatures(['treeData']);
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const { container } = render(
      <SpreadsheetGrid<Row> rows={rows} columns={columns} rowKeyGetter={rowKeyGetter} treeData={treeData} height={300} ref={ref} />,
    );
    expect(container.querySelector('.ssg-tree-toggle')).not.toBeNull();
    expect(ref.current).not.toBeNull();
  });

  it('表ができた後に props で増えた機能は、表を作り直さずに差し込む(届くまで loading)', async () => {
    const { SpreadsheetGrid } = await loadLazy();
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const props = { rows, columns, rowKeyGetter, height: 300, ref };
    const { container, rerender } = render(<SpreadsheetGrid<Row> {...props} />);
    act(() => {
      ref.current?.applyState({ sort: [{ columnKey: 'qty', direction: 'asc' }] });
      ref.current?.selectCell(1, 0);
    });
    const handle = ref.current;
    const selection = ref.current?.getSelectionRanges();
    expect(cellTexts(container)).toEqual(['beta', 'gamma', 'alpha']);
    rerender(<SpreadsheetGrid<Row> {...props} totalRow />);
    expect(container.querySelector('.ssg-root--loading')).not.toBeNull();
    await waitFor(() => expect(container.querySelector('.ssg-total-row')).not.toBeNull());
    expect(container.querySelector('.ssg-root--loading')).toBeNull();
    // 並べ替え・選択・ハンドルはそのまま(表を作り直していない)。
    expect(cellTexts(container)).toEqual(['beta', 'gamma', 'alpha']);
    expect(ref.current).toBe(handle);
    expect(ref.current?.getState().sort).toEqual([{ columnKey: 'qty', direction: 'asc' }]);
    expect(selection).toHaveLength(1);
    expect(ref.current?.getSelectionRanges()).toEqual(selection);
  });

  // 追加(段 9 / R1-01): 表ができた後に部品(コントローラ)を差し替える機能を足しても、React の「描く途中で別の部品を更新した」
  //   警告を出さない(差し替えた部品の購読者へは描き終わった後に知らせる)。開発時の警告(console.warn)も出さない。
  it('表ができた後に検索・変更の追跡・行の編集・自動の高さを足しても、console.error / console.warn を出さない', async () => {
    const { SpreadsheetGrid } = await loadLazy();
    const errors = vi.spyOn(console, 'error');
    const warns = vi.spyOn(console, 'warn');
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const onRowsChange = vi.fn();
    const props = { rows, columns, rowKeyGetter, height: 300, ref, onRowsChange };
    const { container, rerender } = render(<SpreadsheetGrid<Row> {...props} />);
    act(() => {
      ref.current?.selectCell(1, 0);
    });
    rerender(
      <SpreadsheetGrid<Row> {...props} find trackChanges editMode="row" autoHeight />,
    );
    await waitFor(() => expect(container.querySelector('.ssg-root--loading')).toBeNull());
    await act(async () => {
      ref.current?.openFind();
      await Promise.resolve();
    });
    expect(container.querySelector('.ssg-find-bar')).not.toBeNull();
    expect(ref.current?.getSelectionRanges()).toHaveLength(1);
    expect(errors).not.toHaveBeenCalled();
    expect(warns).not.toHaveBeenCalled();
  });

  // 追加(段 9 / D3-02): props に足した直後(読み終わる前)に機能のメソッドを呼ぶと何もしないので、開発時に 1 回知らせる。
  it('機能を足した直後に、その機能のメソッドを呼ぶと読み込む前だと知らせ、読んだ後は知らせない', async () => {
    const { SpreadsheetGrid } = await loadLazy();
    const warns = vi.spyOn(console, 'warn');
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const props = { rows, columns, rowKeyGetter, height: 300, ref };
    const { container, rerender } = render(<SpreadsheetGrid<Row> {...props} />);
    rerender(<SpreadsheetGrid<Row> {...props} find pagination />);
    act(() => {
      ref.current?.findNext();
      ref.current?.findNext();
      expect(ref.current?.getPageInfo()).toBeNull();
    });
    const messages = warns.mock.calls.map((call) => String(call[0]));
    expect(messages.filter((message) => message.includes('`findNext()`'))).toHaveLength(1);
    expect(messages.some((message) => message.includes("preloadGridFeatures(['find'])"))).toBe(true);
    expect(messages.some((message) => message.includes('`getPageInfo()`') && message.includes('`pagination`'))).toBe(
      true,
    );
    await waitFor(() => {
      expect(container.querySelector('.ssg-root--loading')).toBeNull();
      warns.mockClear();
      act(() => ref.current?.findNext());
      expect(warns).not.toHaveBeenCalled();
    });
    warns.mockClear();
    await act(async () => {
      ref.current?.openFind();
      await Promise.resolve();
    });
    expect(container.querySelector('.ssg-find-bar')).not.toBeNull();
    expect(ref.current?.getPageInfo()).not.toBeNull();
    expect(warns).not.toHaveBeenCalled();
  });

  // 追加(段 9 / R2-01): 骨組みは最初からの機能だけで描く(読み込み済みの機能の開発時の警告を、通知を外した骨組みの props に
  //   対して出さない)。
  it('一部の機能だけが読み込み済みでも、骨組みは機能の警告を出さない', async () => {
    const { SpreadsheetGrid, preloadGridFeatures } = await loadLazy();
    await preloadGridFeatures(['newRow']);
    const warns = vi.spyOn(console, 'warn');
    const errors = vi.spyOn(console, 'error');
    const { container } = render(
      <SpreadsheetGrid<Row>
        rows={rows}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        totalRow
        newRow
        createRow={() => ({ id: 9, parentId: null, name: '', qty: 0 })}
        onRowsChange={() => {}}
        height={300}
      />,
    );
    expect(container.querySelector('.ssg-root--loading')).not.toBeNull();
    await waitFor(() => expect(container.querySelector('.ssg-total-row')).not.toBeNull());
    expect(container.querySelector('.ssg-body-row--new')).not.toBeNull();
    expect(warns).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
  });

  it('表ができた後にフィルハンドル・行ドラッグ・右クリックを足すと、表を作り直さずに中身が届く(段 4)', async () => {
    const { SpreadsheetGrid } = await loadLazy();
    const error = vi.spyOn(console, 'error');
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const onSelect = vi.fn();
    const props = { rows, columns, rowKeyGetter, height: 300, ref, onRowsChange: () => {} };
    const { container, rerender } = render(<SpreadsheetGrid<Row> {...props} />);
    const handle = ref.current;
    act(() => {
      ref.current?.selectRange({ start: { row: 0, col: 0 }, end: { row: 1, col: 1 } });
    });
    expect(container.querySelector('.ssg-fill-handle')).toBeNull();
    rerender(
      <SpreadsheetGrid<Row>
        {...props}
        fillHandle
        enableRowDrag
        enableContextMenu
        getContextMenuItems={() => [{ label: '選ぶ', onSelect }]}
      />,
    );
    await waitFor(() => expect(container.querySelector('.ssg-fill-handle')).not.toBeNull());
    expect(container.querySelector('[data-ssg-col-key="__ssg_row_drag_handle__"]')).not.toBeNull();
    expect(ref.current).toBe(handle);
    const cell = container.querySelector<HTMLElement>('.ssg-body-cell[data-ssg-col-key="qty"]');
    act(() => {
      fireEvent.contextMenu(cell!, { clientX: 10, clientY: 10, button: 2 });
    });
    const menu = await waitFor(() => {
      const found = document.querySelector('[role="menu"]');
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    expect(menu.textContent).toContain('選ぶ');
    // フックの順番が変わったときの React の警告("Rendered more hooks" ほか)が出ていない。
    expect(error.mock.calls.filter((call) => /hook/i.test(String(call[0])))).toEqual([]);
  });

  it('serverSide の表は届くまで骨組み、届いたら行を取りに行く(段 4)', async () => {
    const { SpreadsheetGrid } = await loadLazy();
    const getRows = vi.fn<ServerSideDataSource<Row>['getRows']>((params) =>
      Promise.resolve({ rows: rows.slice(params.startIndex, params.endIndex), totalRowCount: rows.length }),
    );
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const { container } = render(
      <SpreadsheetGrid<Row>
        rows={[]}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        height={300}
        dataSource={{ getRows }}
        ref={ref}
      />,
    );
    expect(container.querySelector('.ssg-root--loading')).not.toBeNull();
    expect(ref.current).toBeNull();
    await waitFor(() => expect(cellTexts(container)).toEqual(['alpha', 'beta', 'gamma']));
    expect(getRows).toHaveBeenCalled();
    expect(ref.current?.getRowCounts().total).toBe(3);
  });

  it('ハンドルの print() は呼ばれたときに印刷の機能を読んでから印刷する(StrictMode でも)', async () => {
    const print = vi.fn(() => Promise.resolve({ status: 'printed' as const, rowCount: 3 }));
    vi.doMock('./features/print', () => ({
      printFeature: { createPrintCommands: () => ({ print, dispose: () => {} }) },
    }));
    const { SpreadsheetGrid } = await loadLazy();
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    render(
      <StrictMode>
        <SpreadsheetGrid<Row> rows={rows} columns={columns} rowKeyGetter={rowKeyGetter} height={300} ref={ref} />
      </StrictMode>,
    );
    const handle = ref.current as SpreadsheetGridHandle<Row>;
    let result: Awaited<ReturnType<SpreadsheetGridHandle<Row>['print']>> | undefined;
    await act(async () => {
      result = await handle.print({ title: '在庫' });
    });
    expect(print).toHaveBeenCalledWith({ title: '在庫' });
    expect(result).toEqual({ status: 'printed', rowCount: 3 });
    // 2 回目は読み込み済みなのですぐ。
    await act(async () => {
      await handle.print();
    });
    expect(print).toHaveBeenCalledTimes(2);
  });

  it('機能の読み込みに失敗したら console.error に出し、その機能なしで表を描く', async () => {
    vi.doMock('./features/totalRow', () => {
      throw new Error('network');
    });
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { SpreadsheetGrid } = await loadLazy();
    const { container } = render(
      <SpreadsheetGrid<Row> rows={rows} columns={columns} rowKeyGetter={rowKeyGetter} totalRow height={300} />,
    );
    await waitFor(() => expect(cellTexts(container)).toEqual(['alpha', 'beta', 'gamma']), RETRY_WAIT);
    expect(container.querySelector('.ssg-total-row')).toBeNull();
    const messages = error.mock.calls.map((call) => String(call[0]));
    expect(messages.filter((message) => message.includes('totalRow'))).toHaveLength(1);
  });

  // 追加(2.8.0 / L1-02): 人が操作したときに初めて効く機能だけの表は、読むのを待たない。
  it('検索・右クリック・フィルハンドル・日付のエディタは待たずに行を描き、届いたら全部入りと同じ DOM になる', async () => {
    const { SpreadsheetGrid } = await loadLazy();
    const ref = createRef<SpreadsheetGridHandle<Row>>();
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
    const { container } = render(<SpreadsheetGrid<Row> {...props} ref={ref} />);
    expect(cellTexts(container)).toEqual(['alpha', 'beta', 'gamma']);
    expect(ref.current).not.toBeNull();
    expect(container.querySelector('.ssg-root--loading')).toBeNull();
    // エディタが届くまでは、編集だけを始めない(ハンドルの書き込みは効く)。
    act(() => {
      ref.current?.startEditing(0, 0);
    });
    expect(container.querySelector('.ssg-cell-editor-input')).toBeNull();
    act(() => {
      ref.current?.setCellValues([{ rowKey: 1, columnKey: 'name', value: '書けた' }]);
    });
    expect(onRowsChange).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      act(() => {
        ref.current?.startEditing(0, 0);
      });
      expect(container.querySelector('.ssg-cell-editor-input')).not.toBeNull();
    }, RETRY_WAIT);
    cleanup();
    // 届いた後は全部入りと同じ。
    const lazy = render(<SpreadsheetGrid<Row> {...props} />);
    const all = render(<FullSpreadsheetGrid<Row> {...props} />);
    expect(normalizeHtml(lazy.container.innerHTML)).toBe(normalizeHtml(all.container.innerHTML));
  }, 20_000);

  // 追加(2.8.0): 検索を待たずに表を描くので、描いた直後(検索を読んでいる間)の openFind() は、届いたら開く。
  it('描いた直後の effect で呼んだ openFind() は、検索が届いたら開く(置換の段も。closeFind で取り消せる)', async () => {
    const { SpreadsheetGrid } = await loadLazy();
    const warns = vi.spyOn(console, 'warn');
    function App({ cancel }: { cancel: boolean }) {
      const ref = useRef<SpreadsheetGridHandle<Row>>(null);
      useEffect(() => {
        ref.current?.openFind({ query: 'beta', replace: true });
        if (cancel) {
          ref.current?.closeFind();
        }
      }, [cancel]);
      return (
        <SpreadsheetGrid<Row>
          ref={ref}
          rows={rows}
          columns={columns}
          rowKeyGetter={rowKeyGetter}
          onRowsChange={() => {}}
          height={300}
          find={{ replace: true }}
        />
      );
    }
    const opened = render(<App cancel={false} />);
    const canceled = render(<App cancel />);
    expect(opened.container.querySelector('.ssg-find-bar')).toBeNull();
    await waitFor(() => {
      expect(opened.container.querySelector<HTMLInputElement>('.ssg-find-bar input')?.value).toBe('beta');
    }, RETRY_WAIT);
    expect(opened.container.querySelector('.ssg-find-bar [aria-expanded="true"]')).not.toBeNull();
    expect(canceled.container.querySelector('.ssg-find-bar')).toBeNull();
    expect(warns).not.toHaveBeenCalled();
  });

  it('骨組みの行の数は、この後に出す行の数と同じ(L1-06 / L2-04)', async () => {
    const { SpreadsheetGrid } = await loadLazy();
    const { container } = render(
      <SpreadsheetGrid<Row> rows={rows} columns={columns} rowKeyGetter={rowKeyGetter} totalRow height="auto" />,
    );
    const indexes = Array.from(container.querySelectorAll('[data-skeleton-row]')).map((row) => row.getAttribute('data-row-index'));
    expect(new Set(indexes).size).toBe(3);
    await waitFor(() => expect(cellTexts(container)).toEqual(['alpha', 'beta', 'gamma']), RETRY_WAIT);
  });

  it('onFeatureLoadError: 読めなかった機能と理由を知らせ、retry() で読めたら表を作り直さずに戻る', async () => {
    let broken = true;
    vi.doMock('./features/rowEdit', async (importOriginal) => {
      if (broken) {
        throw new Error('network');
      }
      return importOriginal();
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { SpreadsheetGrid } = await loadLazy();
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const onFeatureLoadError = vi.fn<(event: GridFeatureLoadError) => void>();
    const { container } = render(
      <SpreadsheetGrid<Row>
        ref={ref}
        rows={rows}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        validateRow={() => null}
        onRowsChange={vi.fn()}
        onFeatureLoadError={onFeatureLoadError}
        height={300}
      />,
    );
    await waitFor(() => expect(onFeatureLoadError).toHaveBeenCalledTimes(1), RETRY_WAIT);
    const event = onFeatureLoadError.mock.calls[0]![0];
    expect(event.features).toEqual(['rowEdit']);
    expect(event.locked).toBe(true);
    expect(event.error).toBeInstanceOf(Error);
    await waitFor(() => expect(cellTexts(container)).toEqual(['alpha', 'beta', 'gamma']));
    const root = container.querySelector('.ssg-root');
    act(() => {
      ref.current?.startEditing(0, 0);
    });
    expect(container.querySelector('.ssg-cell-editor-input')).toBeNull();
    broken = false;
    act(() => {
      event.retry();
    });
    await waitFor(() => {
      act(() => {
        ref.current?.startEditing(0, 0);
      });
      expect(container.querySelector('.ssg-cell-editor-input')).not.toBeNull();
    }, RETRY_WAIT);
    expect(container.querySelector('.ssg-root')).toBe(root);
    expect(onFeatureLoadError).toHaveBeenCalledTimes(1);
  });

  it('V1-01: 失敗の知らせの中ですぐ retry() を呼んでも読み直す', async () => {
    let broken = true;
    vi.doMock('./features/rowEdit', async (importOriginal) => {
      if (broken) {
        throw new Error('network');
      }
      return importOriginal();
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { SpreadsheetGrid } = await loadLazy();
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const onFeatureLoadError = vi.fn((event: GridFeatureLoadError) => {
      broken = false;
      event.retry();
    });
    const { container } = render(
      <SpreadsheetGrid<Row>
        ref={ref}
        rows={rows}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        validateRow={() => null}
        onRowsChange={vi.fn()}
        onFeatureLoadError={onFeatureLoadError}
        height={300}
      />,
    );
    await waitFor(() => expect(cellTexts(container)).toEqual(['alpha', 'beta', 'gamma']), RETRY_WAIT);
    act(() => {
      ref.current?.startEditing(0, 0);
    });
    expect(container.querySelector('.ssg-cell-editor-input')).not.toBeNull();
    expect(onFeatureLoadError).toHaveBeenCalledTimes(1);
  });

  it('V1-02: 読めなかった機能の prop を外すと、読み取り専用も戻る(足し直すとまた読み取り専用)', async () => {
    vi.doMock('./features/rowEdit', () => {
      throw new Error('network');
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { SpreadsheetGrid } = await loadLazy();
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const onRowsChange = vi.fn();
    const view = (validateRow: (() => null) | undefined) => (
      <SpreadsheetGrid<Row>
        ref={ref}
        rows={rows}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        validateRow={validateRow}
        onRowsChange={onRowsChange}
        height={300}
      />
    );
    const write = () => {
      act(() => {
        ref.current?.setCellValues([{ rowKey: 1, columnKey: 'name', value: '書けた' }]);
      });
      return onRowsChange.mock.calls.length;
    };
    const { container, rerender } = render(view(() => null));
    await waitFor(() => expect(cellTexts(container)).toEqual(['alpha', 'beta', 'gamma']), RETRY_WAIT);
    expect(write()).toBe(0);
    rerender(view(undefined));
    expect(write()).toBe(1);
    rerender(view(() => null));
    expect(write()).toBe(1);
  });

  it('L1-01: 行の検査や未保存の追跡を読めなかった表は、読み取り専用にする(値を書かない)', async () => {
    vi.doMock('./features/rowEdit', () => {
      throw new Error('network');
    });
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { SpreadsheetGrid } = await loadLazy();
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const onRowsChange = vi.fn();
    const { container } = render(
      <SpreadsheetGrid<Row>
        ref={ref}
        rows={rows}
        columns={columns}
        rowKeyGetter={rowKeyGetter}
        validateRow={() => 'だめ'}
        onRowsChange={onRowsChange}
        height={300}
      />,
    );
    await waitFor(() => expect(cellTexts(container)).toEqual(['alpha', 'beta', 'gamma']), RETRY_WAIT);
    act(() => {
      ref.current?.setCellValues([{ rowKey: 1, columnKey: 'name', value: '書けた' }]);
      ref.current?.startEditing(0, 0);
    });
    expect(container.querySelector('.ssg-cell-editor-input')).toBeNull();
    expect(onRowsChange).not.toHaveBeenCalled();
    expect(error.mock.calls.map((call) => String(call[0])).filter((message) => message.includes('読み取り専用'))).toHaveLength(1);
  });

  it('L2-01: サーバーの行の機能を読めなかった表は、「行がありません」と出さず読み込み中のままにする', async () => {
    vi.doMock('./features/serverSide', () => {
      throw new Error('network');
    });
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { SpreadsheetGrid } = await loadLazy();
    const dataSource: ServerSideDataSource<Row> = { getRows: async () => ({ rows, totalRowCount: 3 }) };
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const { container } = render(
      <SpreadsheetGrid<Row> ref={ref} dataSource={dataSource} rows={[]} columns={columns} rowKeyGetter={rowKeyGetter} height={300} />,
    );
    await waitFor(() => expect(error).toHaveBeenCalled(), RETRY_WAIT);
    await waitFor(() => expect(ref.current).not.toBeNull());
    expect(container.querySelector('.ssg-root--loading')).not.toBeNull();
    expect(container.textContent).not.toContain('表示する行がありません');
  });

  it('サーバーでは骨組みを描き、ハイドレーションは食い違わずに本物の表へ移る', async () => {
    const { SpreadsheetGrid, preloadGridFeatures } = await loadLazy();
    const element = (
      <SpreadsheetGrid<Row> rows={rows} columns={columns} rowKeyGetter={rowKeyGetter} treeData={treeData} height={300} />
    );
    const html = renderToString(element);
    expect(html).toContain('ssg-root--loading');
    // クライアントでは読み込み済みでも、ハイドレーションの最初の描画はサーバーと同じ骨組み。
    await preloadGridFeatures(['treeData']);
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const recoverable = vi.fn();
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      root = hydrateRoot(host, element, { onRecoverableError: recoverable });
    });
    await waitFor(() => expect(host.querySelector('.ssg-tree-toggle')).not.toBeNull());
    expect(recoverable).not.toHaveBeenCalled();
    expect(error.mock.calls.filter((call) => /hydrat/i.test(String(call[0])))).toEqual([]);
    act(() => {
      root?.unmount();
    });
    host.remove();
  });

  it('待たない機能だけの表は、サーバーでも行を描き、ハイドレーションが食い違わない(2.8.0)', async () => {
    const { SpreadsheetGrid, preloadGridFeatures } = await loadLazy();
    const element = (
      <SpreadsheetGrid<Row> rows={rows} columns={columns} rowKeyGetter={rowKeyGetter} find fillHandle enableContextMenu="standard" height={300} />
    );
    const html = renderToString(element);
    expect(html).toContain('data-row-key="3"');
    expect(html).not.toContain('ssg-root--loading');
    await preloadGridFeatures(['find', 'fillHandle']);
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const recoverable = vi.fn();
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      root = hydrateRoot(host, element, { onRecoverableError: recoverable });
    });
    expect(cellTexts(host)).toEqual(['alpha', 'beta', 'gamma']);
    expect(recoverable).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    act(() => {
      root?.unmount();
    });
    host.remove();
  });
});