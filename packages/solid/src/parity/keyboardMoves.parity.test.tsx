// 追加(2.12.0 / アクセシビリティ): 引かずに動かす操作(列メニューの「左へ移動」「列の幅…」、右クリックの「行を上へ動かす」「連続データで埋める」と Alt+Shift+矢印)を React 版と Solid 版で
//   比べるテストです。行き先の決め方は core の columnStepMove.test.ts、値の決め方は columnWidthBox.test.ts、実ブラウザでの
//   フォーカスとスクロールは audit/harness/t-keyboard-moves.mjs。
import { beforeAll, describe, expect, it } from 'vitest';
import { fireEvent } from '@solidjs/testing-library';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import { expectParity, type ParityContext } from './harness';

type Row = { id: number; name: string; qty: number; city: string };
type ColumnLike = { key: string; title: string; width: number; [extra: string]: unknown };

const columns: ColumnLike[] = [
  { key: 'id', title: 'ID', width: 60, pinned: 'left' },
  { key: 'name', title: '品名', width: 120 },
  { key: 'qty', title: '数量', width: 80, maxWidth: 100 },
  { key: 'city', title: '都市', width: 140 },
];
const rows: Row[] = Array.from({ length: 4 }, (_, i) => ({ id: i + 1, name: `品目 ${i + 1}`, qty: i * 10, city: '東京' }));

beforeAll(() => {
  installJsdomLayoutStubs({ width: 800, height: 400 });
});

const call = (ctx: ParityContext, name: string, ...args: unknown[]) =>
  (ctx.handle()[name] as unknown as (...a: unknown[]) => unknown)(...args);
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
const announced = () => document.querySelector('[data-ssg-announcer]')?.textContent ?? null;
const menuItems = () => Array.from(document.querySelectorAll<HTMLButtonElement>('[role="menu"] button'));
const menuItem = (label: string) => menuItems().find((item) => item.querySelector('.ssg-menu-label')?.textContent === label);
const widthInput = () => document.querySelector<HTMLInputElement>('[role="spinbutton"]');

const press = async (ctx: ParityContext, target: () => Element | null, key: string, init: object = {}) => {
  await ctx.act(async () => {
    const element = target();
    if (!element) {
      throw new Error(`[${ctx.framework}] ${key} を押す要素がありません`);
    }
    fireEvent.keyDown(element, { key, ...init });
    await nextFrame();
    await nextFrame();
  });
};
const click = async (ctx: ParityContext, find: () => HTMLElement | null | undefined, what: string) => {
  await ctx.act(async () => {
    const element = find();
    if (!element) {
      throw new Error(`[${ctx.framework}] ${what} がありません: ${menuItems().map((item) => item.textContent).join(' / ')}`);
    }
    fireEvent.click(element);
    await nextFrame();
    await nextFrame();
  });
};
const setCell = (ctx: ParityContext, row: number, col: number) =>
  ctx.act(() => {
    call(ctx, 'setActiveCell', { row, col });
  });
const openMenu = (ctx: ParityContext) => press(ctx, ctx.shell, 'ArrowDown', { altKey: true });

const baseProps = () => ({ rows, columns, rowKeyGetter: (row: Row) => row.id, height: 300 });
const moveKeys = { altKey: true, shiftKey: true };

// onColumnsChange の列を props へ戻す表(利用側の書き方)。
const controlled = () => {
  let latest: ColumnLike[] | null = null;
  return {
    onColumnsChange: (next: ColumnLike[]) => {
      latest = next;
    },
    apply: async (ctx: ParityContext, label: string) => {
      const next = latest;
      latest = null;
      ctx.log(label, next?.map((column) => column.key).join(' ') ?? null);
      if (next !== null) {
        await ctx.setProps({ columns: next });
      }
      return next?.map((column) => column.key).join(' ') ?? null;
    },
  };
};

