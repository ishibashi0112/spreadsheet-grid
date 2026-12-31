// 追加(2.5.0 / ポップアップの差し替え口の 3 回目): 列の自前のフィルター画面(filterType: 'custom' の列の renderFilter /
//   filterValueFormatter / collectFilterOptions)を、React 版と Solid 版で同じ操作に動かして、DOM(本体とポップアップ)と通知が
//   同じかを見ます。React 版の結合テストは packages/react/src/SpreadsheetGrid.customFilterView.integration.test.tsx。
import { beforeAll, describe, it } from 'vitest';
import { For } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { fireEvent } from '@solidjs/testing-library';
import { createElement, type ReactNode } from 'react';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import type { GridFilterContext } from '@ishibashi0112/spreadsheet-grid-core';
import { expectParity, type Framework, type ParityContext } from './harness';

type Row = { id: number; status: string; price: number };
type ReactFilterContext = GridFilterContext<{ node: ReactNode; style: Record<string, unknown> }>;
type SolidFilterContext = GridFilterContext<{ node: JSX.Element; style: Record<string, unknown> }>;

const rows: Row[] = [
  { id: 1, status: '受付', price: 100 },
  { id: 2, status: '作業中', price: 200 },
  { id: 3, status: '完了', price: 300 },
  { id: 4, status: '受付', price: 400 },
];

beforeAll(async () => {
  installJsdomLayoutStubs({ width: 800, height: 400 });
  const reactLite = (await import(/* @vite-ignore */ new URL('../../../react/src/lite.ts', import.meta.url).pathname)) as {
    preloadGridPopups: () => Promise<void>;
  };
  await reactLite.preloadGridPopups();
  const solidLite = (await import('../index')) as { preloadGridPopups: () => Promise<void> };
  await solidLite.preloadGridPopups();
});

const selectedOf = (value: unknown): string[] => (value as string[] | undefined) ?? [];
const toggle = (ctx: Pick<GridFilterContext, 'value' | 'apply' | 'clear'>, value: string) => {
  const selected = selectedOf(ctx.value);
  const next = selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value];
  if (next.length === 0) {
    ctx.clear();
  } else {
    ctx.apply(next);
  }
};
const minOf = (draft: unknown): number => (draft as { min: number } | undefined)?.min ?? 0;

const reactChips = (ctx: ReactFilterContext): ReactNode =>
  createElement(
    'div',
    { className: 'my-chips', 'data-status': ctx.options?.status ?? 'none', 'aria-label': ctx.texts.title },
    ...(ctx.options?.items ?? []).map((option) =>
      createElement(
        'button',
        {
          key: option.value,
          type: 'button',
          className: 'my-chip',
          'aria-pressed': selectedOf(ctx.value).includes(option.value) ? 'true' : 'false',
          onClick: () => toggle(ctx, option.value),
        },
        option.label,
      ),
    ),
    createElement('button', { type: 'button', className: 'my-close', onClick: ctx.close }, ctx.texts.close),
  );
const solidChips = (ctx: SolidFilterContext): JSX.Element => (
  <div class="my-chips" data-status={ctx.options?.status ?? 'none'} aria-label={ctx.texts.title}>
    <For each={ctx.options?.items ?? []}>
      {(option) => (
        <button
          type="button"
          class="my-chip"
          aria-pressed={selectedOf(ctx.value).includes(option.value) ? 'true' : 'false'}
          onClick={() => toggle(ctx, option.value)}
        >
          {option.label}
        </button>
      )}
    </For>
    <button type="button" class="my-close" onClick={() => ctx.close()}>
      {ctx.texts.close}
    </button>
  </div>
);
const reactRange = (ctx: ReactFilterContext): ReactNode =>
  createElement(
    'div',
    { className: 'my-range', 'data-column': ctx.columnKey, 'data-title': ctx.title },
    createElement('span', { className: 'my-draft' }, String(minOf(ctx.draft))),
    createElement('input', { className: 'my-input', 'aria-label': '下限' }),
    createElement('button', { type: 'button', className: 'my-set', onClick: () => ctx.setDraft({ min: 300 }) }, '300'),
    ctx.footer,
  );
const solidRange = (ctx: SolidFilterContext): JSX.Element => (
  <div class="my-range" data-column={ctx.columnKey} data-title={ctx.title}>
    <span class="my-draft">{String(minOf(ctx.draft))}</span>
    <input class="my-input" aria-label="下限" />
    <button type="button" class="my-set" onClick={() => ctx.setDraft({ min: 300 })}>
      300
    </button>
    {ctx.footer}
  </div>
);

const readValue = (filterValue: unknown) => (filterValue as { value: unknown }).value;
const columnsOf = (framework: Framework) => [
  {
    key: 'status',
    title: '状態',
    width: 140,
    filterType: 'custom',
    collectFilterOptions: true,
    filterFn: (row: Row, filterValue: unknown) => selectedOf(readValue(filterValue)).includes(row.status),
    filterValueFormatter: (value: unknown) => selectedOf(value).join('・'),
    renderFilter: framework === 'react' ? reactChips : solidChips,
  },
  {
    key: 'price',
    title: '金額',
    width: 120,
    filterType: 'custom',
    filterFn: (row: Row, filterValue: unknown) => row.price >= minOf(readValue(filterValue)),
    renderFilter: framework === 'react' ? reactRange : solidRange,
  },
  // undefined を返す = 今の文字の入力欄。
  { key: 'id', title: '番号', width: 80, filterType: 'custom', renderFilter: () => undefined },
];

