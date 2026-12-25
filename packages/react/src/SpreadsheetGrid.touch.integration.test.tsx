// 追加(2.10.0 / タッチ操作 touch): 指の操作(範囲のつまみ・長押しのメニュー)の結合テストです。jsdom には配置が無いので、
//   位置・スクロール・実際の指の動きは audit/harness/t-touch.mjs(実ブラウザ)が確かめます。ここで見るのは、
//   出る / 出ないの条件・項目と書き込みのつながり・表を外したときの片付けと、/lite の組み合わせです。
// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createRef, StrictMode, useEffect, useState, type Ref } from 'react';

import { resetUnregisteredFeatureWarnings } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/featureWarnings';
import { createSpreadsheetGrid } from './createSpreadsheetGrid';
import { contextMenuFeature } from './features/contextMenu';
import { standardContextMenuFeature } from './features/standardContextMenu';
import { touchFeature } from './features/touch';
import { SpreadsheetGrid } from './SpreadsheetGrid';
import { installJsdomLayoutStubs } from './testing';
import type { GridColumn, SpreadsheetGridHandle, SpreadsheetGridProps } from './model/gridTypes';

type Row = { id: number; name: string; qty: number; memo: string };

const columns: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 160 },
  { key: 'qty', title: '数量', width: 100, editor: { type: 'number' } },
  { key: 'memo', title: 'メモ', width: 160, editable: false },
];
const INITIAL: Row[] = [
  { id: 1, name: 'alpha', qty: 10, memo: 'm1' },
  { id: 2, name: 'beta', qty: 20, memo: 'm2' },
  { id: 3, name: 'gamma', qty: 30, memo: 'm3' },
];

let restore: () => void;
let clipboardText = '';
const writeText = vi.fn((text: string) => {
  clipboardText = text;
  return Promise.resolve();
});
const readText = vi.fn(() => Promise.resolve(clipboardText));
let coarse = true;

beforeAll(() => {
  restore = installJsdomLayoutStubs();
  Object.defineProperty(navigator, 'clipboard', { value: { writeText, readText }, configurable: true });
});
afterAll(() => {
  restore();
});
beforeEach(() => {
  coarse = true;
  clipboardText = '';
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), { matches: coarse && query.includes('coarse'), media: query }),
  );
});
afterEach(() => {
  cleanup();
  resetUnregisteredFeatureWarnings();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  readText.mockImplementation(() => Promise.resolve(clipboardText));
});

let currentRows: Row[] = [];

const makeHarness = (Grid: typeof SpreadsheetGrid) =>
  function Harness({ gridRef, extra }: { gridRef: Ref<SpreadsheetGridHandle<Row>>; extra?: Partial<SpreadsheetGridProps<Row>> }) {
    const [rows, setRows] = useState<Row[]>(INITIAL);
    useEffect(() => {
      currentRows = rows;
    }, [rows]);
    return (
      <Grid<Row>
        ref={gridRef}
        rows={rows}
        columns={columns}
        rowKeyGetter={(row) => row.id}
        onRowsChange={setRows}
        enableContextMenu="standard"
        touch
        {...extra}
      />
    );
  };
const Harness = makeHarness(SpreadsheetGrid);

const settle = async (frames = 3) => {
  await act(async () => {
    for (let i = 0; i < frames; i += 1) {
      await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  });
};

const setup = async (extra?: Partial<SpreadsheetGridProps<Row>>, Component = Harness, strict = false) => {
  const ref = createRef<SpreadsheetGridHandle<Row>>();
  const view = render(<Component gridRef={ref} extra={extra} />, strict ? { wrapper: StrictMode } : undefined);
  await settle();
  return { ...view, ref };
};

const cellOf = (container: HTMLElement, row: number, key: string) =>
  container.querySelector<HTMLElement>(`[data-row-index="${row}"] [data-ssg-col-key="${key}"]`) as HTMLElement;
const touchInit = { pointerType: 'touch', pointerId: 7, isPrimary: true, button: 0, clientX: 20, clientY: 40 };
const tap = async (element: HTMLElement) => {
  fireEvent.pointerDown(element, touchInit);
  fireEvent.pointerUp(element, touchInit);
  await settle();
};
// 長押し(約 450ms)。本物の時計で待つ。
const longPress = async (element: HTMLElement) => {
  fireEvent.pointerDown(element, touchInit);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 520));
  });
  fireEvent.pointerUp(element, touchInit);
  await settle();
};
// 見えているつまみの名前(要素は 3 つとも置いたままで、使わないものは隠す)。
const handles = () =>
  Array.from(document.querySelectorAll<HTMLElement>('[data-ssg-touch-handle]'))
    .filter((el) => el.closest<HTMLElement>('.ssg-touch-handle-row')?.style.visibility !== 'hidden')
    .map((el) => el.getAttribute('data-ssg-touch-handle'));
