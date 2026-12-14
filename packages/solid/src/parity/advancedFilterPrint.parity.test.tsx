// 追加(1.21.0 / 詳細フィルターと印刷): React 版(`/lite` に同じ機能を差し込んだもの)と Solid 版の詳細フィルター
//   (enableAdvancedFilter)と印刷(print() / printShortcut)を同じ操作で動かして、DOM と通知とハンドルの結果が同じかを見る。
//   - ツールパネルの「フィルター」のタブの組み立ての画面(条件・まとまり・下書き・「適用」・「元に戻す」・「すべて消す」)、
//     openAdvancedFilter() のフォーカス、「を含まない」、選ぶ条件の候補、列フィルターとの「かつ」、タブの件数、
//     パネルの「すべてクリア」(列フィルターだけ)とチップのバーの「すべてクリア」(詳細フィルターも)、チップ「詳細」、
//     下部バーの要約、外から変わったときに下書きを捨てること。
//   - print() の印刷用のページ(要約の「詳細: …」)と printShortcut の Ctrl+P(jsdom の枠の window.print を差し替えて数える)。
import { afterAll, beforeAll, describe, it } from 'vitest';
import { fireEvent } from '@solidjs/testing-library';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import { PRINT_FRAME_CLASS } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/printController';
import { expectParity, type ParityContext } from './harness';

type Row = { id: number; name: string; area: string; amount: number };

const columns = [
  { key: 'name', title: '名前', width: 120, filterType: 'text' },
  { key: 'area', title: '地域', width: 100, filterType: 'set' },
  { key: 'amount', title: '金額', width: 100, filterType: 'number', editor: { type: 'number' } },
];

const makeRows = (): Row[] => [
  { id: 1, name: '佐藤', area: '東京', amount: 100 },
  { id: 2, name: '鈴木', area: '大阪', amount: 300 },
  { id: 3, name: '高橋', area: '東京', amount: 500 },
  { id: 4, name: '田中', area: '福岡', amount: 50 },
];

const tokyoOrBig = {
  join: 'or',
  items: [
    { columnKey: 'area', filter: { kind: 'set', values: ['東京'] } },
    { columnKey: 'amount', filter: { kind: 'number', raw: '>=300', parsed: { mode: 'comparison', operator: '>=', value: 300 } } },
  ],
};

// jsdom の枠の window.print は「実装されていない」ので、枠の window を読んだときに print を差し替えて数える。
let printCount = 0;
let restoreContentWindow: () => void = () => {};

beforeAll(async () => {
  installJsdomLayoutStubs({ width: 800, height: 400 });
  // React 版はツールパネルと組み立ての画面を遅れて読み込むので、先に読んでおく(開いた直後に同じ DOM を比べるため)。
  const reactLite = (await import(/* @vite-ignore */ new URL('../../../react/src/lite.ts', import.meta.url).pathname)) as {
    preloadGridPopups: () => Promise<void>;
  };
  await reactLite.preloadGridPopups();
  const descriptor = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow')!;
  Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
    configurable: true,
    get(this: HTMLIFrameElement) {
      const win = descriptor.get!.call(this) as Window | null;
      if (win) {
        win.print = () => {
          printCount += 1;
        };
        win.focus = () => {};
      }
      return win;
    },
  });
  restoreContentWindow = () => Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', descriptor);
});

afterAll(() => {
  restoreContentWindow();
});

const call = (ctx: ParityContext, name: string, ...args: unknown[]) =>
  (ctx.handle()[name] as unknown as (...a: unknown[]) => unknown)(...args);

const shown = (ctx: ParityContext) => (call(ctx, 'getRowCounts') as { shown: number }).shown;
const filters = (ctx: ParityContext) => (call(ctx, 'getState') as { filters: unknown }).filters;

