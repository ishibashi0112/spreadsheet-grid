// 追加(2.10.0 / カード表示 view="cards"): カードの一覧と 1 件の編集画面を、React 版と Solid 版で同じ操作に動かして、DOM(本体と
//   画面)と通知が同じかを見ます。配置と指の動きは audit/harness/t-cards.mjs(実ブラウザ)が両版で確かめます。Solid 版だけで見る所
//   (開発時の知らせ・後から替える props)は ../cards.test.tsx、React 版の結合テストは
//   packages/react/src/SpreadsheetGrid.cards.integration.test.tsx。
import { afterAll, beforeAll, describe, it } from 'vitest';
import type { JSX } from '@solidjs/web';
import { fireEvent } from '@solidjs/testing-library';
import { createElement, Fragment, type ReactNode } from 'react';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import type { GridCardContext } from '../index';
import { expectParity, type ParityContext } from './harness';

type Row = { id: number; name: string; qty: number; kind: string; memo: string; tags: string[]; due: string; done: boolean };

const makeRows = (): Row[] => [
  { id: 1, name: 'beta', qty: 20, kind: 'a', memo: 'm1', tags: ['x', 'y'], due: '2026-12-01', done: false },
  { id: 2, name: 'alpha', qty: 10, kind: 'b', memo: 'm2', tags: [], due: '', done: true },
  { id: 3, name: 'gamma', qty: 30, kind: 'a', memo: 'm3', tags: ['y'], due: '2026-12-03', done: false },
  { id: 4, name: 'delta', qty: 40, kind: 'c', memo: '', tags: [], due: '2026-12-04', done: false },
];
const KINDS = [
  { value: 'a', label: 'エー' },
  { value: 'b', label: 'ビー' },
  { value: 'c', label: 'シー', description: '説明' },
];
const makeColumns = () => [
  { key: 'name', title: '名前', width: 140, filterType: 'text', editor: { type: 'text' } },
  { key: 'memo', title: 'メモ', width: 120, editable: false },
  { key: 'qty', title: '数量', width: 100, align: 'right', filterType: 'number', editor: { type: 'number', min: 0 }, validationMode: 'reject' },
  { key: 'kind', title: '区分', width: 100, editor: { type: 'select', options: KINDS } },
];
const baseProps = (): Record<string, unknown> => ({
  rows: makeRows(),
  columns: makeColumns(),
  rowKeyGetter: (row: Row) => row.id,
  height: 480,
  view: 'cards',
});

let restore: () => void;
beforeAll(async () => {
  restore = installJsdomLayoutStubs({ width: 390, height: 600 });
  const reactLite = (await import(/* @vite-ignore */ new URL('../../../react/src/lite.ts', import.meta.url).pathname)) as {
    preloadGridPopups: () => Promise<void>;
  };
  await reactLite.preloadGridPopups();
  const solidLite = (await import('../index')) as { preloadGridPopups: () => Promise<void> };
  await solidLite.preloadGridPopups();
});
afterAll(() => {
  restore();
});

// ---- 操作 ----

const buttonNamed = (ctx: ParityContext, name: string): HTMLButtonElement => {
  const found = Array.from(document.querySelectorAll<HTMLButtonElement>('button')).filter(
    (element) => (element.getAttribute('aria-label') ?? element.textContent ?? '').trim() === name,
  );
  const button = found[found.length - 1];
  if (!button) {
    throw new Error(`[${ctx.framework}] ボタン「${name}」がありません`);
  }
  return button;
};
const press = (ctx: ParityContext, name: string, waitMs?: number) =>
  ctx.act(() => {
    fireEvent.click(buttonNamed(ctx, name));
  }, waitMs);
const field = (ctx: ParityContext, key: string): HTMLInputElement => {
  const element = document.querySelector<HTMLInputElement>(`[data-ssg-card-field="${key}"]`);
  if (!element) {
    throw new Error(`[${ctx.framework}] 欄 ${key} がありません`);
  }
  return element;
};
const write = (ctx: ParityContext, element: HTMLElement, value: string) =>
  ctx.act(() => {
    fireEvent.input(element, { target: { value } });
  });
const blur = (ctx: ParityContext, element: HTMLElement) =>
  ctx.act(() => {
    element.focus();
    element.blur();
  });
const key = (ctx: ParityContext, name: string, init: Record<string, unknown> = {}) =>
  ctx.act(() => {
    fireEvent.keyDown(ctx.shell(), { key: name, ...init });
  });
