// 追加(2.4.0 / ポップアップの差し替え口の 2 回目): renderMenu / renderMenuItem(右クリックのメニューと列メニュー)を、React 版と
//   Solid 版で同じ操作に動かして、DOM(本体とポップアップ)と通知が同じかを見ます。描く関数はそれぞれのフレームワークで書き、同じ
//   DOM になる形にします。React 版の結合テストは packages/react/src/SpreadsheetGrid.popupSlots2.integration.test.tsx。
import { beforeAll, describe, expect, it } from 'vitest';
import { For } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { fireEvent } from '@solidjs/testing-library';
import { createElement, type ReactNode } from 'react';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import type { GridMenuActionItem, GridMenuContext, GridMenuItem, GridMenuItemContext } from '@ishibashi0112/spreadsheet-grid-core';
import { expectParity, type Framework, type ParityContext } from './harness';

type Row = { id: number; name: string; qty: number };

const rows: Row[] = [
  { id: 1, name: 'beta', qty: 20 },
  { id: 2, name: 'alpha', qty: 10 },
  { id: 3, name: 'gamma', qty: 30 },
];
const columns = [
  { key: 'name', title: '名前', width: 140, filterType: 'text', editor: { type: 'text' } },
  { key: 'qty', title: '数量', width: 100, filterType: 'number', editor: { type: 'number' } },
];

let clipboardText = '';
beforeAll(async () => {
  installJsdomLayoutStubs({ width: 800, height: 400 });
  Object.defineProperty(navigator, 'clipboard', {
    value: {
      writeText: async (text: string) => {
        clipboardText = text;
      },
      readText: async () => clipboardText,
    },
    configurable: true,
  });
  const reactLite = (await import(/* @vite-ignore */ new URL('../../../react/src/lite.ts', import.meta.url).pathname)) as {
    preloadGridPopups: () => Promise<void>;
  };
  await reactLite.preloadGridPopups();
  const solidLite = (await import('../index')) as { preloadGridPopups: () => Promise<void> };
  await solidLite.preloadGridPopups();
});

// ---- 描く関数(React と Solid で同じ DOM)----

const roleOf = (item: GridMenuActionItem) => (item.checked === undefined ? 'menuitem' : 'menuitemradio');
const checkedOf = (item: GridMenuActionItem) => (item.checked === undefined ? undefined : String(item.checked));

const reactMenu = (ctx: GridMenuContext<Row>): ReactNode => {
  const button = (item: GridMenuActionItem) =>
    createElement(
      'button',
      {
        key: item.id,
        type: 'button',
        role: roleOf(item),
        'aria-checked': checkedOf(item),
        disabled: item.disabled,
        'data-name': item.name ?? '',
        className: 'my-item',
        onClick: item.select,
      },
      item.label as string,
    );
  const draw = (item: GridMenuItem): ReactNode => {
    if (item.kind === 'separator') {
      return createElement('hr', { key: item.id });
    }
    if (item.kind === 'label' || item.kind === 'custom') {
      return null;
    }
    if (item.kind === 'submenu') {
      return createElement(
        'div',
        { key: item.id, role: 'group', 'aria-label': item.label, className: 'my-submenu' },
        ...item.items.map((sub) => (sub.kind === 'action' ? button(sub) : null)),
      );
    }
    return button(item);
  };
  return createElement(
    'div',
    { className: 'my-menu', 'data-menu': ctx.menu, 'data-column': ctx.columnKey ?? '' },
    createElement('div', { className: 'my-title' }, ctx.title),
    ...ctx.items.map(draw),
    createElement('button', { type: 'button', role: 'menuitem', className: 'my-close', onClick: ctx.close }, ctx.texts.close),
  );
};

