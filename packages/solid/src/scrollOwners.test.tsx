// 追加(2.0.1 / 横スクロールのメモリ): 横にスクロールしても Solid の持ち主(memo・effect など)がたまらないこと。
//   2.0.0 までは、本体の層がセルの形を決めるたび(For のキーを引くたび = 描く範囲が変わるたび)に、シェルの JSX の三項演算の
//   属性(木の列の key・メモの表)の getter を読み、そのたびに Solid の JSX コンパイラが条件を包んだ memo を 1 つずつ作っていた。
//   持ち主の行は横へ動かしても残るので、横にスクロールするたびに見えているセルの数 × 2 の memo がたまった(約 200 列の表で
//   6 往復するとヒープが 17MB → 153MB。docs/audits/2026-11-23-solid-speed/README.md の「2.0.1」)。
//   持ち主の木は Solid の開発時の DEV.getChildren でたどる(本番の版では DEV が無いので飛ばす)。
import { beforeAll, describe, expect, it } from 'vitest';
import { DEV, flush, getOwner, type Owner } from 'solid-js';
import { render } from '@solidjs/testing-library';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridProps } from './index';

type Row = Record<string, number | null>;

const COLUMN_COUNT = 80;
const columns: GridColumn<Row>[] = Array.from({ length: COLUMN_COUNT }, (_, i) => ({ key: `c${i}`, title: `列 ${i}`, width: 100 }));
const rows: Row[] = Array.from({ length: 200 }, (_, r) => ({
  ...Object.fromEntries(columns.map((column, c) => [column.key, r * COLUMN_COUNT + c])),
  id: r,
  parent: r % 10 === 0 ? null : r - (r % 10),
}));

beforeAll(() => {
  installJsdomLayoutStubs({ width: 800, height: 400 });
});

const countOwners = (owner: Owner): number => {
  let count = 1;
  for (const child of DEV!.getChildren(owner)) {
    count += countOwners(child);
  }
  return count;
};

describe.skipIf(DEV === undefined)('横にスクロールしても持ち主がたまらない', () => {
  it.each<[string, Partial<SpreadsheetGridProps<Row>>]>([
    ['既定', {}],
    ['メモの表あり', { cellNotes: [{ rowKey: 3, columnKey: 'c2', text: 'メモ' }] }],
    ['ツリーデータ', { treeData: { getParentKey: (row) => row.parent, column: 'c1' } }],
    [
      'ほかの機能も',
      {
        enableRowSelection: true,
        trackChanges: true,
        onRowsChange: () => {},
        totalRow: true,
        find: true,
        headerFilters: true,
        enableColumnFilter: true,
        fillHandle: true,
        multiRangeSelection: true,
        rangeDecorations: [{ id: 'd', rowKeys: [1, 2], columnKeys: ['c1', 'c2'] }],
        columnGroups: [{ key: 'g', title: 'グループ', children: ['c1', 'c2', 'c3'] }],
        pinnedTopRows: rows.slice(0, 1),
      },
    ],
  ])('%s: 左右に 20 回動かしても、持ち主の数は最初の往復の後とほぼ同じ', (_label, extra) => {
    let root: Owner | null = null;
    const { container } = render(() => {
      root = getOwner();
      return (
        <SpreadsheetGrid<Row>
          rows={rows}
          columns={columns}
          rowKeyGetter={(row) => row.id ?? -1}
          height={400}
          {...extra}
        />
      );
    });
    flush();
    const scroller = container.querySelector<HTMLElement>('.ssg-scroll-container')!;
    const visibleKeys = () =>
      [...container.querySelectorAll<HTMLElement>('.ssg-body-row[data-row-index="0"] [data-ssg-col-key]')].map(
        (cell) => cell.dataset.ssgColKey,
      );
    const move = (left: number) => {
      scroller.scrollLeft = left;
      scroller.dispatchEvent(new Event('scroll'));
      flush();
    };
    const before = visibleKeys();
    move(3000);
    // 横に動かすと描く列が替わる(jsdom でも列の仮想化が効いている前提の確かめ)。
    expect(visibleKeys()).not.toEqual(before);
    move(0);
    const afterFirstRound = countOwners(root!);
    for (let i = 0; i < 20; i++) {
      move(i % 2 === 0 ? 1500 + i * 100 : 4000 - i * 50);
    }
    move(0);
    const afterRounds = countOwners(root!);
    // 2.0.0 までは 1 回動かすたびに見えているセル × 2 ずつ増えた(この表で 20 回動かすと約 7 万)。
    expect(afterRounds - afterFirstRound).toBeLessThan(afterFirstRound * 0.05);
  });
});
