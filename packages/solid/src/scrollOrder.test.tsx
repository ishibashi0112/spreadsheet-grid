// 追加(大量行と Solid のスクロール 2026-12-17): スクロールの間は本体の行の要素を DOM の中で動かさず、止まったら行の順へ戻す
//   (primitives/rowSlots の keepOrder)。これまでは少しずつスクロールするたびに、上から出た行の要素(使い回す枠)を下へ
//   動かしていた(動かした行の中のすべての要素のスタイルを計算し直す。docs/audits/2026-12-17-perf-1m/README.md)。
import { beforeAll, describe, expect, it } from 'vitest';
import { flush } from 'solid-js';
import { render } from '@solidjs/testing-library';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import { SCROLLING_IDLE_MS } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/scrollSyncController';
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from './index';

type Row = { id: number; name: string; qty: number };

const columns: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 120 },
  { key: 'qty', title: '数', width: 80 },
];
const rows: Row[] = Array.from({ length: 1000 }, (_, i) => ({ id: i, name: `行 ${i}`, qty: i * 3 }));

beforeAll(() => {
  installJsdomLayoutStubs({ width: 600, height: 400 });
});

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('スクロールの間は行の要素を DOM の中で動かさない', () => {
  it('少しずつスクロールしても同じ要素が同じ並びのまま中身だけ替わり、止まると行の順へ戻る', async () => {
    const { container } = render(() => (
      <SpreadsheetGrid<Row> rows={rows} columns={columns} rowKeyGetter={(row) => row.id} height={400} />
    ));
    flush();
    const scroller = container.querySelector<HTMLElement>('.ssg-scroll-container')!;
    const bodyRows = () => [...container.querySelectorAll<HTMLElement>('.ssg-body-row[data-pane="center"]')];
    const indexes = () => bodyRows().map((row) => Number(row.dataset.rowIndex));
    const before = bodyRows();
    expect(before.length).toBeGreaterThan(5);
    expect(indexes()).toEqual([...indexes()].sort((a, b) => a - b));
    const rowHeight = before[1]!.getBoundingClientRect().top - before[0]!.getBoundingClientRect().top || 32;

    let top = 0;
    let previous = before;
    for (let step = 0; step < 8; step += 1) {
      top += rowHeight * 4;
      scroller.scrollTop = top;
      scroller.dispatchEvent(new Event('scroll'));
      flush();
      // 前からあった要素は前と同じ並び(DOM を動かしていない)。見える行の数が変わって足した要素は後ろ。
      const now = bodyRows();
      const kept = now.filter((row) => previous.includes(row));
      expect(kept).toEqual(previous.filter((row) => now.includes(row)));
      expect(now.slice(0, kept.length)).toEqual(kept);
      expect(kept.length).toBeGreaterThan(previous.length - 2);
      previous = now;
    }
    // 中身は替わっている(先頭の行は見えなくなった)。
    expect(indexes()).not.toContain(0);
    expect(indexes()).not.toEqual([...indexes()].sort((a, b) => a - b));

    // 止まると行の順へ戻す(要素の組は同じ)。
    await wait(SCROLLING_IDLE_MS + 30);
    flush();
    expect(indexes()).toEqual([...indexes()].sort((a, b) => a - b));
    expect(new Set(bodyRows())).toEqual(new Set(previous));
    // 行番号の列(左のペイン)も同じ。
    const leftIndexes = [...container.querySelectorAll<HTMLElement>('.ssg-body-row[data-pane="left"]')].map((row) =>
      Number(row.dataset.rowIndex),
    );
    expect(leftIndexes).toEqual([...leftIndexes].sort((a, b) => a - b));
  });

  it('スクロールの間に並べ替えても(行の並びが変わったとき)行の順に描く', async () => {
    let handle: SpreadsheetGridHandle<Row> | undefined;
    const { container } = render(() => (
      <SpreadsheetGrid<Row>
        rows={rows}
        columns={columns}
        rowKeyGetter={(row) => row.id}
        height={400}
        ref={(h) => {
          handle = h;
        }}
      />
    ));
    flush();
    const scroller = container.querySelector<HTMLElement>('.ssg-scroll-container')!;
    const keys = () =>
      [...container.querySelectorAll<HTMLElement>('.ssg-body-row[data-pane="center"]')].map((row) => Number(row.dataset.rowKey));
    scroller.scrollTop = 256;
    scroller.dispatchEvent(new Event('scroll'));
    flush();
    scroller.scrollTop = 512;
    scroller.dispatchEvent(new Event('scroll'));
    flush();
    // まだスクロールの間(印が付いている)に並べ替える。
    expect(scroller.classList.contains('ssg-scroll-container--scrolling')).toBe(true);
    handle!.applyState({ sort: [{ columnKey: 'qty', direction: 'desc' }] });
    flush();
    const shown = keys();
    expect(shown.length).toBeGreaterThan(5);
    // 行の並び(行モデル)が変わったときは使い回さず、今の並び(降順)の順に描く。
    expect(shown).toEqual([...shown].sort((a, b) => b - a));
    await wait(SCROLLING_IDLE_MS + 30);
  });
});

