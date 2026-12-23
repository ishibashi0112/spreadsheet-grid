// 追加(段 3-2 / S1-01): rows を Solid の store(createStore)で持つ形。グリッドは store の中身(snapshot)を読むので、
//   `setStore((s) => { s.rows = next })` / `reconcile(next, key)(s.rows)` で戻せば元に戻すが効き、store の中を直接変えたときは
//   外からの変更として映る(React 版で親が rows を差し替えたときと同じく、履歴は消える)。開発時の Solid の知らせも出ない。
//   React 版と同じ操作で DOM と通知を比べるのは parity/storeRows.parity.test.tsx(と、環境変数 PARITY_SOLID_ROWS で全部の場面)。
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { action, createStore, flush, reconcile } from 'solid-js';
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from './index';

type Row = { id: number; name: string; qty: number };

const columns: GridColumn<Row>[] = [
  { key: 'name', title: 'Name', width: 160 },
  { key: 'qty', title: 'Qty', width: 80, editor: { type: 'number' } },
];
const makeRows = (count: number): Row[] => Array.from({ length: count }, (_, i) => ({ id: i + 1, name: `r${i + 1}`, qty: i }));

beforeAll(() => {
  installJsdomLayoutStubs({ width: 800, height: 400 });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// 'copy': 中身の同じ別の配列と行を書く(Solid 2.0.5 からの reconcile の snapshot と同じ形。1.16.1 / CS5-05)。
//   'normalize': 書くときに値を変える(利用者が直した = 外からの変更)。
type Write = 'assign' | 'reconcile' | 'copy' | 'normalize';

function mountStore(count: number, write: Write) {
  const initial = makeRows(count);
  const [state, setState] = createStore<{ rows: Row[] }>({ rows: initial });
  const received: Row[][] = [];
  let grid!: SpreadsheetGridHandle<Row>;
  const view = render(() => (
    <SpreadsheetGrid<Row>
      ref={grid}
      rows={state.rows}
      columns={columns}
      rowKeyGetter={(row) => row.id}
      height={300}
      onRowsChange={(next) => {
        received.push(next);
        setState((draft) => {
          if (write === 'assign') {
            draft.rows = next;
          } else if (write === 'copy') {
            draft.rows = structuredClone(next);
          } else if (write === 'normalize') {
            draft.rows = next.map((row) => ({ ...row, name: row.name.toLowerCase() }));
          } else {
            reconcile(next, 'id')(draft.rows);
          }
        });
      }}
    />
  ));
  flush();
  const shell = () => view.container.querySelector<HTMLElement>('.ssg-shell')!;
  const cellText = (row: number, key: string) =>
    view.container.querySelector(`.ssg-body-row[data-row-index="${row}"] [data-ssg-col-key="${key}"]`)?.textContent ?? null;
  const paste = (row: number, col: number, text: string) => {
    grid.selectCell(row, col);
    flush();
    fireEvent.paste(shell(), { clipboardData: { getData: () => text } });
    flush();
  };
  const key = (init: KeyboardEventInit & { key: string }) => {
    fireEvent.keyDown(shell(), init);
    flush();
  };
  return { initial, state, setState, received, grid: () => grid, cellText, paste, key };
}

describe.each(['assign', 'reconcile'] as const)('rows を store で持つ(%s で戻す)', (write) => {
  it('2.1〜2.7 の総点検 C2-03: 直す → 直す → 行を消す → 元に戻す × 2 の後の編集で、戻した値が復活しない', async () => {
    const t = mountStore(5, write);
    t.paste(1, 0, 'X2');
    t.paste(0, 0, 'X1');
    t.grid().deleteRows([1]);
    flush();
    expect(t.cellText(0, 'name')).toBe('X2');
    t.key({ key: 'z', ctrlKey: true });
    t.key({ key: 'z', ctrlKey: true });
    expect(t.cellText(0, 'name')).toBe('r1');
    t.paste(4, 0, 'X5');
    expect(t.state.rows.map((row) => row.name)).toEqual(['r1', 'X2', 'r3', 'r4', 'X5']);
    t.key({ key: 'z', ctrlKey: true });
    t.key({ key: 'z', ctrlKey: true });
    expect(t.state.rows.map((row) => row.name)).toEqual(['r1', 'r2', 'r3', 'r4', 'r5']);
  });

  it('編集を元に戻す / やり直すと、store の行も画面も前の行に戻る', () => {
    const t = mountStore(5, write);
    t.paste(0, 0, 'EDITED');
    expect(t.cellText(0, 'name')).toBe('EDITED');
    expect(t.state.rows[0]?.name).toBe('EDITED');
    expect(t.grid().canUndo()).toBe(true);
    t.key({ key: 'z', ctrlKey: true });
    expect(t.cellText(0, 'name')).toBe('r1');
    expect(t.state.rows[0]?.name).toBe('r1');
    // 元に戻すは初めの配列と同じ中身を返す。store のときは、今の行に無い行(戻す行)を写して渡し、変えていない行は同じ
    //   オブジェクトのまま(1.16.1 / CS5-05。Solid 2.0.5 の store は、前に持っていた行と同じオブジェクトを戻すと値が戻らない)。
    expect(t.received.at(-1)).toEqual(t.initial);
    expect(t.received.at(-1)?.[0]).not.toBe(t.initial[0]);
    expect(t.received.at(-1)?.[2]).toBe(t.initial[2]);
    expect(t.grid().canUndo()).toBe(false);
    expect(t.grid().canRedo()).toBe(true);
    t.key({ key: 'y', ctrlKey: true });
    expect(t.cellText(0, 'name')).toBe('EDITED');
    // 続けて編集しても履歴が続く(戻ってきた rows を、グリッドが渡した配列と見分けられる)。
    t.paste(1, 1, '42');
    expect(t.cellText(1, 'qty')).toBe('42');
    t.key({ key: 'z', ctrlKey: true });
    t.key({ key: 'z', ctrlKey: true });
    expect(t.cellText(0, 'name')).toBe('r1');
    expect(t.cellText(1, 'qty')).toBe('1');
    expect(t.received.at(-1)).toEqual(t.initial);
  });

  it('store の中を直接変えると画面に映り、外からの変更として履歴は消える', () => {
    const t = mountStore(5, write);
    t.paste(0, 0, 'EDITED');
    expect(t.grid().canUndo()).toBe(true);
    // 項目を変える
    t.setState((draft) => {
      draft.rows[2]!.name = 'mutated';
    });
    flush();
    expect(t.cellText(2, 'name')).toBe('mutated');
    expect(t.grid().canUndo()).toBe(false);
    // 足す / 消す
    t.setState((draft) => {
      draft.rows.push({ id: 99, name: 'pushed', qty: 9 });
    });
    flush();
    expect(t.grid().getViewRowIndex(99)).toBe(5);
    t.setState((draft) => {
      draft.rows.splice(0, 1);
    });
    flush();
    expect(t.cellText(0, 'name')).toBe('r2');
    expect(t.grid().getViewRowIndex(99)).toBe(4);
    // その後のグリッドの編集も元に戻せる。
    t.paste(0, 0, 'AGAIN');
    t.key({ key: 'z', ctrlKey: true });
    expect(t.cellText(0, 'name')).toBe('r2');
  });

  it('2,500 行でも、表示・編集・元に戻す・store の直接の変更で Solid の知らせを出さない', () => {
    const warn = vi.spyOn(console, 'warn');
    const error = vi.spyOn(console, 'error');
    const t = mountStore(2500, write);
    t.paste(0, 0, 'EDITED');
    t.key({ key: 'z', ctrlKey: true });
    t.setState((draft) => {
      draft.rows[1500]!.qty = -1;
    });
    flush();
    t.grid().scrollToRow(1500);
    flush();
    t.setState((draft) => {
      draft.rows.push({ id: 9999, name: 'pushed', qty: 0 });
    });
    flush();
    expect(t.grid().getViewRowIndex(9999)).toBe(2500);
    expect(warn.mock.calls.map((call) => String(call[0]))).toEqual([]);
    expect(error.mock.calls.map((call) => String(call[0]))).toEqual([]);
  });
});

// 追加(1.16.1 / CS5-05): Solid 2.0.5 から、reconcile で戻した store の snapshot はグリッドが渡した配列そのものではなく、中身の
//   同じ新しい配列になり、どの編集も外からの差し替えに見えて元に戻すが効かなかった。中身の同じ配列はグリッドが渡した配列として
//   読む(lockfile の Solid 2.0.0 の reconcile では起きないので、中身の同じ別の配列を書く形で確かめる)。
describe('store に中身の同じ別の配列が戻る', () => {
  it('元に戻す / やり直す・続けた編集の履歴が続き、戻す配列は初めの配列と同じ中身', () => {
    const t = mountStore(5, 'copy');
    t.paste(0, 0, 'EDITED');
    expect(t.cellText(0, 'name')).toBe('EDITED');
    expect(t.grid().canUndo()).toBe(true);
    t.paste(1, 1, '42');
    expect(t.grid().canUndo()).toBe(true);
    t.key({ key: 'z', ctrlKey: true });
    expect(t.cellText(1, 'qty')).toBe('1');
    expect(t.cellText(0, 'name')).toBe('EDITED');
    t.key({ key: 'z', ctrlKey: true });
    expect(t.cellText(0, 'name')).toBe('r1');
    expect(t.state.rows[0]?.name).toBe('r1');
    expect(t.received.at(-1)).toEqual(t.initial);
    expect(t.grid().canRedo()).toBe(true);
    t.key({ key: 'y', ctrlKey: true });
    expect(t.cellText(0, 'name')).toBe('EDITED');
  });

  it('書くときに値を変えたら外からの変更として履歴は消える', () => {
    const t = mountStore(5, 'normalize');
    t.paste(0, 0, 'EDITED');
    expect(t.cellText(0, 'name')).toBe('edited');
    expect(t.grid().canUndo()).toBe(false);
  });
});

// 段 3-9 のレビュー: 保存の action の中で store の中身を書く形。中身の書き込みは保存(遷移)が終わるまで保留され、グリッドの
//   計算が保留中の中身を読んで遷移に入ると、保存中は選択も貼り付けも映らず、続けた編集が古い行から作られて前の編集を上書きして
//   いた(0.1.2 では起きない)。
// 変更(2.0.0 / Solid の流儀 段 3b): 中身は memo で追い、遷移から逃がしません(段 4 の signal の行と同じ = B1)。グリッドの編集は
//   createOptimistic の楽観の行でその場に映って残り、利用者が action の中で書いた中身は action が終わってから映ります(取り直しの
//   間の S5-21 と同じく、保留の間は画面を前のまま揃える。公式の手引き skills/solid-2.0 の「保留を外さない」)。
describe('action の中で store の中身を書く', () => {
  const settle = async () => {
    flush();
    await new Promise((resolve) => setTimeout(resolve, 30));
    flush();
  };
  const mount = (onRows: 'reconcileInAction' | 'assign') => {
    const waits: Array<() => void> = [];
    let grid!: SpreadsheetGridHandle<Row>;
    let state!: { rows: Row[] };
    let bump!: () => void;
    const view = render(() => {
      const [s, setState] = createStore<{ rows: Row[] }>({ rows: makeRows(5) });
      state = s;
      const save = action(function* (next: Row[]) {
        setState((draft) => {
          reconcile(next, 'id')(draft.rows);
        });
        yield new Promise<void>((resolve) => waits.push(resolve));
      });
      // 行のボタンから 1 行を変えてサーバーへ保存する形(項目を action の中で直接変える)。
      const rename = action(function* () {
        setState((draft) => {
          draft.rows[0]!.name = 'renamed';
        });
        yield new Promise<void>((resolve) => waits.push(resolve));
      });
      bump = () => {
        rename().catch(() => {});
      };
      return (
        <SpreadsheetGrid<Row>
          ref={(handle) => {
            grid = handle;
          }}
          rows={s.rows}
          columns={columns}
          rowKeyGetter={(row) => row.id}
          height={300}
          onRowsChange={(next) => {
            if (onRows === 'assign') {
              setState((draft) => {
                draft.rows = next;
              });
            } else {
              save(next).catch(() => {});
            }
          }}
        />
      );
    });
    flush();
    const shell = () => view.container.querySelector<HTMLElement>('.ssg-shell')!;
    const cell = (row: number, key: string) =>
      view.container.querySelector(`.ssg-body-row[data-row-index="${row}"] [data-ssg-col-key="${key}"]`);
    // held: 利用者の action が行を保留している間(選択の枠も前の画面のまま)。
    const paste = async (row: number, col: number, text: string, held = false) => {
      grid.selectCell(row, col);
      await settle();
      expect(cell(row, col === 0 ? 'name' : 'qty')?.getAttribute('aria-selected') === 'true').toBe(!held);
      fireEvent.paste(shell(), { clipboardData: { getData: () => text } });
      await settle();
    };
    const finish = async () => {
      for (const resolve of waits) resolve();
      await settle();
    };
    return { state: () => state, cell, paste, finish, bump: () => bump(), settle };
  };

  it('reconcile で戻す保存の間も選択と貼り付けが映り、続けた編集が両方残る', async () => {
    const t = mount('reconcileInAction');
    await t.paste(3, 1, '100');
    expect(t.cell(3, 'qty')?.textContent).toBe('100');
    await t.paste(4, 1, '200');
    expect(t.cell(3, 'qty')?.textContent).toBe('100');
    expect(t.cell(4, 'qty')?.textContent).toBe('200');
    await t.finish();
    expect(t.state().rows.map((row) => row.qty)).toEqual([0, 1, 2, 100, 200]);
  });

  it('項目を action の中で変えて保存している間のグリッドの編集は、1 回でも、保存の書き込みを消さない(C2-03 の直しで見つけた)', async () => {
    const t = mount('assign');
    t.bump();
    await t.settle();
    await t.paste(3, 1, '100', true);
    await t.finish();
    expect(t.state().rows.map((row) => `${row.name}:${row.qty}`)).toEqual(['renamed:0', 'r2:1', 'r3:2', 'r4:100', 'r5:4']);
  });

  it('項目を action の中で変えて保存している間も、グリッドの編集が映って残る', async () => {
    const t = mount('assign');
    t.bump();
    // ボタンを押した後で(別のタスクで)グリッドを操作する。同じタスクの中でグリッドへ書くと、その書き込みも利用者の action の
    //   取引に入って保存の終わりまで保留される(Solid 2 の動き。グリッドに関係しない store を書く action でも同じ)。
    await t.settle();
    // 変更(2.0.0 段 3b): action の中で書いた中身は action が終わるまで保留(signal の行と同じ)。
    expect(t.cell(0, 'name')?.textContent).toBe('r1');
    await t.paste(3, 1, '100', true);
    expect(t.cell(3, 'qty')?.textContent).toBe('100');
    await t.paste(4, 1, '200', true);
    expect(t.cell(4, 'qty')?.textContent).toBe('200');
    await t.finish();
    expect(t.state().rows.map((row) => `${row.name}:${row.qty}`)).toEqual(['renamed:0', 'r2:1', 'r3:2', 'r4:100', 'r5:200']);
    expect(t.cell(0, 'name')?.textContent).toBe('renamed');
    expect(t.cell(3, 'qty')?.textContent).toBe('100');
    expect(t.cell(4, 'qty')?.textContent).toBe('200');
  });
});
