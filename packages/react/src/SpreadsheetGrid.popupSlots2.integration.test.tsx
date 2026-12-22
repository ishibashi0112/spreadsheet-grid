// 追加(2.4.0 / ポップアップの差し替え口の 2 回目): renderMenu / renderMenuItem(右クリックのメニューと列メニュー)を、グリッドの中で
//   開いて押すまで固定します。枠・開閉・キー・項目の動きはグリッドのまま、中身だけが描いたものになることを見ます。
// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent, screen } from '@testing-library/react';
import { createRef, useEffect, useState, type ReactNode, type Ref } from 'react';
import { SpreadsheetGrid } from './SpreadsheetGrid';
import { installJsdomLayoutStubs } from './testing';
import type {
  GridColumn,
  GridMenuActionItem,
  GridMenuContext,
  GridMenuItem,
  GridMenuItemContext,
  SpreadsheetGridHandle,
  SpreadsheetGridProps,
} from './model/gridTypes';

type Row = { id: number; name: string; qty: number };

const COLUMNS: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 160, filterType: 'text', editor: { type: 'text' } },
  { key: 'qty', title: '数量', width: 100, filterType: 'number', editor: { type: 'number' } },
];
const INITIAL: Row[] = [
  { id: 1, name: 'beta', qty: 20 },
  { id: 2, name: 'alpha', qty: 10 },
  { id: 3, name: 'gamma', qty: 30 },
];

let restore: () => void;
let clipboardText = '';
beforeAll(() => {
  restore = installJsdomLayoutStubs();
  Object.defineProperty(navigator, 'clipboard', {
    value: {
      writeText: (text: string) => {
        clipboardText = text;
        return Promise.resolve();
      },
      readText: () => Promise.resolve(clipboardText),
    },
    configurable: true,
  });
});
afterAll(() => {
  restore();
});
afterEach(() => {
  cleanup();
  clipboardText = '';
});

let currentRows: Row[] = [];
let currentColumns: GridColumn<Row>[] = [];

type Extra = Partial<SpreadsheetGridProps<Row>>;

function Harness({ gridRef, extra }: { gridRef: Ref<SpreadsheetGridHandle<Row>>; extra?: Extra }) {
  const [rows, setRows] = useState<Row[]>(INITIAL);
  const [columns, setColumns] = useState<GridColumn<Row>[]>(COLUMNS);
  useEffect(() => {
    currentRows = rows;
    currentColumns = columns;
  }, [rows, columns]);
  return (
    <SpreadsheetGrid<Row>
      ref={gridRef}
      rows={rows}
      columns={columns}
      onColumnsChange={setColumns}
      rowKeyGetter={(row) => row.id}
      onRowsChange={setRows}
      enableContextMenu="standard"
      enableColumnMenu
      {...extra}
    />
  );
}