const solidButton = (item: GridMenuActionItem): JSX.Element => (
  <button
    type="button"
    role={roleOf(item)}
    aria-checked={checkedOf(item)}
    disabled={item.disabled}
    data-name={item.name ?? ''}
    class="my-item"
    onClick={() => item.select()}
  >
    {item.label as string}
  </button>
);
const solidMenu = (ctx: GridMenuContext<Row>): JSX.Element => (
  <div class="my-menu" data-menu={ctx.menu} data-column={ctx.columnKey ?? ''}>
    <div class="my-title">{ctx.title}</div>
    <For each={ctx.items}>
      {(item) => {
        if (item.kind === 'separator') {
          return <hr />;
        }
        if (item.kind === 'label' || item.kind === 'custom') {
          return null;
        }
        if (item.kind === 'submenu') {
          return (
            <div role="group" aria-label={item.label} class="my-submenu">
              <For each={item.items}>{(sub) => (sub.kind === 'action' ? solidButton(sub) : null)}</For>
            </div>
          );
        }
        return solidButton(item);
      }}
    </For>
    <button type="button" role="menuitem" class="my-close" onClick={() => ctx.close()}>
      {ctx.texts.close}
    </button>
  </div>
);

const reactItem = (item: GridMenuActionItem, ctx: GridMenuItemContext): ReactNode =>
  item.name === 'copy' || item.name === 'sortAscending' || item.name === 'pinRight'
    ? createElement('span', { className: 'my-item-content', 'data-menu': ctx.menu }, `<${item.id}>`)
    : undefined;
const solidItem = (item: GridMenuActionItem, ctx: GridMenuItemContext): JSX.Element | undefined =>
  item.name === 'copy' || item.name === 'sortAscending' || item.name === 'pinRight' ? (
    <span class="my-item-content" data-menu={ctx.menu}>{`<${item.id}>`}</span>
  ) : undefined;

const menuFor = (framework: Framework) => (framework === 'react' ? reactMenu : solidMenu);
const itemFor = (framework: Framework) => (framework === 'react' ? reactItem : solidItem);

// ---- 操作 ----

const pointer = { button: 0, pointerId: 1, isPrimary: true, pointerType: 'mouse' };
const rightClick = (ctx: ParityContext, row: number, key: string) =>
  ctx.act(() => {
    fireEvent.contextMenu(ctx.cell(row, key), { button: 2, clientX: 210, clientY: 130 });
  });
const openColumnMenu = (ctx: ParityContext, key: string) =>
  ctx.act(() => {
    const button = ctx.header(key).querySelector<HTMLButtonElement>('.ssg-icon-btn');
    if (!button) {
      throw new Error(`[${ctx.framework}] ⋮ がありません: ${key}`);
    }
    fireEvent.pointerDown(button, pointer);
    fireEvent.pointerUp(button, pointer);
    fireEvent.click(button, { detail: 1 });
  });
const clickDrawn = (ctx: ParityContext, name: string) =>
  ctx.act(() => {
    const target = document.querySelector<HTMLElement>(`.my-menu [data-name="${name}"]`);
    if (!target) {
      throw new Error(`[${ctx.framework}] 描いた項目がありません: ${name}`);
    }
    fireEvent.click(target, { detail: 1 });
  });
const press = (ctx: ParityContext, key: string) =>
  ctx.act(() => {
    fireEvent.keyDown(document.activeElement ?? document.body, { key });
  });
const focused = () => {
  const active = document.activeElement as HTMLElement | null;
  return active?.dataset.name ?? active?.className ?? null;
};
const rowsOf = (ctx: ParityContext) => (ctx.rows() as Row[]).map((row) => `${row.id}:${row.name}:${row.qty}`).join(' ');