const mustSee = (ctx: ParityContext, selector: string, count = 1) => {
  const seen = document.querySelectorAll(selector).length;
  if (seen !== count) {
    throw new Error(`[${ctx.framework}] ${selector} が ${seen} 個です(${count} 個のはず)`);
  }
};
const rowsOf = (ctx: ParityContext) =>
  (ctx.rows() as Row[]).map((row) => [row.id, row.name, row.qty, row.kind, row.memo, row.tags?.join('+'), row.due, row.done].join(':')).join(' ');

describe('React 版と同じカード表示', { timeout: 30_000 }, () => {
  it('一覧: 並べ方・行の選択・キー・表とカードの切り替え', async () => {
    await expectParity({
      features: ['cardView'],
      watch: ['onActiveCellChange', 'onRowSelectionChange'],
      props: () => ({ ...baseProps(), enableRowSelection: true }),
      steps: async (ctx) => {
        mustSee(ctx, '.ssg-card', 4);
        ctx.snapshot('既定の並べ方');
        ctx.track('2 枚目', () => ctx.container.querySelector('[data-row-key="2"]'));
        await ctx.act(() => {
          ctx.handle().setActiveCell({ row: 0, col: 0 } as never);
        });
        await key(ctx, 'ArrowDown');
        ctx.snapshot('↓');
        await key(ctx, ' ');
        ctx.snapshot('Space で選択');
        await key(ctx, 'End');
        ctx.snapshot('End');
        await ctx.act(() => {
          fireEvent.click(ctx.container.querySelectorAll('.ssg-card-check input')[0]);
        });
        ctx.snapshot('チェックを押した');
        await ctx.setProps({ cardView: { title: 'memo', subtitle: ['kind'], value: 'qty', details: ['name'], cardHeight: 110 } });
        ctx.snapshot('並べ方と高さを替えた');
        await ctx.act(() => {
          ctx.handle().applyState({ sort: [{ columnKey: 'qty', direction: 'desc' }] } as never);
        });
        ctx.snapshot('並べ替え');
        await ctx.setProps({ view: 'table' });
        mustSee(ctx, '.ssg-card', 0);
        ctx.snapshot('表へ');
        await ctx.setProps({ view: 'cards', cardView: undefined });
        ctx.snapshot('カードへ戻した');
        await ctx.setProps({ rows: makeRows().slice(1, 3) });
        ctx.snapshot('行を減らした');
        await ctx.setProps({ rows: [] });
        ctx.snapshot('0 件');
      },
    });
  });

  it('一覧: renderCard(文脈の値・cell・text・open)', async () => {
    const react = (card: GridCardContext<Row>): ReactNode =>
      createElement(
        Fragment,
        null,
        createElement('b', { className: 'my-title' }, card.text('name')),
        createElement('i', null, card.cell('qty') as never),
        createElement('small', null, [card.rowIndex, String(card.rowKey), card.isActive, card.isSelected, card.unsavedCount, card.row.kind].join('/')),
        createElement('button', { type: 'button', onClick: card.open }, '詳しく'),
      );
    const solid = (card: GridCardContext<Row>): JSX.Element => (
      <>
        <b class="my-title">{card.text('name')}</b>
        <i>{card.cell('qty')}</i>
        <small>{[card.rowIndex, String(card.rowKey), card.isActive, card.isSelected, card.unsavedCount, card.row.kind].join('/')}</small>
        <button type="button" onClick={() => card.open()}>
          詳しく
        </button>
      </>
    );
    await expectParity({
      features: ['cardView', 'changeTracking'],
      props: (framework) => ({
        ...baseProps(),
        trackChanges: true,
        enableRowSelection: true,
        cardView: { renderCard: framework === 'react' ? react : solid },
      }),
      steps: async (ctx) => {
        ctx.snapshot('最初');
        await ctx.act(() => {
          ctx.handle().setActiveCell({ row: 1, col: 0 } as never);
        });
        await ctx.act(() => {
          ctx.handle().setCellValues([{ rowKey: 2, columnKey: 'qty', value: 99 }] as never);
        });
        await ctx.act(() => {
          fireEvent.click(ctx.container.querySelectorAll('.ssg-card-check input')[1]);
        });
        ctx.snapshot('値・選択・未保存の印');
        await press(ctx, '詳しく');
        ctx.snapshot('開いた(最後の行)');
      },
    });
  });

  it('グループ・ツリー・ラベル行・検索', async () => {
    await expectParity({
      features: ['cardView', 'grouping'],
      props: () => ({
        ...baseProps(),
        columns: makeColumns().map((column) =>
          column.key === 'kind' ? { ...column, rowGroup: true } : column.key === 'qty' ? { ...column, aggFunc: 'sum' } : column,
        ),
      }),
      steps: async (ctx) => {
        mustSee(ctx, '.ssg-card--group', 3);
        ctx.snapshot('グループ');
        await ctx.act(() => {
          fireEvent.click(ctx.container.querySelector('.ssg-card--group button') as HTMLElement);
        });
        ctx.snapshot('閉じた');
      },
    });
    await expectParity({
      features: ['cardView', 'treeData'],
      watch: ['onTreeRowOpenChange'],
      props: () => ({
        ...baseProps(),
        columns: makeColumns().map((column) => (column.key === 'qty' ? { ...column, aggFunc: 'sum' } : column)),
        treeData: { getParentKey: (row: Row) => (row.id === 2 || row.id === 3 ? 1 : null), column: 'name' },
        cardView: { value: 'qty' },
      }),
      steps: async (ctx) => {
        mustSee(ctx, '.ssg-tree-toggle');
        ctx.snapshot('木');
        await ctx.act(() => {
          fireEvent.click(ctx.container.querySelector('.ssg-tree-toggle') as HTMLElement);
        });
        ctx.snapshot('閉じた');
        await ctx.act(() => {
          ctx.handle().setActiveCell({ row: 0, col: 0 } as never);
        });
        await key(ctx, 'ArrowRight');
        ctx.snapshot('→ で開く');
        await key(ctx, 'ArrowLeft');
        ctx.snapshot('← で閉じる');
      },
    });
    await expectParity({
      features: ['cardView', 'labelRow', 'find'],
      props: () => ({
        ...baseProps(),
        labelRow: { isLabelRow: (row: Row) => row.id === 3, getLabel: (row: Row) => `見出し ${row.name}` },
        find: true,
      }),
      steps: async (ctx) => {
        mustSee(ctx, '.ssg-card--label');
        ctx.snapshot('ラベル行');
        await ctx.act(() => {
          ctx.handle().openFind({ query: 'a' } as never);
        }, 80);
        mustSee(ctx, '.ssg-find-mark--current');
        ctx.snapshot('検索');
        await ctx.act(() => {
          ctx.handle().findNext();
        });
        ctx.snapshot('次の当たり');
      },
    });
  });

  it('編集画面: 直して次へ・検査・確かめ・元に戻す', async () => {
    await expectParity({
      features: ['cardView', 'changeTracking'],
      watch: ['onChangesChange'],
      props: () => ({ ...baseProps(), trackChanges: true }),
      steps: async (ctx) => {
        await press(ctx, 'beta の詳細を開く');
        mustSee(ctx, '.ssg-card-form');
        ctx.snapshot('開いた');
        await write(ctx, field(ctx, 'name'), 'ベータ');
        ctx.snapshot('1 つ直した');
        await write(ctx, field(ctx, 'qty'), '-3');
        await blur(ctx, field(ctx, 'qty'));
        ctx.snapshot('通らない値で離れた');
        await press(ctx, '保存して次へ');
        ctx.snapshot('保存できない');
        await write(ctx, field(ctx, 'qty'), '1２');
        await blur(ctx, field(ctx, 'qty'));
        ctx.snapshot('全角まじりの数');
        await ctx.act(() => {
          fireEvent.change(field(ctx, 'kind'), { target: { value: '2' } });
        });
        ctx.snapshot('候補を選んだ');
        await press(ctx, '保存して次へ');
        ctx.log('値', rowsOf(ctx));
        ctx.snapshot('次の行');
        await write(ctx, field(ctx, 'name'), 'x');
        await press(ctx, '前へ');
        mustSee(ctx, '[role="alertdialog"]');
        ctx.snapshot('前へで確かめ');
        await press(ctx, '続けて直す');
        ctx.snapshot('続けて直す');
        await press(ctx, '一覧');
        await press(ctx, '変更を捨てる', 400);
        ctx.snapshot('捨てて一覧');
        await key(ctx, 'z', { ctrlKey: true });
        ctx.log('値', rowsOf(ctx));
        ctx.snapshot('元に戻す');
      },
    });
  });

  it('編集画面: 欄の種類(日付・チェック・複数選択・検索つき・複数行)と分け方', async () => {
    await expectParity({
      features: ['cardView', 'dateTimeEditors', 'selectSearch', 'multiSelect'],
      props: () => ({
        ...baseProps(),
        columns: [
          { key: 'name', title: '名前', width: 140, required: true, editor: { type: 'text' } },
          { key: 'memo', title: 'メモ', width: 120, editor: { type: 'text', multiline: true } },
          { key: 'kind', title: '区分', width: 100, editor: { type: 'select', options: KINDS, search: true, allowFreeText: true } },
          { key: 'tags', title: '札', width: 100, editor: { type: 'select', multiple: true, options: [{ value: 'x', label: 'エックス' }, { value: 'y', label: 'ワイ' }] } },
          { key: 'due', title: '期限', width: 100, editor: { type: 'date' } },
          { key: 'done', title: '済み', width: 60, editor: { type: 'checkbox' } },
        ],
        cardView: { fields: [{ title: '基本', columns: ['name', 'done'] }, { columns: ['kind', 'tags', 'due', 'memo'] }] },
      }),
      steps: async (ctx) => {
        await press(ctx, 'beta の詳細を開く');
        ctx.snapshot('開いた');
        await ctx.act(() => {
          fireEvent.click(field(ctx, 'done'));
        });
        await write(ctx, field(ctx, 'due'), '2026-12-31');
        await write(ctx, field(ctx, 'memo'), '1 行目\n2 行目');
        ctx.snapshot('チェック・日付・複数行');
        await ctx.act(() => {
          fireEvent.click(field(ctx, 'kind'));
        });
        mustSee(ctx, '.ssg-card-picker');
        ctx.snapshot('候補の画面');
        const search = () => document.querySelector<HTMLInputElement>('.ssg-card-picker input') as HTMLInputElement;
        await ctx.act(() => {
          fireEvent.input(search(), { target: { value: 'し' } });
        }, 300);
        ctx.snapshot('探した');
        await ctx.act(() => {
          fireEvent.click(document.querySelector('.ssg-card-picker [role="option"], .ssg-card-picker-option') as HTMLElement);
        });
        ctx.snapshot('選んだ');
        await ctx.act(() => {
          fireEvent.click(field(ctx, 'tags'));
        });
        ctx.snapshot('複数の候補');
        await press(ctx, '保存して次へ');
        ctx.log('値', rowsOf(ctx));
        ctx.snapshot('次の行');
      },
    });
  });

  it('編集画面: 読むだけ・表の枠の中・ハンドル・表へ替えたとき', async () => {
    await expectParity({
      features: ['cardView'],
      props: () => ({ ...baseProps(), readOnly: true, cardView: { form: 'grid' } }),
      steps: async (ctx) => {
        ctx.log('無い行', ctx.handle().openCard(99 as never));
        await ctx.act(() => {
          ctx.log('開く', ctx.handle().openCard(4 as never));
        });
        ctx.snapshot('読むだけ・最後の行');
        await press(ctx, '前へ');
        ctx.snapshot('前の行');
        await ctx.setProps({ readOnly: false });
        ctx.snapshot('書ける');
        await write(ctx, field(ctx, 'name'), 'x');
        await ctx.setProps({ view: 'table' });
        mustSee(ctx, '[role="alertdialog"]');
        ctx.snapshot('表へ替えたら聞く');
        await press(ctx, '保存して一覧へ', 400);
        ctx.log('値', rowsOf(ctx));
        ctx.snapshot('保存して閉じた');
        ctx.log('表のとき', ctx.handle().openCard(4 as never));
      },
    });
  });

  it('上と下のバー: 要約のチップ・件数・ページ送り・全体の検索', async () => {
    await expectParity({
      features: ['cardView', 'filtering', 'toolPanel', 'pagination'],
      watch: ['onPageChange'],
      props: () => ({ ...baseProps(), enableGlobalFilter: true, enableColumnFilter: true, enableToolPanel: true, pagination: { pageSize: 3, pageSizeOptions: [3, 10] } }),
      steps: async (ctx) => {
        ctx.snapshot('最初');
        await ctx.act(() => {
          ctx.handle().applyState({
            sort: [{ columnKey: 'qty', direction: 'desc' }],
            filters: { columnFilters: { name: { kind: 'text', value: 'a' } } },
          } as never);
        });
        ctx.snapshot('要約のチップ');
        await press(ctx, 'beta の詳細を開く');
        ctx.snapshot('開いた');
        await press(ctx, '一覧', 400);
        ctx.snapshot('戻った');
      },
    });
  });
});