const setup = (extra?: Extra) => {
  const ref = createRef<SpreadsheetGridHandle<Row>>();
  const view = render(<Harness gridRef={ref} extra={extra} />);
  const shell = view.container.querySelector<HTMLElement>('.ssg-shell')!;
  return { ...view, ref, shell };
};

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
const flush = async () => {
  await act(async () => {
    for (let i = 0; i < 3; i += 1) {
      await nextFrame();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  });
};
const cellOf = (container: HTMLElement, row: number, key: string) =>
  container.querySelector<HTMLElement>(`[data-row-index="${row}"] [data-ssg-col-key="${key}"]`)!;
const openCellMenu = (container: HTMLElement, row: number, key: string) => {
  const cell = cellOf(container, row, key);
  const rect = cell.getBoundingClientRect();
  fireEvent.contextMenu(cell, { clientX: rect.left + 4, clientY: rect.top + 4, button: 2 });
};
const openColumnMenu = async (ref: { current: SpreadsheetGridHandle<Row> | null }, shell: HTMLElement, col: number) => {
  act(() => {
    ref.current?.setActiveCell({ row: 0, col });
  });
  await act(async () => {
    fireEvent.keyDown(shell, { key: 'ArrowDown', altKey: true });
    await nextFrame();
  });
};
const panel = () => document.querySelector<HTMLElement>('.ssg-menu-panel');

// 描いた中身(押せる項目はボタン + role。押すと item.select())。
function MyMenu({ ctx }: { ctx: GridMenuContext<Row> }) {
  const button = (item: GridMenuActionItem) => (
    <button
      key={item.id}
      type="button"
      role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
      aria-checked={item.checked === undefined ? undefined : item.checked}
      disabled={item.disabled}
      data-name={item.name ?? ''}
      className="my-item"
      onClick={item.select}
    >
      {item.label}
    </button>
  );
  const draw = (item: GridMenuItem) => {
    switch (item.kind) {
      case 'separator':
        return <hr key={item.id} />;
      case 'label':
        return (
          <div key={item.id} className="my-label">
            {item.label}
          </div>
        );
      case 'custom':
        return <div key={item.id}>{item.content}</div>;
      case 'submenu':
        return (
          <div key={item.id} role="group" aria-label={item.label} className="my-submenu">
            {item.items.map((sub) => (sub.kind === 'action' ? button(sub) : null))}
          </div>
        );
      default:
        return button(item);
    }
  };
  return (
    <div className="my-menu" data-menu={ctx.menu} data-column={ctx.columnKey ?? ''}>
      <div className="my-title">{ctx.title}</div>
      {ctx.items.map(draw)}
      <button type="button" role="menuitem" className="my-close" onClick={ctx.close}>
        {ctx.texts.close}
      </button>
    </div>
  );
}
const drawn = (name: string) => document.querySelector<HTMLButtonElement>(`.my-menu [data-name="${name}"]`)!;

describe('renderMenu(右クリックのメニュー)', () => {
  it('ctx に menu・columnKey・items・params を渡し、枠(role・中身の幅)はグリッドのまま中身を描く', async () => {
    const renderMenu = vi.fn((ctx: GridMenuContext<Row>) => <MyMenu ctx={ctx} />);
    const { container } = setup({ renderMenu });
    openCellMenu(container, 1, 'name');
    await flush();
    const ctx = renderMenu.mock.calls.at(-1)![0];
    expect(ctx.menu).toBe('cell');
    expect(ctx.columnKey).toBe('name');
    expect(ctx.params?.target).toMatchObject({ type: 'cell', rowIndex: 1 });
    expect(ctx.items.filter((item) => item.kind === 'action').map((item) => (item as GridMenuActionItem).name)).toEqual(
      expect.arrayContaining(['cut', 'copy', 'paste', 'deleteRows', 'clearContents', 'filterByValue', 'sortAscending']),
    );
    const frame = panel()!;
    expect(frame.getAttribute('role')).toBe('menu');
    expect(frame.classList.contains('ssg-menu-panel--custom')).toBe(true);
    expect(frame.style.width).toBe('');
    expect(frame.querySelector('.my-menu')).toBeTruthy();
    // 内製の項目は描かない。
    expect(frame.querySelector('.ssg-menu-item')).toBeNull();
  });

  it('描いた項目の select() は項目の動きをして閉じる(行を下に挿入)', async () => {
    const { container } = setup({ renderMenu: (ctx) => <MyMenu ctx={ctx} />, createRow: () => ({ id: 9, name: '', qty: 0 }) });
    openCellMenu(container, 0, 'name');
    await flush();
    act(() => {
      fireEvent.click(drawn('insertRowBelow'));
    });
    await flush();
    expect(currentRows.map((row) => row.id)).toEqual([1, 9, 2, 3]);
    expect(panel()).toBeNull();
  });

  it('↓ は描いた role="menuitem" の項目を移り、Escape で閉じる', async () => {
    const { container } = setup({ renderMenu: (ctx) => <MyMenu ctx={ctx} /> });
    openCellMenu(container, 0, 'name');
    await flush();
    const frame = panel()!;
    act(() => {
      frame.focus();
    });
    fireEvent.keyDown(frame, { key: 'ArrowDown' });
    const first = document.activeElement as HTMLElement;
    expect(first.classList.contains('my-item')).toBe(true);
    fireEvent.keyDown(first, { key: 'ArrowDown' });
    expect(document.activeElement).not.toBe(first);
    expect((document.activeElement as HTMLElement).getAttribute('role')).toMatch(/^menuitem/);
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Escape' });
    await flush();
    expect(panel()).toBeNull();
  });

  it('undefined を返すと今の中身(列メニューだけ描くなど)', async () => {
    const { container } = setup({ renderMenu: (ctx) => (ctx.menu === 'column' ? <MyMenu ctx={ctx} /> : undefined) });
    openCellMenu(container, 0, 'name');
    await flush();
    expect(panel()!.classList.contains('ssg-menu-panel--custom')).toBe(false);
    expect(panel()!.querySelectorAll('.ssg-menu-item').length).toBeGreaterThan(3);
  });

  it('getContextMenuItems で足した項目は name が無く、custom の項目は content で渡す', async () => {
    const onSelect = vi.fn();
    const renderMenu = vi.fn((ctx: GridMenuContext<Row>) => <MyMenu ctx={ctx} />);
    const { container } = setup({
      renderMenu,
      getContextMenuItems: (params) => [
        { id: 'mine', label: '自分の項目', onSelect },
        { kind: 'custom', id: 'note', render: () => <span className="my-custom">中身</span> },
        ...params.defaultItems,
      ],
    });
    openCellMenu(container, 0, 'name');
    await flush();
    const ctx = renderMenu.mock.calls.at(-1)![0];
    const mine = ctx.items.find((item) => item.id === 'mine') as GridMenuActionItem;
    expect(mine.name).toBeUndefined();
    expect(document.querySelector('.my-custom')?.textContent).toBe('中身');
    act(() => {
      fireEvent.click(drawn(''));
    });
    expect(onSelect).toHaveBeenCalledTimes(1);
    await flush();
    expect(panel()).toBeNull();
  });
});

describe('renderMenuItem(項目の中身だけ)', () => {
  it('右クリックのメニュー: ボタン・role・押したときの動きはグリッド、中身だけ描く', async () => {
    const renderMenuItem = vi.fn<(item: GridMenuActionItem, ctx: GridMenuItemContext) => ReactNode>((item) => (
      <span className="my-item-content">[{item.name}]</span>
    ));
    const { container } = setup({ renderMenuItem });
    openCellMenu(container, 1, 'name');
    await flush();
    const copy = Array.from(document.querySelectorAll<HTMLButtonElement>('.ssg-menu-item')).find(
      (button) => button.textContent === '[copy]',
    )!;
    expect(copy.getAttribute('role')).toBe('menuitem');
    expect(copy.querySelector('.ssg-menu-label')).toBeNull();
    expect(renderMenuItem.mock.calls.some(([, ctx]) => ctx.menu === 'cell' && ctx.columnKey === 'name')).toBe(true);
    await act(async () => {
      fireEvent.click(copy);
      await Promise.resolve();
    });
    expect(clipboardText).toBe('alpha');
    await flush();
    expect(panel()).toBeNull();
  });

  it('undefined を返した項目は今の中身', async () => {
    const { container } = setup({
      renderMenuItem: (item) => (item.name === 'copy' ? <span className="my-copy">C</span> : undefined),
    });
    openCellMenu(container, 0, 'name');
    await flush();
    expect(document.querySelectorAll('.my-copy')).toHaveLength(1);
    expect(screen.getByRole('menuitem', { name: /切り取り/ }).querySelector('.ssg-menu-label')).toBeTruthy();
  });
});

describe('renderMenu(列メニュー)', () => {
  it('ctx は menu=column・列のキー・項目(並びは内製と同じ)、params は null', async () => {
    const renderMenu = vi.fn((ctx: GridMenuContext<Row>) => <MyMenu ctx={ctx} />);
    const { ref, shell } = setup({ renderMenu });
    await openColumnMenu(ref, shell, 1);
    const ctx = renderMenu.mock.calls.at(-1)![0];
    expect(ctx.menu).toBe('column');
    expect(ctx.columnKey).toBe('qty');
    expect(ctx.title).toBe('数量');
    expect(ctx.params).toBeNull();
    expect(ctx.items.map((item) => item.id)).toEqual(
      expect.arrayContaining(['filter', 'sortAscending', 'sortDescending', 'pin', 'autosize', 'autosizeAll', 'resetColumns']),
    );
    expect(panel()!.classList.contains('ssg-menu-panel--custom')).toBe(true);
    // 内製の見出しと「閉じる」は描かない。
    expect(panel()!.querySelector('.ssg-menu-title')).toBeNull();
    expect(panel()!.querySelector('.ssg-menu-close-btn')).toBeNull();
  });

  it('並べ替えの項目の select() で並べ替えて閉じる。checked は今の向き', async () => {
    const renderMenu = vi.fn((ctx: GridMenuContext<Row>) => <MyMenu ctx={ctx} />);
    const { ref, shell } = setup({ renderMenu });
    await openColumnMenu(ref, shell, 1);
    act(() => {
      fireEvent.click(drawn('sortDescending'));
    });
    await flush();
    expect(panel()).toBeNull();
    expect(ref.current?.getState().sort).toEqual([{ columnKey: 'qty', direction: 'desc' }]);
    await openColumnMenu(ref, shell, 1);
    expect(drawn('sortDescending').getAttribute('aria-checked')).toBe('true');
    expect(drawn('sortAscending').getAttribute('aria-checked')).toBe('false');
  });

  it('列の固定は小メニューのデータ(その場で描く)。左に固定を選ぶと固定して閉じる', async () => {
    const { ref, shell } = setup({ renderMenu: (ctx) => <MyMenu ctx={ctx} /> });
    await openColumnMenu(ref, shell, 1);
    expect(screen.getByRole('group', { name: '列の固定' })).toBeTruthy();
    expect(drawn('pinNone').getAttribute('aria-checked')).toBe('true');
    act(() => {
      fireEvent.click(drawn('pinLeft'));
    });
    await flush();
    expect(panel()).toBeNull();
    expect(currentColumns.find((column) => column.key === 'qty')?.pinned).toBe('left');
  });

  it('列のリセットは onColumnsChange の無い表では押せない形(select しても何もしない)', async () => {
    const renderMenu = vi.fn((ctx: GridMenuContext<Row>) => <MyMenu ctx={ctx} />);
    const { ref, shell } = setup({ renderMenu, onColumnsChange: undefined });
    await openColumnMenu(ref, shell, 0);
    const reset = renderMenu.mock.calls.at(-1)![0].items.find((item) => item.id === 'resetColumns') as GridMenuActionItem;
    expect(reset.disabled).toBe(true);
    expect(reset.hint).toBe('この表では列をリセットできません');
    act(() => {
      reset.select();
    });
    expect(panel()).toBeTruthy();
  });

  it('ほかの項目も select() で閉じる(列の表示はツールパネルを開く)', async () => {
    const { ref, shell } = setup({ renderMenu: (ctx) => <MyMenu ctx={ctx} /> });
    for (const name of ['autosize', 'autosizeAll', 'resetColumns', 'columns']) {
      await openColumnMenu(ref, shell, 1);
      expect([name, Boolean(panel()?.querySelector('.my-menu'))]).toEqual([name, true]);
      act(() => {
        fireEvent.click(drawn(name));
      });
      await flush();
      expect(document.querySelector('.my-menu')).toBeNull();
    }
    expect(screen.getByRole('dialog', { name: /ツールパネル|列/ })).toBeTruthy();
  });

  it('フィルター… の select() で閉じてその列のフィルターの画面を開く', async () => {
    const { ref, shell } = setup({ renderMenu: (ctx) => <MyMenu ctx={ctx} /> });
    await openColumnMenu(ref, shell, 1);
    act(() => {
      fireEvent.click(drawn('filter'));
    });
    await flush();
    expect(document.querySelector('.my-menu')).toBeNull();
    expect(screen.getByRole('dialog', { name: /数量/ })).toBeTruthy();
  });

  it('↓ は描いた項目を移る(role で探す)', async () => {
    const { ref, shell } = setup({ renderMenu: (ctx) => <MyMenu ctx={ctx} /> });
    await openColumnMenu(ref, shell, 1);
    const first = document.activeElement as HTMLElement;
    expect(first.closest('.my-menu')).toBeTruthy();
    fireEvent.keyDown(first, { key: 'ArrowDown' });
    expect(document.activeElement).not.toBe(first);
    expect((document.activeElement as HTMLElement).closest('.my-menu')).toBeTruthy();
  });

  it('renderMenuItem: 並べ替えの項目は menuitemradio と aria-checked のまま中身だけ、列の固定の小メニューの項目も', async () => {
    const renderMenuItem = vi.fn<(item: GridMenuActionItem, ctx: GridMenuItemContext) => ReactNode>((item) => (
      <span className="my-item-content">{`<${item.id}>`}</span>
    ));
    const { ref, shell } = setup({ renderMenuItem });
    await openColumnMenu(ref, shell, 1);
    const sort = screen.getByRole('menuitemradio', { name: '<sortAscending>' });
    expect(sort.getAttribute('aria-checked')).toBe('false');
    expect(sort.classList.contains('ssg-menu-item')).toBe(true);
    act(() => {
      fireEvent.click(screen.getByRole('menuitem', { name: /列の固定/ }));
    });
    expect(screen.getByRole('menuitemradio', { name: '<pinRight>' })).toBeTruthy();
    expect(renderMenuItem.mock.calls.every(([, ctx]) => ctx.menu === 'column' && ctx.columnKey === 'qty')).toBe(true);
    act(() => {
      fireEvent.click(screen.getByRole('menuitemradio', { name: '<pinRight>' }));
    });
    await flush();
    expect(currentColumns.find((column) => column.key === 'qty')?.pinned).toBe('right');
  });

  it('口を書かない表は今のまま(--custom なし・内製の項目と見出し)', async () => {
    const { ref, shell, container } = setup();
    await openColumnMenu(ref, shell, 1);
    expect(panel()!.classList.contains('ssg-menu-panel--custom')).toBe(false);
    expect(panel()!.querySelector('.ssg-menu-title')?.textContent).toBe('数量');
    act(() => {
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Escape' });
    });
    await flush();
    openCellMenu(container, 0, 'name');
    await flush();
    expect(panel()!.classList.contains('ssg-menu-panel--custom')).toBe(false);
  });
});