describe('引かずに列を動かす', () => {
  it('Alt+Shift+← / → で 1 つ隣へ。アクティブセルは付いていき、読み上げの文が入る。ペインの端では動かない', async () => {
    const consumer = controlled();
    await expectParity({
      features: ['columnReorder', 'columnMenu'],
      props: () => ({ ...baseProps(), onColumnsChange: consumer.onColumnsChange }),
      steps: async (ctx) => {
        await setCell(ctx, 1, 1);
        await press(ctx, ctx.shell, 'ArrowRight', moveKeys);
        expect(await consumer.apply(ctx, '→')).toBe('id qty name city');
        expect(announced()).toBe('品名 を 4 列目へ動かしました');
        expect(call(ctx, 'getActiveCell')).toEqual({ row: 1, col: 2 });
        ctx.snapshot('右へ動かした');

        await press(ctx, ctx.shell, 'ArrowLeft', moveKeys);
        expect(await consumer.apply(ctx, '←')).toBe('id name qty city');
        // 左に固定した ID との間は越えない。
        await press(ctx, ctx.shell, 'ArrowLeft', moveKeys);
        expect(await consumer.apply(ctx, '端で ←')).toBeNull();
        expect(announced()).toBe('これより先へは動かせません');
      },
    });
  });

  it('列メニューの項目からも動かせる。端の向きは押せない形', async () => {
    const consumer = controlled();
    await expectParity({
      features: ['columnReorder', 'columnMenu'],
      props: () => ({ ...baseProps(), onColumnsChange: consumer.onColumnsChange }),
      steps: async (ctx) => {
        await setCell(ctx, 0, 1);
        await openMenu(ctx);
        ctx.snapshot('列メニュー');
        expect(menuItem('左へ移動')?.disabled).toBe(true);
        expect(menuItem('右へ移動')?.getAttribute('aria-keyshortcuts')).toBe('Alt+Shift+ArrowRight');
        await click(ctx, () => menuItem('右へ移動'), '「右へ移動」');
        expect(await consumer.apply(ctx, '右へ移動')).toBe('id qty name city');
        expect(menuItems()).toHaveLength(0);
        expect(announced()).toBe('品名 を 4 列目へ動かしました');
      },
    });
  });

  it('グループの中の列は中でだけ動き、グループごと動かす項目が出る', async () => {
    const consumer = controlled();
    await expectParity({
      features: ['columnReorder', 'columnMenu', 'columnGroups'],
      props: () => ({
        ...baseProps(),
        columnGroups: [{ key: 'item', title: '商品', children: ['name', 'qty'] }],
        onColumnsChange: consumer.onColumnsChange,
      }),
      steps: async (ctx) => {
        await setCell(ctx, 0, 2);
        await press(ctx, ctx.shell, 'ArrowRight', moveKeys);
        expect(await consumer.apply(ctx, 'グループの端で →')).toBeNull();
        await openMenu(ctx);
        ctx.snapshot('グループの中の列のメニュー');
        await click(ctx, () => menuItem('商品 を右へ移動'), '「商品 を右へ移動」');
        expect(await consumer.apply(ctx, '商品 を右へ')).toBe('id city name qty');
        expect(announced()).toBe('商品 を 4 列目へ動かしました');
      },
    });
  });

  it.each([
    ['onColumnsChange が無い表', ['columnReorder', 'columnMenu'], false],
    ['並べ替えの機能が無い表', ['columnMenu'], true],
  ])('%s では項目を出さず、Alt+Shift+→ はふつうの矢印のまま', async (_label, features, hasHandler) => {
    const consumer = controlled();
    await expectParity({
      features,
      props: () => ({ ...baseProps(), ...(hasHandler ? { onColumnsChange: consumer.onColumnsChange } : {}) }),
      steps: async (ctx) => {
        await setCell(ctx, 0, 1);
        await press(ctx, ctx.shell, 'ArrowRight', moveKeys);
        expect(announced()).toBeNull();
        ctx.log('選択', call(ctx, 'getSelection'));
        await openMenu(ctx);
        expect(menuItem('左へ移動')).toBeUndefined();
        expect(menuItem('列の幅…')).toBeDefined();
      },
    });
  });
});