const panel = () => document.querySelector<HTMLElement>('.ssg-toolpanel');
const section = () => document.querySelector<HTMLElement>('.ssg-advanced-filter');
const inSection = <E extends Element = HTMLElement>(ctx: ParityContext, selector: string, index = 0): E => {
  const element = section()?.querySelectorAll<E>(selector)[index];
  if (!element) {
    throw new Error(`[${ctx.framework}] 組み立ての画面に ${selector}(${index})がありません`);
  }
  return element;
};
const buttonIn = (ctx: ParityContext, root: ParentNode | null | undefined, label: string, index = 0): HTMLButtonElement => {
  const button = Array.from(root?.querySelectorAll<HTMLButtonElement>('button') ?? []).filter(
    (element) => element.textContent === label || element.getAttribute('aria-label') === label,
  )[index];
  if (!button) {
    throw new Error(`[${ctx.framework}] ボタン「${label}」(${index})がありません`);
  }
  return button;
};

const click = async (ctx: ParityContext, element: Element) => {
  await ctx.act(() => {
    fireEvent.click(element, { detail: 1 });
  });
};
const typeInto = async (ctx: ParityContext, input: HTMLInputElement, value: string) => {
  await ctx.act(() => {
    fireEvent.input(input, { target: { value } });
  });
};
const choose = async (ctx: ParityContext, select: HTMLSelectElement, value: string) => {
  await ctx.act(() => {
    fireEvent.change(select, { target: { value } });
  });
};

const describeFocus = () => {
  const active = document.activeElement;
  return active && active !== document.body
    ? `${active.tagName.toLowerCase()}.${Array.from(active.classList).sort().join('.')} ${JSON.stringify(active.textContent?.slice(0, 16) ?? '')}`
    : 'なし';
};

// 組み立ての画面の今の様子(下書きの状態・行の数・値・押せるボタン)。
const describeSection = () => {
  const root = section();
  if (!root) {
    return 'なし';
  }
  return {
    state: root.querySelector('[role="status"]')?.textContent ?? null,
    dirty: root.querySelector('[data-ssg-dirty]') !== null,
    rows: root.querySelectorAll('[data-ssg-advanced-filter-row]').length,
    groups: root.querySelectorAll('.ssg-advanced-filter-group').length,
    values: Array.from(root.querySelectorAll<HTMLInputElement>('input')).map((input) => input.value),
    selects: Array.from(root.querySelectorAll<HTMLSelectElement>('select')).map(
      (select) => `${select.getAttribute('aria-label')}=${select.value}`,
    ),
    disabled: Array.from(root.querySelectorAll<HTMLButtonElement>('.ssg-advanced-filter-foot button')).map(
      (button) => `${button.textContent}:${button.disabled}`,
    ),
  };
};

const baseProps = (extra: Record<string, unknown> = {}) => () => ({
  rows: makeRows(),
  columns,
  rowKeyGetter: (row: Row) => row.id,
  height: 300,
  animateRows: false,
  enableAdvancedFilter: true,
  ...extra,
});