const bar = () => document.querySelector<HTMLElement>('.ssg-touch-bar');
const sheet = () => document.querySelector<HTMLElement>('.ssg-touch-sheet');
const labelsIn = (panel: HTMLElement | null) =>
  Array.from(panel?.querySelectorAll('[role="menuitem"]') ?? []).map((el) => el.getAttribute('aria-label') ?? el.textContent);
const pressItem = async (panel: HTMLElement | null, label: string) => {
  const item = Array.from(panel?.querySelectorAll<HTMLButtonElement>('button') ?? []).find(
    (el) => (el.getAttribute('aria-label') ?? el.textContent) === label,
  );
  if (!item) {
    throw new Error(`${label} がありません: ${labelsIn(panel).join('/')}`);
  }
  act(() => {
    item.click();
  });
  await settle();
};

describe('touch: 出る条件', () => {
  it('touch を書かない表には印も層も無く、長押しでも何も出ない', async () => {
    const { container } = await setup({ touch: false });
    await tap(cellOf(container, 0, 'name'));
    await longPress(cellOf(container, 1, 'name'));
    expect(container.querySelector('.ssg-root--touch')).toBeNull();
    expect(container.querySelector('.ssg-touch-layer')).toBeNull();
    expect(bar()).toBeNull();
  });

  it('マウスだけの端末では部品を描かず、右クリックは今までのメニューが開く', async () => {
    coarse = false;
    const { container, ref } = await setup();
    act(() => ref.current?.selectCell(0, 0));
    await settle();
    expect(container.querySelector('.ssg-touch-layer')).toBeNull();
    fireEvent.contextMenu(cellOf(container, 0, 'name'), { clientX: 10, clientY: 10 });
    await settle();
    expect(document.querySelector('.ssg-touch-panel')).toBeNull();
    expect(document.querySelector('[role="menu"]')?.textContent).toContain('コピー');
  });

  it('指で選ぶと範囲のつまみが 2 つ、fillHandle のある表ではもう 1 つ出る。マウスで押すと消える', async () => {
    const { container } = await setup({ fillHandle: true });
    expect(handles()).toEqual([]);
    await tap(cellOf(container, 0, 'name'));
    expect(handles().sort()).toEqual(['end', 'fill', 'start']);
    fireEvent.pointerDown(cellOf(container, 1, 'name'), { ...touchInit, pointerType: 'mouse' });
    fireEvent.pointerUp(cellOf(container, 1, 'name'), { ...touchInit, pointerType: 'mouse' });
    await settle();
    expect(document.querySelector('[data-ssg-touch]')).toBeNull();
  });
});