describe('React 版と同じメニューの差し替え口', () => {
  it('renderMenu(右クリックのメニュー): 描いた中身・↓ の移動・行を下に挿入・Escape', async () => {
    let nextId = 100;
    await expectParity({
      features: ['contextMenu', 'standardContextMenu', 'filtering'],
      watch: ['onContextMenuOpen'],
      props: (framework) => ({
        rows,
        columns,
        rowKeyGetter: (row: Row) => row.id,
        rowHeight: 30,
        height: 320,
        enableContextMenu: 'standard',
        createRow: () => ({ id: nextId++, name: '', qty: 0 }),
        renderMenu: menuFor(framework),
      }),
      steps: async (ctx) => {
        nextId = 100;
        await rightClick(ctx, 1, 'name');
        ctx.snapshot('描いた右クリックのメニュー');
        expect(document.querySelector('.ssg-menu-panel--custom .my-menu')).not.toBeNull();
        await press(ctx, 'ArrowDown');
        ctx.log('↓ の後のフォーカス', focused());
        await press(ctx, 'ArrowDown');
        ctx.log('もう一度 ↓', focused());
        await press(ctx, 'End');
        ctx.log('End', focused());
        await press(ctx, 'Escape');
        ctx.snapshot('Escape で閉じた');
        await rightClick(ctx, 0, 'name');
        await clickDrawn(ctx, 'insertRowBelow');
        ctx.log('下に挿入', rowsOf(ctx));
        ctx.snapshot('下に挿入した後');
      },
    });
  });

  it('renderMenuItem(右クリックのメニュー): 項目の中身だけ・押すとコピー', async () => {
    await expectParity({
      features: ['contextMenu', 'standardContextMenu'],
      props: (framework) => ({
        rows,
        columns,
        rowKeyGetter: (row: Row) => row.id,
        rowHeight: 30,
        height: 320,
        enableContextMenu: 'standard',
        renderMenuItem: itemFor(framework),
      }),
      steps: async (ctx) => {
        clipboardText = '';
        await rightClick(ctx, 1, 'name');
        ctx.snapshot('コピーの中身だけを描いた');
        await ctx.act(() => {
          const copy = Array.from(document.querySelectorAll<HTMLElement>('.ssg-menu-item')).find(
            (element) => element.textContent === '<ssg-copy>',
          );
          fireEvent.click(copy!, { detail: 1 });
        });
        ctx.log('コピーした文字', clipboardText);
        ctx.snapshot('コピーして閉じた');
      },
    });
  });

  it('renderMenu(列メニュー): 描いた中身・並べ替え・列の固定の小メニューはデータ', async () => {
    await expectParity({
      features: ['columnMenu', 'filtering', 'columnAutosize'],
      watch: ['onSortChange', 'onColumnsChange'],
      props: (framework) => ({
        rows,
        columns,
        rowKeyGetter: (row: Row) => row.id,
        rowHeight: 30,
        height: 320,
        enableColumnMenu: true,
        renderMenu: menuFor(framework),
      }),
      steps: async (ctx) => {
        await openColumnMenu(ctx, 'qty');
        ctx.snapshot('描いた列メニュー');
        ctx.log('開いたときのフォーカス', focused());
        await press(ctx, 'ArrowDown');
        ctx.log('↓ の後のフォーカス', focused());
        await clickDrawn(ctx, 'sortDescending');
        ctx.snapshot('降順で並べ替えて閉じた');
        await openColumnMenu(ctx, 'qty');
        ctx.snapshot('開き直した(降順に印)');
        await clickDrawn(ctx, 'pinLeft');
        ctx.snapshot('左に固定を選んで閉じた');
      },
    });
  });

  it('renderMenuItem(列メニュー): 並べ替えの項目と列の固定の小メニューの項目の中身だけ', async () => {
    await expectParity({
      features: ['columnMenu'],
      watch: ['onColumnsChange'],
      props: (framework) => ({
        rows,
        columns,
        rowKeyGetter: (row: Row) => row.id,
        rowHeight: 30,
        height: 320,
        enableColumnMenu: true,
        renderMenuItem: itemFor(framework),
      }),
      steps: async (ctx) => {
        await openColumnMenu(ctx, 'qty');
        ctx.snapshot('並べ替えの項目の中身を描いた');
        await ctx.act(() => {
          const pin = Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find((element) =>
            element.textContent?.includes('列の固定'),
          );
          fireEvent.click(pin!, { detail: 1 });
        });
        ctx.snapshot('列の固定の小メニュー');
        await ctx.act(() => {
          const right = Array.from(document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')).find(
            (element) => element.textContent === '<pinRight>',
          );
          fireEvent.click(right!, { detail: 1 });
        });
        ctx.snapshot('右に固定を選んで閉じた');
      },
    });
  });
});