describe('詳細フィルター(enableAdvancedFilter)', () => {
  it('組み立ての画面・広いパネル・下書き・元に戻す・適用・「を含まない」・まとまり・すべて消す', async () => {
    await expectParity({
      features: ['filtering', 'toolPanel', 'advancedFilter'],
      watch: ['onFiltersChange'],
      props: baseProps(),
      steps: async (ctx) => {
        await ctx.act(() => {
          call(ctx, 'openFilterManager');
        });
        ctx.log('パネルの幅', panel()?.style.width ?? null);
        ctx.snapshot('openFilterManager');
        await ctx.act(() => {
          call(ctx, 'closeFilterManager');
        });
        // 開き直すのは openAdvancedFilter()。条件が無いときは「+ 条件」へフォーカス。
        await ctx.act(() => {
          call(ctx, 'openAdvancedFilter');
        }, 60);
        ctx.log('openAdvancedFilter のフォーカス', describeFocus());
        await click(ctx, buttonIn(ctx, section(), '+ 条件'));
        ctx.log('条件を足した', describeSection());
        await typeInto(ctx, inSection<HTMLInputElement>(ctx, 'input[aria-label="値"]'), '佐');
        ctx.log('値を入れた(下書き)', { section: describeSection(), shown: shown(ctx) });
        ctx.snapshot('下書き');
        await click(ctx, buttonIn(ctx, section(), '元に戻す'));
        ctx.log('元に戻した', describeSection());

        // 「を含まない」は詳細フィルターだけの条件(否定の条件として保存する)。
        await click(ctx, buttonIn(ctx, section(), '+ 条件'));
        const operator = inSection<HTMLSelectElement>(ctx, 'select[aria-label="条件"]');
        ctx.log(
          '条件の候補',
          Array.from(operator.options).map((option) => `${option.value}:${option.textContent}`),
        );
        await choose(ctx, operator, 'notContains');
        await typeInto(ctx, inSection<HTMLInputElement>(ctx, 'input[aria-label="値"]'), '藤');
        await click(ctx, inSection(ctx, '.ssg-advanced-filter-apply'));
        ctx.log('適用した', { shown: shown(ctx), filters: filters(ctx), section: describeSection() });
        ctx.snapshot('適用した');

        // まとまりを足し、中の条件を「または」で 2 つにする。
        await click(ctx, buttonIn(ctx, section(), '+ まとまり'));
        const group = section()?.querySelector('.ssg-advanced-filter-group');
        await choose(ctx, inSection<HTMLSelectElement>(ctx, '.ssg-advanced-filter-group select[aria-label="列"]'), 'amount');
        await choose(ctx, inSection<HTMLSelectElement>(ctx, '.ssg-advanced-filter-group .ssg-advanced-filter-join-select'), 'or');
        await click(ctx, buttonIn(ctx, group, '+ 条件'));
        ctx.log('まとまり', describeSection());
        const groupOperators = section()!.querySelectorAll<HTMLSelectElement>('.ssg-advanced-filter-group select[aria-label="条件"]');
        ctx.log(
          '数の条件の候補',
          Array.from(groupOperators[0]?.options ?? []).map((option) => option.value),
        );
        await choose(ctx, groupOperators[0]!, 'between');
        const groupInputs = () => section()!.querySelectorAll<HTMLInputElement>('.ssg-advanced-filter-group input');
        await typeInto(ctx, groupInputs()[0]!, '200');
        await typeInto(ctx, groupInputs()[1]!, '600');
        ctx.snapshot('まとまりの下書き');
        await click(ctx, inSection(ctx, '.ssg-advanced-filter-apply'));
        ctx.log('まとまりを適用した', { shown: shown(ctx), filters: filters(ctx), section: describeSection() });
        // まとまりを消し、「すべて消す」で空に(下書き)。適用すると詳細フィルターが外れる。
        await click(ctx, buttonIn(ctx, section(), 'このまとまりを消す'));
        ctx.log('まとまりを消した', describeSection());
        await click(ctx, inSection(ctx, '.ssg-advanced-filter-clear'));
        ctx.log('すべて消した', describeSection());
        await click(ctx, inSection(ctx, '.ssg-advanced-filter-apply'));
        ctx.log('空で適用した', { shown: shown(ctx), filters: filters(ctx), section: describeSection() });
        ctx.snapshot('最後');
      },
    });
  }, 30000);

  it('選ぶ条件(set)の候補・列フィルターとの「かつ」・タブの件数・パネルの「すべてクリア」・下部バーの要約', async () => {
    await expectParity({
      features: ['filtering', 'toolPanel', 'advancedFilter'],
      watch: ['onFiltersChange'],
      props: baseProps(),
      steps: async (ctx) => {
        await ctx.act(() => {
          call(ctx, 'openAdvancedFilter');
        }, 60);
        await click(ctx, buttonIn(ctx, section(), '+ 条件'));
        await choose(ctx, inSection<HTMLSelectElement>(ctx, 'select[aria-label="列"]'), 'area');
        const choices = () => Array.from(section()!.querySelectorAll<HTMLButtonElement>('.ssg-advanced-filter-choice'));
        ctx.log('候補', choices().map((button) => button.textContent));
        await click(ctx, choices()[2]!);
        ctx.log('押した候補', choices().map((button) => button.getAttribute('aria-pressed')));
        await click(ctx, inSection(ctx, '.ssg-advanced-filter-apply'));
        ctx.log('福岡で適用', { shown: shown(ctx), filters: filters(ctx) });
        await ctx.act(() => {
          call(ctx, 'closeFilterManager');
        });

        // 列フィルターと「かつ」で効く。
        await ctx.act(() => {
          call(ctx, 'applyState', {
            filters: { columnFilters: { name: { kind: 'text', value: '高' } }, advancedFilter: tokyoOrBig },
          });
        });
        ctx.log('列フィルターと一緒', { shown: shown(ctx), filters: filters(ctx) });
        const summary = ctx.container.querySelector('[data-ssg-tooltip="フィルター管理パネルを開閉"]');
        ctx.log('下部バーの要約', summary?.textContent ?? null);
        ctx.snapshot('列フィルターと一緒');
        await ctx.act(() => {
          call(ctx, 'openFilterManager');
        });
        const filterTab = Array.from(panel()?.querySelectorAll('[role="tab"]') ?? []).find((tab) =>
          tab.textContent?.startsWith('フィルター'),
        );
        ctx.log('タブ', filterTab?.textContent ?? null);
        ctx.log('ほかの条件の案内', section()?.querySelector('.ssg-advanced-filter-info')?.textContent ?? null);
        ctx.log('組み立ての画面', describeSection());
        ctx.snapshot('パネル');
        // パネルの「すべてクリア」は列フィルターだけを外す。
        await click(ctx, buttonIn(ctx, panel(), 'すべてクリア'));
        ctx.log('パネルのすべてクリア', { shown: shown(ctx), filters: filters(ctx) });
        ctx.log('タブ(後)', filterTab?.isConnected ? filterTab.textContent : null);
        ctx.snapshot('パネルのすべてクリアの後');
      },
    });
  }, 30000);

  it('チップ「詳細」(要約・押すと編集・× で外す)・チップのバーの「すべてクリア」は詳細フィルターも外す', async () => {
    await expectParity({
      features: ['filtering', 'toolPanel', 'advancedFilter'],
      watch: ['onFiltersChange'],
      props: baseProps({ showFilterChipBar: true }),
      steps: async (ctx) => {
        ctx.log('最初のバー', ctx.container.querySelector('.ssg-filter-chip-bar') !== null);
        await ctx.act(() => {
          call(ctx, 'applyState', { filters: { advancedFilter: tokyoOrBig } });
        });
        const chip = () => ctx.container.querySelector<HTMLElement>('.ssg-filter-chip--advanced');
        const label = () => chip()?.querySelector<HTMLButtonElement>('.ssg-filter-chip-label') ?? null;
        ctx.log('チップ', {
          text: label()?.textContent ?? null,
          tooltip: label()?.getAttribute('data-ssg-tooltip') ?? label()?.title ?? null,
          aria: label()?.getAttribute('aria-label') ?? null,
        });
        ctx.snapshot('チップ「詳細」');
        await click(ctx, label()!);
        await ctx.act(() => {}, 60);
        ctx.log('チップを押した', { open: section() !== null, focus: describeFocus() });
        ctx.snapshot('チップを押した');
        await ctx.act(() => {
          call(ctx, 'closeFilterManager');
        });
        await click(ctx, buttonIn(ctx, chip(), '詳細フィルターを外す'));
        ctx.log('× で外した', {
          shown: shown(ctx),
          filters: filters(ctx),
          bar: ctx.container.querySelector('.ssg-filter-chip-bar') !== null,
        });
        await ctx.act(() => {
          call(ctx, 'applyState', {
            filters: { columnFilters: { name: { kind: 'text', value: '高' } }, advancedFilter: tokyoOrBig },
          });
        });
        ctx.log('チップの数', ctx.container.querySelectorAll('.ssg-filter-chip').length);
        ctx.snapshot('チップ 2 つ');
        await click(ctx, buttonIn(ctx, ctx.container.querySelector('.ssg-filter-chip-bar'), 'すべてクリア'));
        ctx.log('バーのすべてクリア', { shown: shown(ctx), filters: filters(ctx) });
        ctx.snapshot('最後');
      },
    });
  }, 30000);

  it('下書きはパネルを閉じても残り、適用中の条件が外から変わったら捨てる', async () => {
    await expectParity({
      features: ['filtering', 'toolPanel', 'advancedFilter'],
      props: baseProps(),
      steps: async (ctx) => {
        await ctx.act(() => {
          call(ctx, 'openAdvancedFilter');
        }, 60);
        await click(ctx, buttonIn(ctx, section(), '+ 条件'));
        await typeInto(ctx, inSection<HTMLInputElement>(ctx, 'input[aria-label="値"]'), '鈴');
        await ctx.act(() => {
          call(ctx, 'closeFilterManager');
        });
        await ctx.act(() => {
          call(ctx, 'openFilterManager');
        });
        ctx.log('開き直した', describeSection());
        await ctx.act(() => {
          call(ctx, 'applyState', { filters: { advancedFilter: tokyoOrBig } });
        });
        ctx.log('外から変えた', describeSection());
        ctx.snapshot('外から変えた');
        // 適用中の条件があるときの openAdvancedFilter() は最初の欄へフォーカス。
        await ctx.act(() => {
          call(ctx, 'closeFilterManager');
        });
        await ctx.act(() => {
          call(ctx, 'openAdvancedFilter');
        }, 60);
        ctx.log('条件があるときのフォーカス', describeFocus());
      },
    });
  }, 30000);

  it('見直しの直し(段 5): 隠した列・空のセルの候補・条件のまとまりの名前・読めない値・適用の後のフォーカス', async () => {
    await expectParity({
      features: ['filtering', 'toolPanel', 'advancedFilter'],
      props: baseProps({
        rows: [...makeRows(), { id: 5, name: '伊藤', area: '', amount: 10 }],
        columns: columns.map((column) => (column.key === 'name' ? { ...column, visible: false } : column)),
        localeText: { blank: '(なし)' },
      }),
      steps: async (ctx) => {
        await ctx.act(() => {
          call(ctx, 'applyState', {
            filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'name', filter: { kind: 'text', value: '藤' } }] } },
          });
        });
        await ctx.act(() => {
          call(ctx, 'openAdvancedFilter');
        }, 60);
        const columnOptions = () =>
          Array.from(section()?.querySelectorAll<HTMLSelectElement>('select[aria-label="列"]') ?? []).map((select) =>
            Array.from(select.options, (option) => option.value),
          );
        await click(ctx, buttonIn(ctx, section(), '+ 条件'));
        ctx.log('列の候補', columnOptions());
        ctx.log(
          'まとまりの名前',
          Array.from(section()?.querySelectorAll('[role="group"]') ?? [], (group) => group.getAttribute('aria-label')),
        );
        await choose(ctx, inSection<HTMLSelectElement>(ctx, 'select[aria-label="列"]', 1), 'area');
        ctx.log(
          '空のセルの候補',
          Array.from(section()?.querySelectorAll('.ssg-advanced-filter-choice') ?? [], (button) => button.textContent),
        );
        await choose(ctx, inSection<HTMLSelectElement>(ctx, 'select[aria-label="列"]', 1), 'amount');
        await typeInto(ctx, inSection<HTMLInputElement>(ctx, 'input[aria-label="値"]', 1), 'abc');
        ctx.log(
          '読めない値',
          Array.from(section()?.querySelectorAll('[aria-invalid="true"]') ?? [], (element) => element.getAttribute('aria-label')),
        );
        ctx.snapshot('読めない値');
        await typeInto(ctx, inSection<HTMLInputElement>(ctx, 'input[aria-label="値"]', 1), '>=100');
        const apply = inSection<HTMLButtonElement>(ctx, '.ssg-advanced-filter-apply');
        apply.focus();
        await click(ctx, apply);
        await ctx.act(() => {}, 60);
        ctx.log('適用の後', { shown: shown(ctx), focus: describeFocus() });
      },
    });
  }, 30000);

  it('点検の直し(段 6c): 値の欄の Enter・足した行と消した行の隣へのフォーカス・候補の後の ×・説明・下書きが捨てられた後', async () => {
    await expectParity({
      features: ['filtering', 'toolPanel', 'advancedFilter'],
      props: baseProps(),
      steps: async (ctx) => {
        await ctx.act(() => {
          call(ctx, 'openAdvancedFilter');
        }, 60);
        const rootAdd = () =>
          inSection<HTMLButtonElement>(ctx, '.ssg-advanced-filter-add:not(.ssg-advanced-filter-add--group) .ssg-advanced-filter-add-button');
        await click(ctx, rootAdd());
        await ctx.act(() => {}, 30);
        ctx.log('+ 条件の後', describeFocus());
        await click(ctx, buttonIn(ctx, section(), '+ まとまり'));
        await ctx.act(() => {}, 30);
        ctx.log('+ まとまりの後', {
          focus: describeFocus(),
          inGroup: section()?.querySelector('.ssg-advanced-filter-group')?.contains(document.activeElement) ?? false,
        });
        // 選ぶ条件の行の順(候補 → ×)。
        await choose(ctx, inSection<HTMLSelectElement>(ctx, 'select[aria-label="列"]', 0), 'area');
        ctx.log(
          '選ぶ条件の行の順',
          Array.from(inSection(ctx, '[data-ssg-advanced-filter-row]').children, (child) => child.className),
        );
        // × → 隣の行へ。
        await click(ctx, buttonIn(ctx, section(), 'この条件を消す', 0));
        await ctx.act(() => {}, 30);
        ctx.log('× の後', describeFocus());
        // 値の欄の Enter(変換中は適用しない)。
        const value = () => inSection<HTMLInputElement>(ctx, 'input[aria-label="値"]');
        await typeInto(ctx, value(), '佐');
        value().focus();
        ctx.log('説明', document.getElementById(value().getAttribute('aria-describedby') ?? '')?.textContent ?? null);
        await ctx.act(() => {
          fireEvent.keyDown(value(), { key: 'Enter', keyCode: 229, isComposing: true });
        });
        ctx.log('変換中の Enter', shown(ctx));
        await ctx.act(() => {
          fireEvent.keyDown(value(), { key: 'Enter' });
        }, 30);
        ctx.log('Enter の後', { shown: shown(ctx), focus: describeFocus(), onValue: document.activeElement === value() });
        // 読めない値の欄の Enter は何もしない。
        await choose(ctx, inSection<HTMLSelectElement>(ctx, 'select[aria-label="列"]', 0), 'amount');
        await typeInto(ctx, value(), 'abc');
        await ctx.act(() => {
          fireEvent.keyDown(value(), { key: 'Enter' });
        }, 30);
        ctx.log('読めない値の Enter の後', {
          shown: shown(ctx),
          invalid: value().getAttribute('aria-invalid'),
          state: (filters(ctx) as { advancedFilter?: unknown }).advancedFilter,
        });
        // 開いたまま外で外す → フォーカスは画面の中に残る。
        await ctx.act(() => {
          call(ctx, 'applyState', { filters: { advancedFilter: null } });
        }, 30);
        ctx.log('外で外した後', { shown: shown(ctx), inSection: section()?.contains(document.activeElement) ?? false });
        ctx.snapshot('最後');
      },
    });
  }, 30000);

  it('enableAdvancedFilter が無い表は組み立ての画面を出さず、openAdvancedFilter() は何もしない', async () => {
    await expectParity({
      features: ['filtering', 'toolPanel', 'advancedFilter'],
      props: baseProps({ enableAdvancedFilter: false }),
      steps: async (ctx) => {
        await ctx.act(() => {
          call(ctx, 'openFilterManager');
        });
        ctx.log('組み立ての画面', section() !== null);
        ctx.log('パネルの幅', panel()?.style.width ?? null);
        await ctx.act(() => {
          call(ctx, 'closeFilterManager');
          call(ctx, 'openAdvancedFilter');
        });
        ctx.log('openAdvancedFilter', panel() !== null && !panel()!.hidden);
        // 状態に詳細フィルターが入っていても、効かない表では行を絞らない。
        await ctx.act(() => {
          call(ctx, 'applyState', { filters: { advancedFilter: tokyoOrBig } });
        });
        ctx.log('効かない表の詳細フィルター', { shown: shown(ctx) });
        ctx.snapshot('最後');
      },
    });
  }, 30000);
});

