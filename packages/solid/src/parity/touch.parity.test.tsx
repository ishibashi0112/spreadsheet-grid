// 追加(2.10.0 / タッチ操作 touch): 指の操作(範囲のつまみ・長押しのバーとシート)を、React 版と Solid 版で同じ操作に動かして、
//   DOM(本体とポップアップ)と通知が同じかを見ます。jsdom には配置が無いので、位置と実際の指の動きは
//   audit/harness/t-touch.mjs(実ブラウザ)が両版で確かめます。React 版の結合テストは
//   packages/react/src/SpreadsheetGrid.touch.integration.test.tsx。
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { For } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { fireEvent } from '@solidjs/testing-library';
import { createElement, type ReactNode } from 'react';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import type {
  GridContextMenuEntry,
  GridContextMenuParams,
  GridMenuActionItem,
  GridMenuContext,
  GridMenuItem,
} from '@ishibashi0112/spreadsheet-grid-core';
import { expectParity, type Framework, type ParityContext } from './harness';

type Row = { id: number; name: string; qty: number; memo: string };

const rows: Row[] = [
  { id: 1, name: 'beta', qty: 20, memo: 'm1' },
  { id: 2, name: 'alpha', qty: 10, memo: 'm2' },
  { id: 3, name: 'gamma', qty: 30, memo: 'm3' },
  { id: 4, name: 'delta', qty: 40, memo: 'm4' },
];
const columns = [
  { key: 'name', title: '名前', width: 140, filterType: 'text', editor: { type: 'text' } },
  { key: 'qty', title: '数量', width: 100, filterType: 'number', editor: { type: 'number' } },
  { key: 'memo', title: 'メモ', width: 120, editable: false },
];
const baseProps = () => ({
  rows,
  columns,
  rowKeyGetter: (row: Row) => row.id,
  rowHeight: 30,
  height: 320,
  touch: true,
  enableContextMenu: 'standard',
});
const MENU_FEATURES = ['touch', 'contextMenu', 'standardContextMenu', 'filtering'];

let clipboardText = '';
let clipboardFails = false;
let restore: () => void;
beforeAll(async () => {
  restore = installJsdomLayoutStubs({ width: 800, height: 400 });
  Object.defineProperty(navigator, 'clipboard', {
    value: {
      writeText: async (text: string) => {
        clipboardText = text;
      },
      readText: async () => {
        if (clipboardFails) {
          throw new Error('読めない');
        }
        return clipboardText;
      },
    },
    configurable: true,
  });
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), { matches: query.includes('coarse'), media: query }),
  );
  const reactLite = (await import(/* @vite-ignore */ new URL('../../../react/src/lite.ts', import.meta.url).pathname)) as {
    preloadGridPopups: () => Promise<void>;
  };
  await reactLite.preloadGridPopups();
  const solidLite = (await import('../index')) as { preloadGridPopups: () => Promise<void> };
  await solidLite.preloadGridPopups();
});
afterAll(() => {
  restore();
  vi.unstubAllGlobals();
});
beforeEach(() => {
  clipboardText = '';
  clipboardFails = false;
});

// ---- 描く関数(React と Solid で同じ DOM)----

const reactMenu = (ctx: GridMenuContext<Row>): ReactNode =>
  createElement(
    'div',
    { className: 'my-menu', 'data-menu': ctx.menu, 'data-column': ctx.columnKey ?? '' },
    createElement('div', { className: 'my-title' }, ctx.title),
    ...ctx.items.map((item: GridMenuItem) =>
      item.kind === 'action'
        ? createElement(
            'button',
            { key: item.id, type: 'button', role: 'menuitem', disabled: item.disabled, 'data-name': item.name ?? item.id, onClick: item.select },
            item.label as string,
          )
        : null,
    ),
    createElement('button', { type: 'button', role: 'menuitem', className: 'my-close', onClick: ctx.close }, ctx.texts.close),
  );