describe('touch: 長押しのメニュー', () => {
  it('選択の近くの小さなバーに切り取り・コピー・貼り付け・消すと「ほかの操作」が出る', async () => {
    const { container, ref } = await setup();
    await longPress(cellOf(container, 1, 'name'));
    expect(ref.current?.getActiveCell()).toMatchObject({ row: 1, col: 0 });
    expect(labelsIn(bar())).toEqual(['切り取り', 'コピー', '貼り付け', '消す', 'ほかの操作']);
    expect(document.querySelector('.ssg-context-menu')).toBeNull();
  });

  it('コピー → 別のセルを長押しして貼り付け → シートの「元に戻す」「やり直す」', async () => {
    const { container } = await setup();
    await longPress(cellOf(container, 0, 'name'));
    await pressItem(bar(), 'コピー');
    expect(clipboardText).toBe('alpha');
    expect(bar()).toBeNull();

    await longPress(cellOf(container, 2, 'name'));
    await pressItem(bar(), '貼り付け');
    expect(currentRows[2]?.name).toBe('alpha');

    await longPress(cellOf(container, 2, 'name'));
    await pressItem(bar(), 'ほかの操作');
    expect(bar()).toBeNull();
    expect(sheet()?.textContent).toContain('alpha');
    expect(sheet()?.textContent).toContain('3 行目');
    await pressItem(sheet(), '元に戻す');
    expect(currentRows[2]?.name).toBe('gamma');
  });

  it('編集できないセルのバーには切り取りと消すを出さない(貼り付けは右クリックと同じく右の列へ届くので出す)', async () => {
    const { container } = await setup();
    await longPress(cellOf(container, 1, 'memo'));
    expect(labelsIn(bar())).toEqual(['コピー', '貼り付け', 'ほかの操作']);
  });

  it('readOnly の表ではコピーだけ(貼り付けも元に戻すも出さない)', async () => {
    const { container } = await setup({ readOnly: true, enableContextMenu: false });
    await longPress(cellOf(container, 1, 'name'));
    expect(labelsIn(bar())).toEqual(['コピー']);
  });

  it('クリップボードを読めないときは表を変えず、許可の案内を出す', async () => {
    readText.mockImplementation(() => Promise.reject(new DOMException('denied', 'NotAllowedError')));
    const { container } = await setup();
    await longPress(cellOf(container, 1, 'name'));
    await pressItem(bar(), '貼り付け');
    expect(currentRows).toBe(INITIAL);
    expect(document.body.textContent).toContain('クリップボードを読めませんでした');
  });

  it('getContextMenuItems の自分の項目はシートに出る', async () => {
    const onSelect = vi.fn();
    const { container } = await setup({
      getContextMenuItems: (params) => [...params.defaultItems, { kind: 'action', id: 'mine', label: '自分の操作', onSelect }],
    });
    await longPress(cellOf(container, 1, 'name'));
    await pressItem(bar(), 'ほかの操作');
    await pressItem(sheet(), '自分の操作');
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(sheet()).toBeNull();
  });

  it('Escape で閉じ、開いたまま表を外しても残らない', async () => {
    const { container, unmount } = await setup();
    await longPress(cellOf(container, 1, 'name'));
    expect(bar()).not.toBeNull();
    fireEvent.keyDown(bar() as HTMLElement, { key: 'Escape' });
    await settle();
    expect(bar()).toBeNull();
    await longPress(cellOf(container, 1, 'name'));
    await pressItem(bar(), 'ほかの操作');
    expect(sheet()).not.toBeNull();
    unmount();
    expect(document.querySelector('.ssg-touch-panel')).toBeNull();
  });

  // 上に 1 行足した行(開いたセル beta が 2 行目から 3 行目へ動く)。
  const added = [{ id: 9, name: 'new', qty: 0, memo: '' }, ...INITIAL];

  it('開いている間に行が動き、選択が元の番号に残る表では閉じる(別の行のセルへ効くのを防ぐ)', async () => {
    const { container, rerender, ref } = await setup();
    await longPress(cellOf(container, 1, 'name'));
    expect(bar()).not.toBeNull();
    rerender(<Harness gridRef={ref} extra={{ rows: added }} />);
    await settle();
    expect(document.querySelector('.ssg-touch-panel')).toBeNull();
  });

  it("選択が行に付いていく表(activeCellFollows='row')では開いたままで、見出しの行の番号も今のものになる", async () => {
    const { container, rerender, ref } = await setup({ activeCellFollows: 'row' });
    await longPress(cellOf(container, 1, 'name'));
    await pressItem(bar(), 'ほかの操作');
    const heading = () => Array.from(sheet()?.querySelector('.ssg-touch-sheet-title')?.children ?? []).map((el) => el.textContent);
    expect(heading()).toEqual(['beta', '名前 ・ 2 行目']);
    rerender(<Harness gridRef={ref} extra={{ activeCellFollows: 'row', rows: added }} />);
    await settle();
    expect(heading()).toEqual(['beta', '名前 ・ 3 行目']);
    rerender(<Harness gridRef={ref} extra={{ activeCellFollows: 'row' }} />);
    await settle();
    expect(heading()).toEqual(['beta', '名前 ・ 2 行目']);
  });

  it('シートの外側へ触ると閉じるだけ(下のセルもアプリのボタンも動かない)。次のタップは効く', async () => {
    const { container } = await setup();
    const clicked = vi.fn();
    const button = document.createElement('button');
    button.addEventListener('click', clicked);
    document.body.append(button);
    const touchAndClick = async (element: HTMLElement) => {
      fireEvent.pointerDown(element, touchInit);
      fireEvent.pointerUp(element, touchInit);
      act(() => {
        element.click();
      });
      await settle();
    };
    await longPress(cellOf(container, 1, 'name'));
    await pressItem(bar(), 'ほかの操作');
    await touchAndClick(button);
    expect(sheet()).toBeNull();
    expect(clicked).not.toHaveBeenCalled();
    await touchAndClick(button);
    expect(clicked).toHaveBeenCalledTimes(1);
    button.remove();
  });
});

