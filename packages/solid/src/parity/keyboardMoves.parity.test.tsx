// 追加(2.12.0 / アクセシビリティ): 引かずに動かす操作(列メニューの「左へ移動」「列の幅…」と Alt+Shift+矢印)を React 版と Solid 版で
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
});