const solidMenu = (ctx: GridMenuContext<Row>): JSX.Element => (
  <div class="my-menu" data-menu={ctx.menu} data-column={ctx.columnKey ?? ''}>
    <div class="my-title">{ctx.title}</div>
    <For each={ctx.items}>
      {(item) =>
        item.kind === 'action' ? (
          <button type="button" role="menuitem" disabled={item.disabled} data-name={item.name ?? item.id} onClick={() => item.select()}>
            {item.label as string}
          </button>
        ) : null
      }
    </For>
    <button type="button" role="menuitem" class="my-close" onClick={() => ctx.close()}>
      {ctx.texts.close}
    </button>
  </div>
);
const drawsOwnContent = (item: GridMenuActionItem) => item.name === 'deleteRows' || item.id === 'mine';
const reactItem = (item: GridMenuActionItem): ReactNode =>
  drawsOwnContent(item) ? createElement('b', { className: 'my-item-content' }, `<${item.id}>`) : undefined;
const solidItem = (item: GridMenuActionItem): JSX.Element | undefined =>
  drawsOwnContent(item) ? <b class="my-item-content">{`<${item.id}>`}</b> : undefined;

// 自分の項目(アイコン・見出し・自由な中身・押せない・注意の色)。
const reactIcon = (): ReactNode => createElement('i', { className: 'my-icon' }, '★');
const solidIcon = (): JSX.Element => <i class="my-icon">★</i>;
const ownItems =
  (framework: Framework, log: (text: string) => void) =>
  (params: GridContextMenuParams<Row>): GridContextMenuEntry[] => [
    ...params.defaultItems,
    { kind: 'separator' },
    { kind: 'label', label: '自分の見出し' },
    { id: 'mine', label: '自分の操作', icon: framework === 'react' ? reactIcon() : solidIcon(), onSelect: () => log('mine') },
    { id: 'danger', label: '注意', danger: true, onSelect: () => log('danger') },
    { id: 'off', label: '押せない', disabled: true, onSelect: () => log('off') },
    {
      kind: 'custom',
      id: 'free',
      render: ({ close }: { close: () => void }) =>
        framework === 'react'
          ? createElement('button', { type: 'button', className: 'my-free', onClick: close }, '自由な中身')
          : ((
              <button type="button" class="my-free" onClick={() => close()}>
                自由な中身
              </button>
            ) as never),
    },
  ];

// ---- 操作 ----

const finger = { pointerType: 'touch', pointerId: 7, isPrimary: true, button: 0, clientX: 20, clientY: 40 };
const mouse = { pointerType: 'mouse', pointerId: 1, isPrimary: true, button: 0, clientX: 20, clientY: 40 };
const tap = (ctx: ParityContext, element: HTMLElement) =>
  ctx.act(() => {
    fireEvent.pointerDown(element, finger);
    fireEvent.pointerUp(element, finger);
    fireEvent.click(element, { detail: 1 });
  });
const longPress = async (ctx: ParityContext, element: HTMLElement) => {
  await ctx.act(() => {
    fireEvent.pointerDown(element, finger);
  }, 520);
  await ctx.act(() => {
    fireEvent.pointerUp(element, finger);
  });
};
const pressItem = (ctx: ParityContext, label: string) =>
  ctx.act(() => {
    const item = Array.from(document.querySelectorAll<HTMLButtonElement>('.ssg-touch-panel button')).find(
      (el) => (el.getAttribute('aria-label') ?? el.textContent) === label,
    );
    if (!item) {
      throw new Error(`[${ctx.framework}] ${label} がありません`);
    }
    item.click();
  });
// 両方とも「何も出ていない」で一致していないかを確かめる(比べるだけでは分からないため)。
const mustSee = (ctx: ParityContext, selector: string, count = 1) => {
  const seen = document.querySelectorAll(selector).length;
  if (seen !== count) {
    throw new Error(`[${ctx.framework}] ${selector} が ${seen} 個です(${count} 個のはず)`);
  }
};
const visibleHandles = () =>
  Array.from(document.querySelectorAll<HTMLElement>('[data-ssg-touch-handle]'))
    .filter((el) => el.closest<HTMLElement>('.ssg-touch-handle-row')?.style.visibility !== 'hidden')
    .map((el) => el.getAttribute('data-ssg-touch-handle'))
    .join(' ');