const panel = () => document.querySelector<HTMLElement>('.ssg-filter-popover');
const open = (ctx: ParityContext, key: string) =>
  ctx.act(() => {
    const button = document.querySelector<HTMLElement>(`[data-ssg-header-filter-key="${key}"] button`)!;
    fireEvent.pointerDown(button, { button: 0 });
    fireEvent.click(button);
  }, 60);
const click = (ctx: ParityContext, selector: string, index = 0) =>
  ctx.act(() => {
    panel()!.querySelectorAll<HTMLElement>(selector)[index]!.click();
  }, 30);
const press = (ctx: ParityContext, selector: string) =>
  ctx.act(() => {
    const button = panel()!.querySelector(selector)!;
    fireEvent.pointerDown(button, { button: 0 });
    fireEvent.click(button);
  }, 30);
const focused = () => (document.activeElement as HTMLElement | null)?.className ?? null;

const base = (framework: Framework) => ({
  rows,
  columns: columnsOf(framework),
  rowKeyGetter: (row: Row) => row.id,
  rowHeight: 30,
  height: 320,
  headerFilters: true,
  showFilterChipBar: true,
});

describe('React 版と Solid 版の比較: 列の自前のフィルター画面', () => {
  it('すぐ効かせる画面: 候補・押して絞り込む・チップと見出しの欄の文字・閉じた後のフォーカス', async () => {
    await expectParity({
      features: ['filtering', 'headerFilters', 'toolPanel'],
      watch: ['onFiltersChange'],
      props: base,
      steps: async (ctx) => {
        await open(ctx, 'status');
        ctx.snapshot('開いた');
        ctx.log('開いたときのフォーカス', focused());
        await click(ctx, '.my-chip', 0);
        ctx.snapshot('1 つ選んだ');
        await click(ctx, '.my-chip', 1);
        ctx.snapshot('2 つ選んだ');
        await click(ctx, '.my-chip', 1);
        await click(ctx, '.my-chip', 0);
        ctx.snapshot('すべて外した');
        await click(ctx, '.my-close');
        ctx.snapshot('閉じた');
      },
    });
  });

  it('打ちかけ: 適用・クリア・入力欄の Enter・Escape・undefined を返した列', async () => {
    await expectParity({
      features: ['filtering', 'headerFilters', 'toolPanel'],
      watch: ['onFiltersChange'],
      props: base,
      steps: async (ctx) => {
        await open(ctx, 'price');
        ctx.snapshot('開いた');
        ctx.log('開いたときのフォーカス', focused());
        await click(ctx, '.my-set');
        ctx.snapshot('打ちかけ');
        await press(ctx, '.ssg-filter-btn-primary');
        ctx.snapshot('適用');
        await open(ctx, 'price');
        ctx.snapshot('開き直した');
        await press(ctx, '.ssg-filter-btn-secondary');
        ctx.snapshot('クリア');
        await open(ctx, 'price');
        await click(ctx, '.my-set');
        await ctx.act(() => {
          fireEvent.keyDown(panel()!.querySelector('.my-input')!, { key: 'Enter', isComposing: true });
        });
        ctx.snapshot('変換中の Enter');
        await ctx.act(() => {
          fireEvent.keyDown(panel()!.querySelector('.my-input')!, { key: 'Enter' });
        });
        ctx.snapshot('Enter');
        // 候補の一覧を開いている入力欄(combobox)の Escape は一覧のもの(画面は閉じない)。
        await ctx.act(() => {
          const input = panel()!.querySelector('.my-input')!;
          input.setAttribute('aria-expanded', 'true');
          fireEvent.keyDown(input, { key: 'Escape' });
          input.removeAttribute('aria-expanded');
        }, 30);
        ctx.snapshot('一覧を開いている間の Escape');
        await ctx.act(() => {
          fireEvent.keyDown(panel()!.querySelector('.my-input')!, { key: 'Escape' });
        }, 30);
        ctx.snapshot('Escape');
        await open(ctx, 'id');
        ctx.snapshot('今の文字の入力欄');
      },
    });
  });

  it('getFilterOptions から候補を取る(取っている間・失敗・再試行)', async () => {
    let fail = true;
    await expectParity({
      features: ['filtering', 'headerFilters', 'toolPanel'],
      watch: ['onFiltersChange'],
      props: (framework) => {
        fail = true;
        return {
          ...base(framework),
          columns: columnsOf(framework).map((column) =>
            column.key === 'status'
              ? {
                  ...column,
                  renderFilter:
                    framework === 'react'
                      ? (ctx: ReactFilterContext) =>
                          createElement(
                            'div',
                            null,
                            createElement('button', { type: 'button', className: 'my-retry', onClick: () => ctx.options?.retry() }, '再試行'),
                            reactChips(ctx),
                          )
                      : (ctx: SolidFilterContext) => (
                          <div>
                            <button type="button" class="my-retry" onClick={() => ctx.options?.retry()}>
                              再試行
                            </button>
                            {solidChips(ctx)}
                          </div>
                        ),
                }
              : column,
          ),
          getFilterOptions: async () => {
            await new Promise((resolve) => setTimeout(resolve, 5));
            if (fail) {
              throw new Error('失敗');
            }
            return { options: [{ value: '受付', label: 'うけつけ' }], truncated: true };
          },
        };
      },
      steps: async (ctx) => {
        await open(ctx, 'status');
        ctx.snapshot('失敗した');
        fail = false;
        await click(ctx, '.my-retry');
        ctx.snapshot('取り直した');
      },
    });
  });
});