describe('touch: 付け外し', () => {
  it('途中で touch を外すとつまみも長押しも無くなり、付け直すと戻る', async () => {
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const view = render(<Harness gridRef={ref} />);
    await settle();
    await tap(cellOf(view.container, 0, 'name'));
    expect(handles()).toHaveLength(2);
    view.rerender(<Harness gridRef={ref} extra={{ touch: false }} />);
    await settle();
    expect(view.container.querySelector('.ssg-touch-layer')).toBeNull();
    expect(view.container.querySelector('[data-ssg-touch]')).toBeNull();
    await longPress(cellOf(view.container, 1, 'name'));
    expect(bar()).toBeNull();
    view.rerender(<Harness gridRef={ref} />);
    await settle();
    await longPress(cellOf(view.container, 1, 'name'));
    expect(bar()).not.toBeNull();
  });

  it('StrictMode(作って捨てて作り直す)でも 1 回だけ動く', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onActiveCellChange = vi.fn();
    const { container } = await setup({ onActiveCellChange }, Harness, true);
    await tap(cellOf(container, 0, 'name'));
    expect(container.querySelectorAll('.ssg-touch-layer')).toHaveLength(1);
    expect(handles()).toHaveLength(2);
    onActiveCellChange.mockClear();
    await longPress(cellOf(container, 1, 'name'));
    expect(onActiveCellChange).toHaveBeenCalledTimes(1);
    expect(document.querySelectorAll('.ssg-touch-panel')).toHaveLength(1);
    await pressItem(bar(), '消す');
    expect(currentRows[1]?.name).toBe('');
    expect(error).not.toHaveBeenCalled();
  });
});

describe('touch: /lite の組み合わせ', () => {
  const Bare = makeHarness(createSpreadsheetGrid({ features: {} }) as typeof SpreadsheetGrid);
  const TouchOnly = makeHarness(createSpreadsheetGrid({ features: { touch: touchFeature } }) as typeof SpreadsheetGrid);
  const TouchMenu = makeHarness(
    createSpreadsheetGrid({
      features: { touch: touchFeature, contextMenu: contextMenuFeature, standardContextMenu: standardContextMenuFeature },
    }) as typeof SpreadsheetGrid,
  );
  const touchWarnings = (warn: { mock: { calls: unknown[][] } }) =>
    warn.mock.calls.map(([message]) => String(message)).filter((message) => message.includes('touch'));

  it('touch の機能が無ければ何も出ず、開発時に足りない機能を 1 回ずつ名指しする', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { container } = await setup({ enableContextMenu: false }, Bare);
    await tap(cellOf(container, 0, 'name'));
    await longPress(cellOf(container, 1, 'name'));
    expect(container.querySelector('.ssg-root--touch')).toBeNull();
    expect(container.querySelector('.ssg-touch-layer')).toBeNull();
    expect(bar()).toBeNull();
    const messages = touchWarnings(warn);
    expect(messages.filter((message) => message.includes('touch: touchFeature'))).toHaveLength(1);
  });

  it('touch だけならつまみが出て、メニューの機能が要ることを知らせる(長押しでは何も出ない)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { container } = await setup({ enableContextMenu: false }, TouchOnly);
    await tap(cellOf(container, 0, 'name'));
    expect(handles()).toHaveLength(2);
    await longPress(cellOf(container, 1, 'name'));
    expect(document.querySelector('.ssg-touch-panel')).toBeNull();
    const messages = touchWarnings(warn);
    expect(messages.some((message) => message.includes('contextMenu: contextMenuFeature'))).toBe(true);
    expect(messages.some((message) => message.includes('standardContextMenu: standardContextMenuFeature'))).toBe(true);
    expect(messages.some((message) => message.includes('touch: touchFeature'))).toBe(false);
  });

  it('メニューの 2 つの機能も入れると長押しのバーが出る(enableContextMenu は書かなくてよい)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { container } = await setup({ enableContextMenu: undefined }, TouchMenu);
    await longPress(cellOf(container, 1, 'name'));
    expect(labelsIn(bar())).toEqual(['切り取り', 'コピー', '貼り付け', '消す']);
    // 1 度書き換えると「元に戻す」がシートにあるので「ほかの操作」が付く。
    await pressItem(bar(), '消す');
    expect(currentRows[1]?.name).toBe('');
    await longPress(cellOf(container, 1, 'name'));
    expect(labelsIn(bar())).toEqual(['切り取り', 'コピー', '貼り付け', '消す', 'ほかの操作']);
    expect(touchWarnings(warn)).toEqual([]);
  });
});