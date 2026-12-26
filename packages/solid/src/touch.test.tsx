// 追加(2.10.0 / タッチ操作 touch): Solid 版だけで確かめる所(後から付ける props・端末の判定・外したときの片付け・開発時の
//   Solid の知らせが出ないこと)。React 版と同じ DOM・通知かは parity/touch.parity.test.tsx、位置と実際の指の動きは
//   audit/harness/t-touch.mjs(実ブラウザ)で確かめます。
import { fireEvent, render } from '@solidjs/testing-library';
import { createSignal, flush } from 'solid-js';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import { SpreadsheetGrid, preloadGridPopups } from './index';
import type { GridColumn, SpreadsheetGridHandle } from './index';

type Row = { id: number; name: string; qty: number };
const INITIAL: Row[] = [
  { id: 1, name: 'alpha', qty: 10 },
  { id: 2, name: 'beta', qty: 20 },
  { id: 3, name: 'gamma', qty: 30 },
];
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 140, editor: { type: 'text' } },
  { key: 'qty', title: '数量', width: 100, editor: { type: 'number' } },
];

let restore: () => void;
let coarse = true;
const solidNotices: string[] = [];
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const settle = async () => {
  flush();
  await wait(40);
  flush();
};

beforeAll(async () => {
  restore = installJsdomLayoutStubs({ width: 800, height: 400 });
  await preloadGridPopups();
});
afterAll(() => restore());
beforeEach(() => {
  coarse = true;
  solidNotices.length = 0;
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), { matches: query.includes('coarse') && coarse, media: query }),
  );
  for (const level of ['warn', 'error'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      solidNotices.push(args.map(String).join(' '));
    });
  }
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const finger = { pointerType: 'touch', pointerId: 7, isPrimary: true, button: 0, clientX: 20, clientY: 40 };
const cellOf = (container: HTMLElement, row: number, key: string) =>
  container.querySelector<HTMLElement>(`[data-row-index="${row}"] [data-ssg-col-key="${key}"]`) as HTMLElement;
const tap = async (element: HTMLElement) => {
  fireEvent.pointerDown(element, finger);
  fireEvent.pointerUp(element, finger);
  fireEvent.click(element);
  await settle();
};
const longPress = async (element: HTMLElement) => {
  fireEvent.pointerDown(element, finger);
  await wait(520);
  fireEvent.pointerUp(element, finger);
  await settle();
};
const handles = () =>
  Array.from(document.querySelectorAll<HTMLElement>('[data-ssg-touch-handle]'))
    .filter((el) => el.closest<HTMLElement>('.ssg-touch-handle-row')?.style.visibility !== 'hidden')
    .map((el) => el.getAttribute('data-ssg-touch-handle'));
const panels = () => document.querySelectorAll('.ssg-touch-panel').length;
const pressItem = async (label: string) => {
  const item = Array.from(document.querySelectorAll<HTMLButtonElement>('.ssg-touch-panel button')).find(
    (el) => (el.getAttribute('aria-label') ?? el.textContent) === label,
  );
  if (!item) {
    throw new Error(`${label} がありません`);
  }
  item.click();
  await settle();
};

const setup = async (initialTouch: boolean | undefined) => {
  const [rows, setRows] = createSignal<readonly Row[]>(INITIAL);
  const [touch, setTouch] = createSignal<boolean | undefined>(initialTouch);
  let handle: SpreadsheetGridHandle<Row> | undefined;
  const view = render(() => (
    <SpreadsheetGrid<Row>
      ref={(value: SpreadsheetGridHandle<Row>) => {
        handle = value;
      }}
      rows={rows() as Row[]}
      onRowsChange={(next) => setRows(next)}
      columns={columns}
      rowKeyGetter={(row) => row.id}
      rowHeight={30}
      height={320}
      enableContextMenu="standard"
      touch={touch()}
    />
  ));
  await settle();
  return { ...view, rows, setTouch, handle: () => handle as SpreadsheetGridHandle<Row> };
};