describe('列の幅…', () => {
  const widthOf = (ctx: ParityContext, key: string) =>
    (call(ctx, 'getState') as { columnWidths: Record<string, number> }).columnWidths[key];
  const openWidth = async (ctx: ParityContext, col: number) => {
    await setCell(ctx, 0, col);
    await openMenu(ctx);
    await click(ctx, () => menuItem('列の幅…'), '「列の幅…」');
  };

  it('↑↓・− ＋・打った数がその場で効き、Enter で閉じる。上限で ＋ は押せない', async () => {
    await expectParity({
      features: ['columnMenu'],
      props: baseProps,
      steps: async (ctx) => {
        await openWidth(ctx, 2);
        ctx.snapshot('幅を打つ欄');
        expect(widthInput()?.value).toBe('80');
        expect(document.activeElement).toBe(widthInput());
        expect(document.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe('数量 の幅');

        await press(ctx, widthInput, 'ArrowUp');
        expect(widthOf(ctx, 'qty')).toBe(90);
        await click(ctx, () => document.querySelector<HTMLElement>('.ssg-menu-width button:nth-of-type(2)'), '＋');
        expect(widthOf(ctx, 'qty')).toBe(100);
        ctx.snapshot('上限まで広げた');
        expect(document.querySelector('.ssg-menu-panel [role="status"], [role="dialog"] [role="status"]')?.textContent).toBe(
          '数量 の幅 100 ピクセル',
        );

        await ctx.act(() => {
          const input = widthInput()!;
          fireEvent.input(input, { target: { value: '7' } });
        });
        // 打っている途中の、範囲の外の数では表を変えない。
        expect(widthOf(ctx, 'qty')).toBe(100);
        await ctx.act(() => {
          fireEvent.input(widthInput()!, { target: { value: '70' } });
        });
        expect(widthOf(ctx, 'qty')).toBe(70);
        await press(ctx, widthInput, 'Enter');
        expect(widthInput()).toBeNull();
        expect(widthOf(ctx, 'qty')).toBe(70);
        ctx.snapshot('決定した');
      },
    });
  });

  it('Escape は開いたときの幅へ戻す', async () => {
    await expectParity({
      features: ['columnMenu'],
      props: baseProps,
      steps: async (ctx) => {
        const before = widthOf(ctx, 'city');
        await openWidth(ctx, 3);
        await press(ctx, widthInput, 'ArrowDown');
        expect(widthOf(ctx, 'city')).toBe(130);
        await press(ctx, widthInput, 'Escape');
        expect(widthInput()).toBeNull();
        expect(widthOf(ctx, 'city')).toBe(before);
        ctx.snapshot('取り消した');
      },
    });
  });

  it('何も変えずに Enter や「決定」で閉じたら、幅を決めない(flex の列は伸び縮みしたまま)', async () => {
    await expectParity({
      features: ['columnMenu'],
      props: baseProps,
      steps: async (ctx) => {
        await openWidth(ctx, 2);
        await press(ctx, widthInput, 'Enter');
        expect(widthInput()).toBeNull();
        expect(widthOf(ctx, 'qty')).toBeUndefined();
        await openWidth(ctx, 2);
        await click(ctx, () => document.querySelector<HTMLElement>('.ssg-menu-width .ssg-filter-btn-primary'), '決定');
        expect(widthInput()).toBeNull();
        expect(widthOf(ctx, 'qty')).toBeUndefined();
      },
    });
  });
});

// 行の移動と「埋める」は、利用側が onRowsChange の行を props へ戻す表で比べます。
const controlledRows = (initial: Row[] = rows) => {
  let latest: Row[] | null = null;
  return {
    initial,
    onRowsChange: (next: Row[]) => {
      latest = next;
    },
    apply: async (ctx: ParityContext, label: string, read: (row: Row) => unknown = (row) => row.id) => {
      const next = latest;
      latest = null;
      ctx.log(label, next?.map(read) ?? null);
      if (next !== null) {
        await ctx.setProps({ rows: next });
      }
      return next?.map(read) ?? null;
    },
  };
};
const rightClick = (ctx: ParityContext, row: number, key: string) =>
  ctx.act(async () => {
    fireEvent.contextMenu(ctx.cell(row, key) as Element, { button: 2, clientX: 20, clientY: 20 });
    await nextFrame();
    await nextFrame();
  });
const menuLabels = () => menuItems().map((item) => item.querySelector('.ssg-menu-label')?.textContent ?? '');

describe('引かずに行を動かす', () => {
  const features = ['rowDrag', 'contextMenu', 'standardContextMenu', 'excelShortcuts'];

  it('Alt+Shift+↑ / ↓ で 1 行。アクティブセルは付いていき、表の端・並べ替えの間は理由を読み上げて動かない', async () => {
    const consumer = controlledRows();
    await expectParity({
      features,
      props: () => ({ ...baseProps(), rows: consumer.initial, enableRowDrag: true, onRowsChange: consumer.onRowsChange }),
      steps: async (ctx) => {
        await setCell(ctx, 1, 2);
        await press(ctx, ctx.shell, 'ArrowDown', moveKeys);
        expect(await consumer.apply(ctx, '↓')).toEqual([1, 3, 2, 4]);
        expect(call(ctx, 'getActiveCell')).toEqual({ row: 2, col: 2 });
        expect(announced()).toBe('2 を 3 行目へ動かしました');
        ctx.snapshot('下へ動かした');
        await press(ctx, ctx.shell, 'ArrowDown', moveKeys);
        await consumer.apply(ctx, '↓ 2 回目');
        await press(ctx, ctx.shell, 'ArrowDown', moveKeys);
        expect(await consumer.apply(ctx, '端で ↓')).toBeNull();
        ctx.log('端の読み上げ', announced());
        await ctx.act(() => {
          call(ctx, 'applyState', { sort: [{ columnKey: 'name', direction: 'desc' }] });
        });
        await press(ctx, ctx.shell, 'ArrowUp', moveKeys);
        expect(await consumer.apply(ctx, '並べ替えの間の ↑')).toBeNull();
        ctx.log('並べ替えの間の読み上げ', announced());
      },
    });
  });

  it('右クリックの項目からも動かせる。動かせない行と端の向きは押せない形', async () => {
    const consumer = controlledRows();
    await expectParity({
      features,
      props: () => ({
        ...baseProps(),
        rows: consumer.initial,
        enableRowDrag: true,
        isRowDraggable: (row: Row) => row.id !== 4,
        enableContextMenu: 'standard',
        onRowsChange: consumer.onRowsChange,
      }),
      steps: async (ctx) => {
        await rightClick(ctx, 0, 'name');
        ctx.snapshot('右クリックのメニュー');
        expect(menuItem('行を上へ動かす')?.disabled).toBe(true);
        expect(menuItem('行を下へ動かす')?.getAttribute('aria-keyshortcuts')).toBe('Alt+Shift+ArrowDown');
        await click(ctx, () => menuItem('行を下へ動かす'), '「行を下へ動かす」');
        expect(await consumer.apply(ctx, '下へ')).toEqual([2, 1, 3, 4]);
        await rightClick(ctx, 3, 'name');
        expect(menuItem('行を上へ動かす')?.disabled).toBe(true);
      },
    });
  });

  it('行を選んで Shift+F10 を押すと行番号のメニュー。セルを選んでいるときはセルのメニュー', async () => {
    const opened: string[] = [];
    await expectParity({
      features,
      props: () => ({
        ...baseProps(),
        enableRowDrag: true,
        enableContextMenu: 'standard',
        onRowsChange: () => {},
        onContextMenuOpen: (params: { target: { type: string; rowIndex: number } }) => {
          opened.push(`${params.target.type} ${params.target.rowIndex}`);
        },
      }),
      steps: async (ctx) => {
        opened.length = 0;
        await setCell(ctx, 1, 1);
        await press(ctx, ctx.shell, 'F10', { shiftKey: true });
        const cellMenu = menuLabels();
        await press(ctx, () => document.activeElement, 'Escape');
        await press(ctx, ctx.shell, ' ', { shiftKey: true });
        await press(ctx, ctx.shell, 'F10', { shiftKey: true });
        ctx.snapshot('行番号のメニュー');
        const rowMenu = menuLabels();
        expect(opened).toEqual(['cell 1', 'rowHeader 1']);
        expect(cellMenu).toContain('昇順で並び替え');
        expect(rowMenu).toContain('行を下へ動かす');
        expect(rowMenu).not.toContain('昇順で並び替え');
      },
    });
  });
});

describe('引かずに埋める', () => {
  const blanks: Row[] = Array.from({ length: 6 }, (_, i) => ({
    id: i + 1,
    name: `品目 ${i + 1}`,
    qty: (i < 2 ? (i + 1) * 10 : null) as number,
    city: '東京',
  }));

  it('選んだ範囲の空のセルを、連続データかコピーで埋める。空が無ければ押せない形', async () => {
    const consumer = controlledRows(blanks);
    const qty = (row: Row) => row.qty;
    await expectParity({
      features: ['fillHandle', 'contextMenu', 'standardContextMenu'],
      props: () => ({ ...baseProps(), rows: consumer.initial, fillHandle: true, enableContextMenu: 'standard', onRowsChange: consumer.onRowsChange }),
      steps: async (ctx) => {
        const select = (to: number) =>
          ctx.act(() => {
            call(ctx, 'selectRange', { start: { row: 0, col: 2 }, end: { row: to, col: 2 } });
          });
        await select(3);
        await rightClick(ctx, 1, 'qty');
        ctx.snapshot('範囲の右クリック');
        const series = menuLabels().find((label) => label.startsWith('連続データで埋める'));
        expect(series).toBe('連続データで埋める(30、40、…)');
        await click(ctx, () => menuItem(series ?? ''), '「連続データで埋める」');
        expect(await consumer.apply(ctx, '連続データ', qty)).toEqual([10, 20, 30, 40, null, null]);
        expect(announced()).toContain('2 個のセルを埋めました');
        await select(5);
        await rightClick(ctx, 1, 'qty');
        await click(ctx, () => menuItem('コピーで埋める'), '「コピーで埋める」');
        expect(await consumer.apply(ctx, 'コピー', qty)).toEqual([10, 20, 30, 40, 10, 20]);
        await rightClick(ctx, 1, 'qty');
        expect(menuItem('コピーで埋める')?.disabled).toBe(true);
      },
    });
  });
});

// 追加(2.12.0 / WCAG 2.1.1・2.5.7): 離れた範囲を足すキー Shift+F8 と、右クリックの「ここから範囲を選ぶ」。
describe('引かずに範囲を選ぶ', () => {
  const pointer = { button: 0, pointerId: 1, isPrimary: true, pointerType: 'mouse' };
  const rangeProps = () => ({ ...baseProps(), enableContextMenu: 'standard', onRowsChange: () => {} });
  const rangeFeatures = ['rowDrag', 'contextMenu', 'standardContextMenu', 'excelShortcuts', 'multiRangeSelection'];
  // 範囲を「行:列-行:列」の文字で(足した順)。
  const ranges = (ctx: ParityContext) =>
    (call(ctx, 'getSelectionRanges') as { type: string; range?: Record<'start' | 'end', { row: number; col: number }> }[]).map((it) =>
      it.range === undefined ? it.type : `${it.range.start.row}:${it.range.start.col}-${it.range.end.row}:${it.range.end.col}`,
    );
  const notice = () => document.querySelector('.ssg-grid-notice')?.textContent ?? null;
  const pressCell = (ctx: ParityContext, row: number, columnKey: string) =>
    ctx.act(async () => {
      const cell = ctx.container.querySelector(`.ssg-body-row[data-row-index="${row}"] [data-ssg-col-key="${columnKey}"]`);
      if (!cell) {
        throw new Error(`[${ctx.framework}] セルがありません: ${row} ${columnKey}`);
      }
      fireEvent.pointerDown(cell, pointer);
      fireEvent.pointerUp(window, pointer);
      await nextFrame();
    });
  const waiting = (ctx: ParityContext) => ctx.container.querySelector('[data-ssg-range-pick]') !== null;

  it('Shift+F8 → 矢印で移ると今の範囲を残して足し、Shift+矢印で広げる。もう一度の Shift+F8 で 3 つ目', async () => {
    await expectParity({
      features: rangeFeatures,
      props: rangeProps,
      steps: async (ctx) => {
        await setCell(ctx, 0, 1);
        await press(ctx, ctx.shell, 'ArrowDown', { shiftKey: true });
        await press(ctx, ctx.shell, 'F8', { shiftKey: true });
        expect(notice()).toContain('範囲を足します');
        await press(ctx, ctx.shell, 'ArrowDown');
        await press(ctx, ctx.shell, 'ArrowRight');
        // 移っている間は、足した範囲が一緒に動くだけ(通った所は残らない)
        expect(ranges(ctx)).toEqual(['0:1-1:1', '2:2-2:2']);
        await press(ctx, ctx.shell, 'ArrowRight', { shiftKey: true });
        expect(ranges(ctx)).toEqual(['0:1-1:1', '2:2-2:3']);
        await press(ctx, ctx.shell, 'F8', { shiftKey: true });
        await press(ctx, ctx.shell, 'ArrowDown');
        await press(ctx, ctx.shell, ' ', { shiftKey: true });
        expect(ranges(ctx).slice(0, 2)).toEqual(['0:1-1:1', '2:2-2:3']);
        expect(ranges(ctx)).toHaveLength(3);
        ctx.snapshot('3 つの範囲');
        // 足した後のふつうの矢印は、いつもどおり 1 つのセルだけを選ぶ
        await press(ctx, ctx.shell, 'ArrowUp');
        expect(ranges(ctx)).toHaveLength(1);
      },
    });
  });

  it('Shift+F8 の後の Escape はやめるだけ(選んだ範囲は残る)。複数の範囲を使わない表では何もしない', async () => {
    await expectParity({
      features: rangeFeatures,
      props: rangeProps,
      steps: async (ctx) => {
        await setCell(ctx, 0, 1);
        await press(ctx, ctx.shell, 'ArrowDown', { shiftKey: true });
        await press(ctx, ctx.shell, 'F8', { shiftKey: true });
        await press(ctx, ctx.shell, 'Escape');
        expect(ranges(ctx)).toEqual(['0:1-1:1']);
        await press(ctx, ctx.shell, 'ArrowDown');
        expect(ranges(ctx)).toHaveLength(1);
        await ctx.setProps({ ...rangeProps(), multiRangeSelection: false });
        await press(ctx, ctx.shell, 'F8', { shiftKey: true });
        await press(ctx, ctx.shell, 'ArrowDown');
        expect(ranges(ctx)).toHaveLength(1);
      },
    });
  });

  it('「ここから範囲を選ぶ」→ 終わりのセルを押すと範囲になる。Escape でやめられ、やめた後は 1 つのセル', async () => {
    await expectParity({
      features: rangeFeatures,
      props: rangeProps,
      steps: async (ctx) => {
        await setCell(ctx, 1, 1);
        await press(ctx, ctx.shell, 'F10', { shiftKey: true });
        await click(ctx, () => menuItem('ここから範囲を選ぶ'), 'ここから範囲を選ぶ');
        expect(waiting(ctx)).toBe(true);
        expect(notice()).toContain('終わりのセル');
        ctx.snapshot('終わりを待っている');
        await pressCell(ctx, 3, 'city');
        expect(ranges(ctx)).toEqual(['1:1-3:3']);
        expect(waiting(ctx)).toBe(false);
        // 次に押したセルは、いつもどおり 1 つだけ
        await pressCell(ctx, 0, 'name');
        expect(ranges(ctx)).toEqual(['0:1-0:1']);
        await press(ctx, ctx.shell, 'F10', { shiftKey: true });
        await click(ctx, () => menuItem('ここから範囲を選ぶ'), 'ここから範囲を選ぶ');
        await press(ctx, ctx.shell, 'Escape');
        expect(waiting(ctx)).toBe(false);
        await pressCell(ctx, 2, 'qty');
        expect(ranges(ctx)).toEqual(['2:2-2:2']);
      },
    });
  });

  it('待っている間・Shift+F8 の間の Escape は、表の中だけで使う(表の外の Escape は止めない)。表の外を押すとやめる', async () => {
    // 止めたか(表を入れたダイアログが閉じないか)。
    const isStopped = (target: Element) => !fireEvent.keyDown(target, { key: 'Escape' });
    await expectParity({
      features: rangeFeatures,
      props: rangeProps,
      steps: async (ctx) => {
        const outside = document.body.appendChild(document.createElement('button'));
        const pick = async () => {
          await press(ctx, ctx.shell, 'F10', { shiftKey: true });
          await click(ctx, () => menuItem('ここから範囲を選ぶ'), 'ここから範囲を選ぶ');
          expect(waiting(ctx)).toBe(true);
        };
        await setCell(ctx, 1, 1);
        await pick();
        outside.focus();
        expect(isStopped(outside)).toBe(false);
        await ctx.act(async () => {
          ctx.shell().focus();
          expect(isStopped(ctx.shell())).toBe(true);
          await nextFrame();
        });
        expect(waiting(ctx)).toBe(false);
        // 1 つのセルだけを選んだ表の Escape は、今までどおりダイアログのもの。
        expect(isStopped(ctx.shell())).toBe(false);

        await setCell(ctx, 1, 1);
        await pick();
        fireEvent.pointerDown(outside, pointer);
        expect(waiting(ctx)).toBe(false);

        await setCell(ctx, 1, 1);
        await press(ctx, ctx.shell, 'F8', { shiftKey: true });
        outside.focus();
        expect(isStopped(outside)).toBe(false);
        await ctx.act(async () => {
          ctx.shell().focus();
          expect(isStopped(ctx.shell())).toBe(true);
          await nextFrame();
        });
        expect(isStopped(ctx.shell())).toBe(false);
        outside.remove();
      },
    });
  });

  it('範囲の選択を止めた表には「ここから範囲を選ぶ」を出さない', async () => {
    await expectParity({
      features: rangeFeatures,
      props: () => ({ ...rangeProps(), enableRangeSelection: false }),
      steps: async (ctx) => {
        await setCell(ctx, 1, 1);
        await press(ctx, ctx.shell, 'F10', { shiftKey: true });
        expect(menuLabels()).not.toContain('ここから範囲を選ぶ');
      },
    });
  });
});

// 追加(2.12.0 / WCAG 2.1.1): 列のメモ(cellNote)など、マウスを乗せると出るツールチップをキーで出す Shift+F2。
describe('行のチェックをキーで付け外しする', () => {
  const checkedRows = () =>
    Array.from(document.querySelectorAll('.ssg-row-header-cell--checkbox [role="checkbox"]')).map(
      (box) => box.getAttribute('aria-checked') === 'true',
    );

  it('Shift+Space で行を選んで Space。何行か選べばまとめて、Ctrl+A の後は見出しのチェックと同じ。結果を読み上げる', async () => {
    const changes: unknown[] = [];
    await expectParity({
      features: ['excelShortcuts'],
      props: () => ({
        ...baseProps(),
        enableRowSelection: true,
        onRowSelectionChange: (model: unknown) => {
          changes.push(model);
        },
      }),
      steps: async (ctx) => {
        changes.length = 0;
        const { shell } = ctx;
        await setCell(ctx, 1, 2);
        await press(ctx, shell, ' ', { shiftKey: true });
        await press(ctx, shell, ' ');
        ctx.snapshot('2 行目に付けた');
        expect(checkedRows()).toEqual([false, true, false, false]);
        expect(announced()).toBe('チェックを付けました(チェックした行 1)');
        // 何行かまとめて: Shift+↓ で広げてから Shift+Space。付いていない行が混ざるので付ける。
        await press(ctx, shell, 'ArrowDown', { shiftKey: true });
        await press(ctx, shell, ' ', { shiftKey: true });
        await press(ctx, shell, ' ');
        expect(checkedRows()).toEqual([false, true, true, false]);
        await press(ctx, shell, ' ');
        expect(checkedRows()).toEqual([false, false, false, false]);
        expect(announced()).toBe('チェックを外しました(チェックした行 0)');
        await press(ctx, shell, 'a', { ctrlKey: true });
        await press(ctx, shell, ' ');
        expect(checkedRows()).toEqual([true, true, true, true]);
        expect(changes).toHaveLength(4);
        ctx.snapshot('すべての行に付けた');
      },
    });
  });

  it('行を選ぶキーを切った表では、Shift+Space がそのまま今の行のチェックを付け外しする', async () => {
    await expectParity({
      features: ['excelShortcuts'],
      props: () => ({ ...baseProps(), enableRowSelection: true, excelShortcuts: { selectRow: false }, readOnly: true }),
      steps: async (ctx) => {
        await setCell(ctx, 2, 1);
        await press(ctx, ctx.shell, ' ', { shiftKey: true });
        expect(checkedRows()).toEqual([false, false, true, false]);
        ctx.snapshot('3 行目に付けた');
      },
    });
  });
});

describe('ツールチップをキーで出す(Shift+F2)', () => {
  it('文のあるセルはツールチップを出し、無いセルは今までどおり編集を始める。Escape と移動で閉じる', async () => {
    const tip = () => document.querySelector('.ssg-tooltip--visible')?.textContent ?? null;
    await expectParity({
      features: [],
      props: () => ({
        ...baseProps(),
        columns: columns.map((column) =>
          column.key === 'name' ? { ...column, cellNote: (ctx: { row: Row }) => (ctx.row.id === 2 ? '確認済み' : undefined) } : column,
        ),
        onRowsChange: () => {},
      }),
      steps: async (ctx) => {
        await setCell(ctx, 1, 1);
        expect(tip()).toBeNull();
        await press(ctx, ctx.shell, 'F2', { shiftKey: true });
        expect(tip()).toBe('確認済み');
        expect(ctx.container.querySelector('.ssg-editor-layer input, .ssg-body-cell input')).toBeNull();
        await press(ctx, ctx.shell, 'Escape');
        expect(tip()).toBeNull();
        await press(ctx, ctx.shell, 'F2', { shiftKey: true });
        await press(ctx, ctx.shell, 'ArrowDown');
        expect(tip()).toBeNull();
        await press(ctx, ctx.shell, 'F2', { shiftKey: true });
        expect(tip()).toBeNull();
        expect(ctx.container.querySelector('input:not([type="checkbox"])')).not.toBeNull();
      },
    });
  });
});