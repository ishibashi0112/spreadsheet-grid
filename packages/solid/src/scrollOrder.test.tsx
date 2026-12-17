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