describe('touch(Solid 版)', () => {
  it('はじめは書かず、後から付けても、つまみと長押しのバーが出る(外すと無くなり、付け直すと戻る)', async () => {
    const { container, setTouch } = await setup(undefined);
    await tap(cellOf(container, 0, 'name'));
    await longPress(cellOf(container, 0, 'name'));
    expect(container.querySelector('.ssg-root--touch')).toBeNull();
    expect(container.querySelector('.ssg-touch-layer')).toBeNull();
    expect(panels()).toBe(0);
    for (const round of [1, 2]) {
      setTouch(true);
      await settle();
      expect(container.querySelector('.ssg-root--touch'), `${round} 回目`).not.toBeNull();
      // 続けて同じセルに触るとダブルタップ(編集)になるので、別のセルに触る。
      await tap(cellOf(container, 2, 'name'));
      expect(container.querySelector('.ssg-editor-input')).toBeNull();
      expect(handles(), `${round} 回目`).toHaveLength(2);
      await longPress(cellOf(container, 1, 'name'));
      expect(panels(), `${round} 回目`).toBe(1);
      // 開いたまま外しても、バーは残らない。
      setTouch(false);
      await settle();
      expect(container.querySelector('.ssg-touch-layer')).toBeNull();
      expect(container.querySelector('[data-ssg-touch]')).toBeNull();
      expect(panels()).toBe(0);
    }
  });

  it('マウスだけの端末では部品を描かず、はじめて指で触ったときに描く', async () => {
    coarse = false;
    const mouse = { ...finger, pointerType: 'mouse' };
    const { container } = await setup(true);
    fireEvent.pointerDown(cellOf(container, 0, 'name'), mouse);
    fireEvent.pointerUp(cellOf(container, 0, 'name'), mouse);
    await settle();
    expect(container.querySelector('.ssg-touch-layer')).toBeNull();
    fireEvent.contextMenu(cellOf(container, 0, 'name'), { clientX: 10, clientY: 10 });
    await settle();
    expect(panels()).toBe(0);
    expect(document.querySelector('[role="menu"]')?.textContent).toContain('コピー');
    fireEvent.keyDown(document.querySelector('[role="menu"]') as HTMLElement, { key: 'Escape' });
    await settle();

    // 端末の判定では分からなくても、はじめて指で触ったセルで、そのままつまみが出る(画面をつないだときの知らせは core の
    //   utils/touchDevice.test.ts)。
    await tap(cellOf(container, 1, 'name'));
    expect(handles()).toHaveLength(2);
  });

  it('開いたまま表を外すと、バーもシートも残らない(長押しの途中で外しても、後から開かない)', async () => {
    const first = await setup(true);
    await longPress(cellOf(first.container, 1, 'name'));
    await pressItem('ほかの操作');
    expect(document.querySelector('.ssg-touch-sheet')).not.toBeNull();
    first.unmount();
    await settle();
    expect(panels()).toBe(0);

    const second = await setup(true);
    fireEvent.pointerDown(cellOf(second.container, 1, 'name'), finger);
    await wait(200);
    second.unmount();
    await wait(400);
    expect(panels()).toBe(0);
  });

  it('消す → 元に戻す → やり直すが行に届き、開発時の Solid の知らせは 1 つも出ない', async () => {
    const { container, rows, handle } = await setup(true);
    handle().selectRange({ start: { row: 0, col: 0 }, end: { row: 1, col: 1 } });
    await settle();
    await longPress(cellOf(container, 1, 'qty'));
    await pressItem('消す');
    expect(rows().map((row) => `${row.name}/${row.qty}`)).toEqual(['/null', '/null', 'gamma/30']);
    await longPress(cellOf(container, 1, 'qty'));
    await pressItem('ほかの操作');
    await pressItem('元に戻す');
    expect(rows()).toEqual(INITIAL);
    await longPress(cellOf(container, 1, 'qty'));
    await pressItem('ほかの操作');
    await pressItem('やり直す');
    expect(rows().map((row) => row.name)).toEqual(['', '', 'gamma']);
    expect(solidNotices).toEqual([]);
  });
});