const rowHeader = (ctx: ParityContext, row: number) =>
  ctx.container.querySelector<HTMLElement>(`[data-row-index="${row}"] .ssg-row-header-cell`) as HTMLElement;
const rowsOf = (ctx: ParityContext) => (ctx.rows() as Row[]).map((row) => `${row.id}:${row.name}:${row.qty}:${row.memo}`).join(' ');

// 長押しは本物の時計で待つので、1 つの場面に数秒かかる(両版 × 520ms × 長押しの数)。
describe('React 版と同じタッチ操作', { timeout: 30_000 }, () => {
  it('つまみ: 指で選ぶと出る・広げた範囲・列や行の選択・マウスで消える・touch を外すと無くなる', async () => {
    await expectParity({
      features: ['touch', 'fillHandle'],
      // メニューの機能を入れない構成(つまみだけ)なので、足りない機能の知らせは許す(中身は devWarnings の比較テスト)。
      allowMissingFeatures: ['contextMenu', 'standardContextMenu'],
      watch: ['onActiveCellChange'],
      props: () => ({ ...baseProps(), enableContextMenu: undefined, fillHandle: true }),
      steps: async (ctx) => {
        ctx.log('見えるつまみ', visibleHandles());
        ctx.snapshot('触る前');
        await tap(ctx, ctx.cell(1, 'name'));
        ctx.log('見えるつまみ', visibleHandles());
        ctx.snapshot('1 セル');
        await ctx.act(() => {
          ctx.handle().selectRange({ start: { row: 1, col: 0 }, end: { row: 2, col: 1 } } as never);
        });
        ctx.log('見えるつまみ', visibleHandles());
        ctx.snapshot('2 × 2 の範囲');
        await longPress(ctx, ctx.cell(1, 'name'));
        mustSee(ctx, '.ssg-touch-panel', 0);
        ctx.snapshot('メニューの機能が無いので長押しでは何も開かない');
        await ctx.act(() => {
          fireEvent.pointerDown(ctx.cell(0, 'qty'), mouse);
          fireEvent.pointerUp(ctx.cell(0, 'qty'), mouse);
        });
        ctx.log('見えるつまみ', visibleHandles());
        ctx.snapshot('マウスで押した');
        await tap(ctx, ctx.cell(2, 'qty'));
        ctx.log('見えるつまみ', visibleHandles());
        ctx.snapshot('また指で');
        await ctx.setProps({ readOnly: true });
        ctx.log('見えるつまみ', visibleHandles());
        ctx.snapshot('読み取り専用(フィルのつまみが無い)');
        await ctx.setProps({ enableRangeSelection: false });
        ctx.log('見えるつまみ', visibleHandles());
        ctx.snapshot('範囲を選べない');
        await ctx.setProps({ enableRangeSelection: true, readOnly: false, touch: false });
        ctx.log('見えるつまみ', visibleHandles());
        ctx.snapshot('touch を外した');
        await ctx.setProps({ touch: true });
        await tap(ctx, ctx.cell(0, 'name'));
        ctx.log('見えるつまみ', visibleHandles());
        ctx.snapshot('付け直した');
      },
    });
  });

  it('フィルのつまみ: 押さえてから引いている間の枠・値・つまみの場所と、離した後', async () => {
    await expectParity({
      features: ['touch', 'fillHandle'],
      allowMissingFeatures: ['contextMenu', 'standardContextMenu'],
      props: () => ({ ...baseProps(), enableContextMenu: undefined, fillHandle: true }),
      steps: async (ctx) => {
        const fill = () => document.querySelector<HTMLElement>('[data-ssg-touch-handle="fill"]') as HTMLElement;
        const fillRow = () => fill().closest<HTMLElement>('.ssg-touch-handle-row')?.getAttribute('style') ?? null;
        const tooltip = () => {
          const element = document.querySelector<HTMLElement>('.ssg-fill-tooltip');
          return element === null ? null : [element.className, element.getAttribute('style'), element.textContent].join(' / ');
        };
        await tap(ctx, ctx.cell(1, 'qty'));
        const home = fillRow();
        const pullTo = async (label: string, clientY: number) => {
          await ctx.act(() => {
            fireEvent.pointerMove(window, { ...finger, clientX: 160, clientY });
          });
          ctx.log(label, [visibleHandles(), fillRow(), tooltip()].join(' | '));
          ctx.snapshot(label);
        };
        // つまみに触れた時点で、ブラウザの処理(文字の選択)を止める。
        ctx.log('touchstart を止めた', !fireEvent.touchStart(fill()));
        await ctx.act(() => {
          fireEvent.pointerDown(fill(), { ...finger, clientX: 160, clientY: 100 });
        }, 160);
        await pullTo('下へ 2 行', 160);
        mustSee(ctx, '.ssg-fill-preview');
        mustSee(ctx, '.ssg-fill-tooltip--touch');
        expect(fillRow()).not.toBe(home);
        await pullTo('上へ 1 行', 55);
        mustSee(ctx, '.ssg-fill-preview');
        await pullTo('元の範囲', 98);
        mustSee(ctx, '.ssg-fill-preview', 0);
        expect(fillRow()).toBe(home);
        await pullTo('また下へ', 160);
        await ctx.act(() => {
          fireEvent.pointerUp(window, { ...finger, clientX: 160, clientY: 160 });
        });
        ctx.log('値', rowsOf(ctx));
        ctx.log('見えるつまみ', visibleHandles());
        ctx.snapshot('離した');
        expect(rowsOf(ctx)).toContain('4:delta:10:m4');
      },
    });
  });

  it('長押しのバーとシート: コピー・貼り付け・消す・元に戻す・やり直す', async () => {
    await expectParity({
      features: [...MENU_FEATURES, 'fillHandle'],
      watch: ['onContextMenuOpen', 'onActiveCellChange'],
      props: () => ({ ...baseProps(), fillHandle: true }),
      steps: async (ctx) => {
        clipboardText = '';
        await longPress(ctx, ctx.cell(0, 'name'));
        mustSee(ctx, '.ssg-touch-bar');
        ctx.snapshot('バー');
        await pressItem(ctx, 'コピー');
        ctx.log('コピーした文字', clipboardText);
        mustSee(ctx, '.ssg-touch-panel', 0);
        ctx.snapshot('コピーして閉じた');
        await longPress(ctx, ctx.cell(2, 'name'));
        await pressItem(ctx, '貼り付け');
        ctx.log('貼り付け', rowsOf(ctx));
        await longPress(ctx, ctx.cell(3, 'qty'));
        await pressItem(ctx, '消す');
        ctx.log('消す', rowsOf(ctx));
        await longPress(ctx, ctx.cell(1, 'qty'));
        await pressItem(ctx, 'ほかの操作');
        mustSee(ctx, '.ssg-touch-sheet');
        ctx.snapshot('シート');
        await pressItem(ctx, '元に戻す');
        ctx.log('元に戻す', rowsOf(ctx));
        await longPress(ctx, ctx.cell(1, 'qty'));
        await pressItem(ctx, 'ほかの操作');
        mustSee(ctx, '.ssg-touch-sheet');
        ctx.snapshot('元に戻した後のシート');
        await pressItem(ctx, 'やり直す');
        ctx.log('やり直す', rowsOf(ctx));
        await longPress(ctx, ctx.cell(1, 'qty'));
        await pressItem(ctx, 'ほかの操作');
        await pressItem(ctx, '閉じる');
        mustSee(ctx, '.ssg-touch-panel', 0);
        ctx.snapshot('閉じた');
      },
    });
  });

  it('範囲の中と外・行番号・編集できない列・Escape・貼り付けの失敗', async () => {
    await expectParity({
      features: MENU_FEATURES,
      watch: ['onContextMenuOpen', 'onActiveCellChange'],
      props: () => baseProps(),
      steps: async (ctx) => {
        await ctx.act(() => {
          ctx.handle().selectRange({ start: { row: 0, col: 0 }, end: { row: 2, col: 1 } } as never);
        });
        await longPress(ctx, ctx.cell(1, 'qty'));
        await pressItem(ctx, 'ほかの操作');
        mustSee(ctx, '.ssg-touch-sheet');
        ctx.snapshot('範囲の中(範囲のまま)');
        await ctx.act(() => {
          fireEvent.keyDown(document.querySelector('.ssg-touch-sheet') as HTMLElement, { key: 'Escape' });
        });
        mustSee(ctx, '.ssg-touch-panel', 0);
        ctx.snapshot('Escape で閉じた');
        await longPress(ctx, ctx.cell(3, 'memo'));
        mustSee(ctx, '.ssg-touch-bar');
        ctx.snapshot('範囲の外の編集できない列');
        clipboardFails = true;
        await pressItem(ctx, '貼り付け');
        clipboardFails = false;
        ctx.log('貼り付けの失敗', rowsOf(ctx));
        ctx.snapshot('許可の案内');
        await longPress(ctx, rowHeader(ctx, 2));
        mustSee(ctx, '.ssg-touch-bar');
        ctx.snapshot('行番号');
        await pressItem(ctx, 'ほかの操作');
        mustSee(ctx, '.ssg-touch-sheet');
        ctx.snapshot('行番号のシート');
      },
    });
  });

  it('編集中の長押し(確定してから開く)と、読み取り専用の表', async () => {
    await expectParity({
      features: MENU_FEATURES,
      callOrder: 'byName',
      watch: ['onContextMenuOpen', 'onActiveCellChange'],
      props: () => baseProps(),
      steps: async (ctx) => {
        await ctx.act(() => {
          fireEvent.doubleClick(ctx.cell(0, 'name'));
        });
        await ctx.act(() => {
          const input = ctx.container.querySelector<HTMLInputElement>('.ssg-cell-editor input, input.ssg-cell-editor, .ssg-editor-input');
          if (!input) {
            throw new Error(`[${ctx.framework}] 入力欄がありません`);
          }
          input.focus();
          fireEvent.input(input, { target: { value: '打った' } });
        });
        await longPress(ctx, ctx.cell(2, 'qty'));
        ctx.log('確定した', rowsOf(ctx));
        mustSee(ctx, '.ssg-touch-bar');
        ctx.snapshot('確定してからバー');
        await ctx.act(() => {
          fireEvent.keyDown(document.querySelector('.ssg-touch-bar') as HTMLElement, { key: 'Escape' });
        });
        await ctx.setProps({ readOnly: true });
        await longPress(ctx, ctx.cell(1, 'name'));
        mustSee(ctx, '.ssg-touch-bar');
        ctx.snapshot('読み取り専用のバー');
      },
    });
  });

  it('getContextMenuItems の自分の項目と renderMenuItem(シートの項目の中身)', async () => {
    await expectParity({
      features: MENU_FEATURES,
      props: (framework) => ({
        ...baseProps(),
        getContextMenuItems: (params: GridContextMenuParams<Row>) => ownItems(framework, () => {})(params),
      }),
      steps: async (ctx) => {
        await ctx.setProps({ getContextMenuItems: ownItems(ctx.framework, (text) => ctx.log('押した', text)) });
        await longPress(ctx, ctx.cell(1, 'name'));
        await pressItem(ctx, 'ほかの操作');
        mustSee(ctx, '.ssg-touch-sheet');
        ctx.snapshot('自分の項目のあるシート');
        await pressItem(ctx, '押せない');
        mustSee(ctx, '.ssg-touch-sheet');
        ctx.snapshot('押せない項目では閉じない');
        await pressItem(ctx, '注意');
        mustSee(ctx, '.ssg-touch-panel', 0);
        ctx.snapshot('押して閉じた');
        await ctx.setProps({ renderMenuItem: ctx.framework === 'react' ? reactItem : solidItem });
        await longPress(ctx, ctx.cell(1, 'name'));
        await pressItem(ctx, 'ほかの操作');
        mustSee(ctx, '.ssg-touch-sheet');
        ctx.snapshot('項目の中身を描いた');
        await pressItem(ctx, '自由な中身');
        mustSee(ctx, '.ssg-touch-panel', 0);
        ctx.snapshot('自由な中身から閉じた');
      },
    });
  });

  it('renderMenu(残りの項目の所だけ)と、項目の無い表', async () => {
    await expectParity({
      features: MENU_FEATURES,
      props: (framework) => ({
        ...baseProps(),
        createRow: () => ({ id: 100, name: '', qty: 0, memo: '' }),
        renderMenu: framework === 'react' ? reactMenu : solidMenu,
      }),
      steps: async (ctx) => {
        await longPress(ctx, ctx.cell(1, 'name'));
        await pressItem(ctx, 'ほかの操作');
        mustSee(ctx, '.ssg-touch-sheet');
        ctx.snapshot('描いた中身のシート');
        await ctx.act(() => {
          const drawn = document.querySelector<HTMLElement>('.ssg-touch-sheet .my-menu [data-name="insertRowBelow"]');
          if (!drawn) {
            throw new Error(`[${ctx.framework}] 描いた項目がありません`);
          }
          drawn.click();
        });
        ctx.log('下に挿入', (ctx.rows() as Row[]).length);
        mustSee(ctx, '.ssg-touch-panel', 0);
        ctx.snapshot('押して閉じた');
        await ctx.setProps({ renderMenu: undefined, enableContextMenu: undefined });
        await longPress(ctx, ctx.cell(1, 'name'));
        mustSee(ctx, '.ssg-touch-bar');
        ctx.snapshot('enableContextMenu の無い表のバー');
      },
    });
  });

  it('開いている間の変化: 並べ替え・行が減る・列を消す・見た目のテーマ', async () => {
    await expectParity({
      features: MENU_FEATURES,
      watch: ['onContextMenuOpen'],
      props: () => baseProps(),
      steps: async (ctx) => {
        // 選択が元の番号に残る表(既定)では、行が動いたら閉じる。
        await longPress(ctx, ctx.cell(1, 'name'));
        await ctx.setProps({ rows: [...rows].reverse() });
        expect(document.querySelector('.ssg-touch-panel')).toBeNull();
        ctx.snapshot('並びが変わって閉じた');
        // 選択が行に付いていく表では開いたままで、見出しの行の番号も変わる。
        await ctx.setProps({ rows, activeCellFollows: 'row' });
        await longPress(ctx, ctx.cell(1, 'name'));
        await pressItem(ctx, 'ほかの操作');
        ctx.snapshot('シート');
        await ctx.setProps({ rows: [...rows].reverse() });
        mustSee(ctx, '.ssg-touch-sheet');
        expect(document.querySelector('.ssg-touch-sheet-detail')?.textContent).toBe('名前 ・ 3 行目');
        ctx.snapshot('並びが変わった');
        // シートの外側へ触ると閉じるだけ(下のセルは選ばない)。
        await tap(ctx, ctx.cell(0, 'qty'));
        expect(document.querySelector('.ssg-touch-panel')).toBeNull();
        ctx.snapshot('シートの外側のタップ');
        await tap(ctx, ctx.cell(0, 'qty'));
        ctx.snapshot('次のタップ');
        await ctx.setProps({ rows: rows.slice(0, 1), theme: 'dark' });
        ctx.snapshot('行が減ってダーク');
        await ctx.setProps({ rows, columns: columns.slice(1) });
        ctx.snapshot('列が消えた');
        expect(document.querySelectorAll('.ssg-touch-panel').length).toBeLessThanOrEqual(1);
      },
    });
  });
});