describe('印刷(print() / printShortcut)', () => {
  const frames = () => Array.from(document.querySelectorAll<HTMLIFrameElement>(`iframe.${PRINT_FRAME_CLASS}`));
  // 印刷用のページの中身(印刷した時刻は比べない)。
  const describeFrame = () => {
    const frame = frames()[0];
    const doc = frame?.contentDocument;
    if (!doc) {
      return 'なし';
    }
    return {
      title: doc.querySelector('.ssg-print-title')?.textContent ?? null,
      summary: (doc.querySelector('.ssg-print-summary')?.textContent ?? '').replace(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/, '<時刻>'),
      head: Array.from(doc.querySelectorAll('thead th'), (th) => th.textContent),
      body: Array.from(doc.querySelectorAll('tbody tr'), (tr) => Array.from(tr.children, (cell) => cell.textContent).join('|')),
    };
  };
  const removeFrames = () => {
    for (const frame of frames()) {
      frame.remove();
    }
  };

  it('print() の印刷用のページ(要約の「詳細: …」)と printShortcut の Ctrl+P', async () => {
    await expectParity({
      features: ['filtering', 'toolPanel', 'advancedFilter', 'print'],
      props: baseProps({ printShortcut: true }),
      steps: async (ctx) => {
        printCount = 0;
        await ctx.act(() => {
          call(ctx, 'applyState', {
            filters: { columnFilters: { name: { kind: 'text', value: '高' } }, advancedFilter: tokyoOrBig },
          });
        });
        let result: unknown = null;
        await ctx.act(async () => {
          result = await (call(ctx, 'print', { title: '売上' }) as Promise<unknown>);
        });
        ctx.log('print()', { result, printCount, frame: describeFrame() });
        removeFrames();
        // Ctrl+P はグリッドの中で受けて表を印刷し、ブラウザの印刷を止める。
        await ctx.act(() => {
          call(ctx, 'selectCell', 0, 0);
          call(ctx, 'focus');
        });
        const event = new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true, cancelable: true });
        await ctx.act(() => {
          document.activeElement!.dispatchEvent(event);
        }, 30);
        ctx.log('Ctrl+P', { prevented: event.defaultPrevented, printCount, frame: describeFrame() });
        removeFrames();
        // Shift や Alt を押した Ctrl+P は受けない。
        const shifted = new KeyboardEvent('keydown', { key: 'P', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true });
        await ctx.act(() => {
          document.activeElement!.dispatchEvent(shifted);
        }, 30);
        ctx.log('Ctrl+Shift+P', { prevented: shifted.defaultPrevented, printCount, frames: frames().length });
        removeFrames();
        ctx.snapshot('最後');
      },
    });
  }, 30000);

  it('printShortcut の無い表は Ctrl+P を素通しする', async () => {
    await expectParity({
      // 変更(段 6c): enableAdvancedFilter はツールパネルの機能も要る(無いと開発時に警告)ので toolPanel も入れます。
      features: ['filtering', 'toolPanel', 'advancedFilter', 'print'],
      props: baseProps(),
      steps: async (ctx) => {
        printCount = 0;
        await ctx.act(() => {
          call(ctx, 'selectCell', 0, 0);
          call(ctx, 'focus');
        });
        const event = new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true, cancelable: true });
        await ctx.act(() => {
          document.activeElement!.dispatchEvent(event);
        }, 30);
        ctx.log('Ctrl+P', { prevented: event.defaultPrevented, printCount, frames: frames().length });
        removeFrames();
      },
    });
  }, 30000);

  it('機能が無い表の enableAdvancedFilter / printShortcut / print()', async () => {
    await expectParity({
      features: ['filtering', 'toolPanel'],
      allowMissingFeatures: ['advancedFilter', 'print'],
      props: baseProps({ printShortcut: true }),
      steps: async (ctx) => {
        printCount = 0;
        await ctx.act(() => {
          call(ctx, 'openFilterManager');
        });
        ctx.log('組み立ての画面', section() !== null);
        await ctx.act(() => {
          call(ctx, 'closeFilterManager');
          call(ctx, 'selectCell', 0, 0);
          call(ctx, 'focus');
        });
        const event = new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true, cancelable: true });
        await ctx.act(() => {
          document.activeElement!.dispatchEvent(event);
        }, 30);
        ctx.log('Ctrl+P', { prevented: event.defaultPrevented, printCount, frames: frames().length });
        let result: unknown = null;
        await ctx.act(async () => {
          result = await (call(ctx, 'print') as Promise<unknown>);
        });
        ctx.log('print()', { result, printCount, frames: frames().length });
        removeFrames();
      },
    });
  }, 30000);
});