// 追加(2.12.0 の遅れの直し): 使い回した行のセルの id を、スクロールの間は書き換えない。
describe('スクロールの間のセルの id', () => {
  const setup = () => {
    let handle: SpreadsheetGridHandle<Row> | undefined;
    const { container } = render(() => (
      <SpreadsheetGrid<Row>
        rows={rows}
        columns={[{ ...columns[0]!, pinned: 'left' }, columns[1]!, { key: 'id', title: '番号', width: 80, pinned: 'right' }]}
        rowKeyGetter={(row) => row.id}
        height={400}
        ref={(h) => {
          handle = h;
        }}
      />
    ));
    flush();
    const scroller = container.querySelector<HTMLElement>('.ssg-scroll-container')!;
    const scrollTo = (top: number) => {
      scroller.scrollTop = top;
      scroller.dispatchEvent(new Event('scroll'));
      flush();
    };
    const row = (pane: string, index: number) =>
      container.querySelector<HTMLElement>(`.ssg-body-row[data-pane="${pane}"][data-row-index="${index}"]`)!;
    const centerRows = () => [...container.querySelectorAll<HTMLElement>('.ssg-body-row[data-pane="center"]')];
    // どの行も、中央の行の aria-owns が同じ行の左固定・中央・右固定のセルを指し、同じ id が 2 つ無い。
    const expectStitched = () => {
      const ids = [...container.querySelectorAll('[id]')].map((element) => element.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const center of centerRows()) {
        const owned = center.getAttribute('aria-owns')!.split(' ').map((id) => document.getElementById(id));
        expect(owned).toHaveLength(4);
        for (const cell of owned) {
          expect(cell?.closest<HTMLElement>('.ssg-body-row')?.dataset.rowIndex).toBe(center.dataset.rowIndex);
        }
      }
    };
    const expectRowNumberIds = () => {
      for (const center of centerRows()) {
        expect(center.querySelector('.ssg-body-cell')!.id).toContain(`-r${center.getAttribute('aria-rowindex')}c`);
      }
    };
    return { container, scroller, scrollTo, row, centerRows, expectStitched, expectRowNumberIds, handle: () => handle! };
  };

  it('大きく動かし続けても id と aria-owns を書き換えず、止まると行の番号の id に戻る', async () => {
    const { container, scrollTo, centerRows, expectStitched, expectRowNumberIds } = setup();
    expectStitched();
    expectRowNumberIds();
    // 使い回した要素の id は、最初の使い回しのときに 1 回だけ変わる(ここで足された要素は次の移動で)。
    scrollTo(4000);
    expectStitched();
    scrollTo(7000);
    expectStitched();
    const body = container.querySelector('.ssg-scroll-container')!;
    const observer = new MutationObserver(() => {});
    observer.observe(body, { subtree: true, attributes: true, attributeFilter: ['id', 'aria-owns'] });
    for (const top of [9000, 3000, 15000, 6000]) {
      scrollTo(top);
      expectStitched();
    }
    expect(observer.takeRecords()).toHaveLength(0);
    observer.disconnect();
    expect(centerRows()[0]!.querySelector('.ssg-body-cell')!.id).not.toContain(
      `-r${centerRows()[0]!.getAttribute('aria-rowindex')}c`,
    );
    await wait(SCROLLING_IDLE_MS + 30);
    flush();
    expectStitched();
    expectRowNumberIds();
  });

  it('スクロールの間に移したアクティブセルの id は行の番号で、aria-activedescendant が実在のセルを指す', async () => {
    const { container, scrollTo, expectStitched, expectRowNumberIds, handle } = setup();
    const active = () => container.querySelector('[aria-activedescendant]')?.getAttribute('aria-activedescendant');
    scrollTo(4000);
    scrollTo(9000);
    const first = Number(container.querySelector<HTMLElement>('.ssg-body-row[data-pane="center"]')!.dataset.rowIndex) + 8;
    const seen = new Set<string>();
    for (const index of [first, first + 1]) {
      handle().setActiveCell({ row: index, col: 1 });
      flush();
      const id = active()!;
      seen.add(id);
      expect(document.getElementById(id)?.closest<HTMLElement>('.ssg-body-row')?.dataset.rowIndex).toBe(String(index));
      expectStitched();
    }
    expect(seen.size).toBe(2);
    // アクティブセルの行が見えなくなって、要素がほかの行に使い回されても、古い id を残さない。
    scrollTo(20000);
    expectStitched();
    await wait(SCROLLING_IDLE_MS + 30);
    flush();
    expectStitched();
    expectRowNumberIds();
  });
});