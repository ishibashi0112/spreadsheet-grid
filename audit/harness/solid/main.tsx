// 監査用ハーネスの Solid 版: React 版(../main.tsx)と同じシナリオ(?s=<scenario>)・同じ window.__* を Solid 版のグリッドで
//   公開し、同じテスト(../t-*.mjs)を `HARNESS_BASE=http://127.0.0.1:5179/` で回す。計測・データ・列・SSRM のモックは
//   ../shared.ts を React 版と共有する。React 版との違い:
//   - `&strict=1`(React の StrictMode)は無視して普通に描く(Solid に二重の実行は無い)。
//   - `__activity(false)`(React の <Activity> で隠す)は display: none で隠すだけ(Solid に effect を止めて残す仕組みは無い)。
//   - `__renderCount` は部品の関数が動いた回数(Solid は最初の 1 回だけ)。
import { For, Match, Show, Switch, createMemo, createSignal, onCleanup, onSettled, type JSX } from 'solid-js';
import { Portal, render } from '@solidjs/web';
import { localeTextEn, numberFormatter } from '@ishibashi0112/spreadsheet-grid-core';
import {
  SpreadsheetGrid,
  type GridColumn,
  type GridFilterContext,
  type SpreadsheetGridHandle,
  type SpreadsheetGridProps,
  type GridCalendarContext,
  type GridFindBarContext,
  type GridMenuActionItem,
  type GridMenuContext,
  type GridMenuItem,
  type GridNoteEditorContext,
  type GridOptionContext,
} from '@ishibashi0112/spreadsheet-grid-solid';
import * as gridEntry from '@ishibashi0112/spreadsheet-grid-solid';
// 追加(後から読む入口 段 9): 入口が `/lazy` か(preloadGridFeatures を公開するのは /lazy だけ)。
const lazyEntry = 'preloadGridFeatures' in gridEntry;
// 追加(1.14.0): AI エージェントの道具(t-agent-tools が window.__agent から作って呼ぶ)。
import { createGridAgentTools, registerGridAgentTools } from '@ishibashi0112/spreadsheet-grid-solid/ai';
import { findAiGaps } from '@ishibashi0112/spreadsheet-grid-solid/testing';
import '@ishibashi0112/spreadsheet-grid/style.css';
import shadowCss from '@ishibashi0112/spreadsheet-grid/style.css?inline';
import { AI_STATUS_LABELS, HARNESS_COLUMN_GROUPS, afterSetProps, harnessTreeParent, baseColumns as sharedBaseColumns, customEditorBlur, lang, log, makeDataSource, makeRows, mountPoint, n, ownerText, params, scenario, type Row, type PriceRange, wide, withAiColumns, withCustomFilters, withWideColumns } from '../shared';
// Solid 版のグリッドが受ける props の名前。変更(段階 3-3): Solid 版は core の SpreadsheetGridProps をすべて受けるようになった
//   (packages/solid の model/gridTypes.ts の SupportedPropKeys は無くなった)ので、core の型の 1 段目の項目の名前を読む。
import gridTypesSource from '../../../packages/core/src/model/gridTypes.core.ts?raw';

type Props = SpreadsheetGridProps<Row>;

// 追加(2.3.0 / ポップアップの差し替え口の 1 回目。?ps=1。t-popup-slots): React 版(../main.tsx)と同じ形のカレンダーと候補の行。
//   ctx の項目は読んだときの今の値なので、JSX の中で読む。
window.__psCalls = { calendar: 0, option: 0, menu: 0, menuItem: 0, note: 0, find: 0, filter: 0 };
// 追加(2.5.0 / ポップアップの差し替え口の 3 回目。?ps=3。t-popup-slots-3): 利用側が描く列のフィルター画面(React 版の ../main.tsx と
//   同じ形。値は JSX か関数の中で読む)。どの列に何を描くかは shared.ts の withCustomFilters。
const track = (ctx: GridFilterContext) => {
  window.__psCalls.filter += 1;
  window.__psFilterCtx = ctx;
};
const rangeOf = (ctx: GridFilterContext) => (ctx.draft as PriceRange | undefined) ?? { min: 0, max: 9999 };
const harnessFilters = {
  category: (ctx: GridFilterContext): JSX.Element => {
    track(ctx);
    const selected = () => (ctx.value as string[] | undefined) ?? [];
    return (
      <div class="hf hf-chips" style={{ padding: '8px', width: '300px' }}>
        <strong class="hf-title">{ctx.texts.title}</strong>
        <div>
          <For each={ctx.options?.items ?? []}>
            {(option) => (
              <button
                type="button"
                class="hf-chip"
                data-value={option.value}
                aria-pressed={selected().includes(option.value) ? 'true' : 'false'}
                onClick={() => {
                  const next = selected().includes(option.value) ? selected().filter((v) => v !== option.value) : [...selected(), option.value];
                  if (next.length === 0) ctx.clear();
                  else ctx.apply(next);
                }}
              >
                {option.label}
              </button>
            )}
          </For>
        </div>
        <button type="button" class="hf-close" onClick={() => ctx.close()}>
          {ctx.texts.close}
        </button>
      </div>
    );
  },
  price: (ctx: GridFilterContext): JSX.Element => {
    track(ctx);
    return (
      <div class="hf hf-range" style={{ padding: '8px', width: '420px' }}>
        <input class="hf-min" aria-label="下限" value={rangeOf(ctx).min} onInput={(e) => ctx.setDraft({ ...rangeOf(ctx), min: Number(e.currentTarget.value) })} />
        <input class="hf-max" aria-label="上限" value={rangeOf(ctx).max} onInput={(e) => ctx.setDraft({ ...rangeOf(ctx), max: Number(e.currentTarget.value) })} />
        <output class="hf-draft">{`${rangeOf(ctx).min}-${rangeOf(ctx).max}`}</output>
        {ctx.footer}
      </div>
    );
  },
  note: (ctx: GridFilterContext): JSX.Element => {
    track(ctx);
    return (
      <div class="hf hf-tall" style={{ height: '1600px', width: '260px' }}>
        <button type="button" class="hf-top">
          上
        </button>
      </div>
    );
  },
  custom: (ctx: GridFilterContext): JSX.Element => {
    track(ctx);
    return (
      <form
        class="hf hf-form"
        style={{ padding: '8px', width: '260px' }}
        onSubmit={(e) => {
          e.preventDefault();
          log('filterSubmit', ctx.draft);
          ctx.apply();
          ctx.close();
        }}
      >
        <input class="hf-text" aria-label="ことば" value={String(ctx.draft ?? '')} onInput={(e) => ctx.setDraft(e.currentTarget.value)} />
        <Portal mount={document.body}>
          <div class="hf-outside" data-ssg-filter-keep-open="" style={{ position: 'fixed', right: '8px', bottom: '8px', 'z-index': '3000' }}>
            <button type="button" class="hf-pick" onClick={() => ctx.setDraft('3')}>
              外の部品
            </button>
          </div>
        </Portal>
      </form>
    );
  },
  status: (ctx: GridFilterContext): JSX.Element | undefined => {
    track(ctx);
    // 候補がそろったかで中身を替える(本体で読むので、状態が変わったときだけ呼び直される)。
    return ctx.options?.status === 'ready' ? (
      <div class="hf hf-status" style={{ padding: '8px', width: '200px' }}>
        <For each={ctx.options?.items ?? []}>
          {(option) => (
            <button type="button" class="hf-one" data-value={option.value} onClick={() => ctx.apply(option.value)}>
              {option.label}
            </button>
          )}
        </For>
      </div>
    ) : undefined;
  },
  name: (ctx: GridFilterContext): undefined => {
    track(ctx);
    return undefined;
  },
};

const hcGrid = { display: 'grid', 'grid-template-columns': 'repeat(7, 32px)', gap: '2px' } as const;
function HarnessCalendar(props: { ctx: GridCalendarContext }) {
  const ctx = props.ctx;
  const tab = () => (ctx.focusable ? 0 : -1);
  return (
    <div class="hc-cal" data-where={ctx.where} data-view={ctx.view} data-column={ctx.columnKey} style={{ padding: '8px', width: '236px' }}>
      <div style={{ display: 'flex', 'justify-content': 'space-between', 'margin-bottom': '4px' }}>
        <button type="button" tabindex={tab()} class="hc-prev" aria-label={ctx.texts.previous} onClick={() => ctx.navigate(-1)}>
          ‹
        </button>
        <button type="button" tabindex={tab()} class="hc-title" aria-label={ctx.texts.changeView} onClick={() => ctx.drillUp()}>
          {ctx.title}
        </button>
        <button type="button" tabindex={tab()} class="hc-next" aria-label={ctx.texts.next} onClick={() => ctx.navigate(1)}>
          ›
        </button>
      </div>
      <Show
        when={ctx.view === 'days'}
        fallback={
          <div class="hc-grid" style={{ ...hcGrid, 'grid-template-columns': 'repeat(4, 54px)' }}>
            <For each={ctx.view === 'months' ? ctx.months : ctx.years}>
              {(cell) => (
                <button
                  type="button"
                  tabindex={tab()}
                  class="hc-cell"
                  data-value={cell.value}
                  aria-pressed={cell.selected ? 'true' : 'false'}
                  onClick={() => (ctx.view === 'months' ? ctx.chooseMonth(cell.value) : ctx.chooseYear(cell.value))}
                >
                  {cell.label}
                </button>
              )}
            </For>
          </div>
        }
      >
        <div class="hc-grid" style={hcGrid}>
          <For each={ctx.weekdays}>{(weekday) => <span class="hc-dow">{weekday}</span>}</For>
          <For each={ctx.days}>
            {(day) => (
              <button
                type="button"
                tabindex={tab()}
                class={`hc-day${day.inMonth ? '' : ' hc-day--out'}${day.today ? ' hc-day--today' : ''}`}
                data-key={day.key}
                aria-label={day.label}
                aria-pressed={day.selected ? 'true' : 'false'}
                onClick={() => ctx.chooseDay(day.key)}
              >
                {day.day}
              </button>
            )}
          </For>
        </div>
      </Show>
      <div style={{ display: 'flex', gap: '4px', 'margin-top': '4px' }}>
        <button type="button" tabindex={tab()} class="hc-today" onClick={() => ctx.chooseToday()}>
          {ctx.texts.today}
        </button>
        <button type="button" tabindex={tab()} class="hc-clear" onClick={() => ctx.clear()}>
          {ctx.texts.clear}
        </button>
      </div>
    </div>
  );
}
function HarnessOption(props: { ctx: GridOptionContext }) {
  const ctx = props.ctx;
  const label = () => ctx.option.label;
  return (
    <span class="hc-opt" data-list={ctx.list} data-index={ctx.index} data-active={String(ctx.active)} data-selected={String(ctx.selected)} style={{ display: 'flex', 'flex-direction': 'column', 'line-height': '16px' }}>
      <span class="hc-opt-label">
        <Show when={ctx.match?.label} fallback={label()}>
          {(range) => (
            <>
              {label().slice(0, range()[0])}
              <b class="hc-match">{label().slice(range()[0], range()[1])}</b>
              {label().slice(range()[1])}
            </>
          )}
        </Show>
      </span>
      <Show when={ctx.option.description}>{(description) => <small class="hc-opt-sub">{description()}</small>}</Show>
    </span>
  );
}

// 追加(2.4.0 / ポップアップの差し替え口の 2 回目。?ps=2。t-popup-slots-2): React 版(../main.tsx)と同じ形のメニュー・メモの画面・
//   検索バー。ctx の項目は JSX の中で読み、関数は `() => ctx.save()` の形で呼ぶ。
const psTall = params.get('pstall') === '1';
function HarnessMenuAction(props: { item: GridMenuActionItem }) {
  return (
    <button
      type="button"
      class="hm-item"
      role={props.item.checked === undefined ? 'menuitem' : 'menuitemradio'}
      aria-checked={props.item.checked === undefined ? undefined : props.item.checked ? 'true' : 'false'}
      data-name={props.item.name ?? ''}
      data-danger={String(props.item.danger)}
      disabled={props.item.disabled}
      onClick={() => props.item.select()}
      style={{ display: 'flex', width: '100%', 'justify-content': 'space-between', gap: '8px', padding: '4px 8px' }}
    >
      <span class="hm-text">{props.item.label}</span>
      <Show when={props.item.shortcut}>
        <kbd aria-hidden="true">{props.item.shortcut}</kbd>
      </Show>
    </button>
  );
}
function HarnessMenuEntry(props: { item: GridMenuItem }) {
  return (
    <Switch fallback={<div role="separator" class="hm-sep" style={{ height: '1px', background: '#ccc' }} />}>
      <Match when={props.item.kind === 'action' && props.item}>{(item) => <HarnessMenuAction item={item() as GridMenuActionItem} />}</Match>
      <Match when={props.item.kind === 'submenu' && props.item}>
        {(item) => (
          <div role="group" aria-label={item().label} class="hm-sub" data-name={item().name}>
            <For each={item().items}>{(sub) => (sub.kind === 'action' ? <HarnessMenuAction item={sub} /> : null)}</For>
          </div>
        )}
      </Match>
      <Match when={props.item.kind === 'label' && props.item}>{(item) => <div class="hm-label">{item().label}</div>}</Match>
      <Match when={props.item.kind === 'custom' && props.item}>{(item) => <div>{item().content}</div>}</Match>
    </Switch>
  );
}
function HarnessMenu(props: { ctx: GridMenuContext<Row> }) {
  const [grown, setGrown] = createSignal(false);
  return (
    <div class="hm-menu" data-menu={props.ctx.menu} data-column={props.ctx.columnKey ?? ''} data-target={props.ctx.params?.target.type ?? ''} style={{ width: '260px' }}>
      <div class="hm-title">{props.ctx.title}</div>
      <For each={props.ctx.items}>{(item) => <HarnessMenuEntry item={item} />}</For>
      <button type="button" class="hm-grow" onClick={() => setGrown(true)}>
        広げる
      </button>
      <Show when={grown() || psTall}>
        <div class="hm-extra" style={{ height: psTall ? '1200px' : '260px' }} />
      </Show>
    </div>
  );
}
const harnessNote = (ctx: GridNoteEditorContext) => (
  <div class="hn-note" data-row={String(ctx.rowKey)} data-column={ctx.columnKey} data-readonly={String(ctx.readOnly)} data-hasnote={String(ctx.hasNote)} style={{ width: '300px' }}>
    <strong class="hn-title">{`${ctx.texts.title} ${ctx.cellLabel}`}</strong>
    {ctx.input}
    <div>
      <Show when={ctx.hasNote && !ctx.readOnly}>
        <button type="button" class="hn-remove" onClick={() => ctx.remove()}>
          {ctx.texts.delete}
        </button>
      </Show>
      <button type="button" class="hn-cancel" onClick={() => ctx.cancel()}>
        {ctx.texts.close}
      </button>
      <Show when={!ctx.readOnly}>
        <button type="button" class="hn-save" onClick={() => ctx.save()}>
          {ctx.texts.save}
        </button>
      </Show>
    </div>
  </div>
);
const harnessFind = (ctx: GridFindBarContext) => (
  <div class="hf-bar" data-count={ctx.count} data-current={ctx.current ?? ''} data-query={ctx.query} style={{ width: '380px' }}>
    <div style={{ display: 'flex', gap: '4px' }}>
      <Show when={ctx.replace}>
        <button type="button" class="hf-toggle" aria-label={ctx.replace?.texts.toggle} aria-expanded={ctx.replace?.open ? 'true' : 'false'} onClick={() => ctx.replace?.toggle()}>
          ▸
        </button>
      </Show>
      {ctx.input}
      <span class="hf-count">{ctx.countText}</span>
      <button type="button" class="hf-prev" aria-label={ctx.texts.previous} disabled={ctx.count === 0} onClick={() => ctx.prev()}>
        ↑
      </button>
      <button type="button" class="hf-next" aria-label={ctx.texts.next} disabled={ctx.count === 0} onClick={() => ctx.next()}>
        ↓
      </button>
      <button type="button" class="hf-close" aria-label={ctx.texts.close} onClick={() => ctx.close()}>
        ×
      </button>
    </div>
    <Show when={ctx.replace?.open}>
      <div class="hf-replace">
        {ctx.replace?.input}
        <button type="button" class="hf-one" disabled={!ctx.replace?.canReplace} onClick={() => ctx.replace?.replace()}>
          {ctx.replace?.texts.replace}
        </button>
        <button type="button" class="hf-all" disabled={ctx.replace?.running} onClick={() => ctx.replace?.replaceAll()}>
          {ctx.replace?.texts.replaceAll}
        </button>
        <label>
          <input
            type="checkbox"
            class="hf-scope"
            checked={ctx.replace?.scope.enabled}
            onChange={(event) => {
              // グリッドが入れないこと(範囲を選んでいない)があるので、先に戻してから渡す(ガイドの書き方)。
              const wanted = event.currentTarget.checked;
              event.currentTarget.checked = !wanted;
              ctx.replace?.scope.set(wanted);
            }}
          />
          {ctx.replace?.texts.inSelection}
        </label>
        <span class="hf-message">{ctx.replace?.message}</span>
      </div>
    </Show>
  </div>
);
window.__agent = { createGridAgentTools, registerGridAgentTools, findAiGaps };
window.__approve = (ids) => {
  log('approve', ids);
  window.__setRows(window.__rows().map((row) => (ids.includes(row.id) ? { ...row, status: 'closed' } : row)));
};
// 追加(2.6.0 / ?aic=1。t-ai-custom): 自前のセルの中身。どの列に何を描くかは shared.ts の withAiColumns。
const harnessAiCells = {
  // ctx の row は読んだときの今の値なので、分けて受け取らずに JSX の中で読む。
  status: (ctx: { row: Row }) => (
    <span class="ha-badge" style={{ padding: '0 6px', 'border-radius': '9px', background: '#fde68a', color: '#111' }}>
      {AI_STATUS_LABELS[ctx.row.status]}
    </span>
  ),
  owner: (ctx: { row: Row }) => <b>{ownerText(ctx.row)}</b>,
  approve: (ctx: { row: Row }) => (
    <Show when={ctx.row.status === 'open'}>
      <button type="button" class="ha-approve" onClick={() => window.__approve([ctx.row.id])}>
        承認する
      </button>
    </Show>
  ),
};
const PROP_KEYS = [
  ...(/export type SpreadsheetGridProps<[^\n]*= \{\n([\s\S]*?)\n\};/.exec(gridTypesSource)?.[1] ?? '').matchAll(/^ {2}(\w+)\??:/gm),
].map((match) => match[1]!);
if (PROP_KEYS.length < 100) throw new Error('[harness] core の SpreadsheetGridProps の項目を読めませんでした');
const UNSET = Symbol('unset');
type ContextMenuParams = Parameters<NonNullable<Props['getContextMenuItems']>>[0];

// window.__* の型は shared.ts(React 版の型)。Solid 版の値はここで読み替える。
const win = window as unknown as Window & {
  __grid: SpreadsheetGridHandle<Row> | null;
  __grid2: SpreadsheetGridHandle<Row> | null;
  __rows: () => Row[];
  __setRows: (rows: Row[]) => void;
  __preloadPopups: () => Promise<void>;
  __setProps: (patch: Partial<Props> | ((p: Partial<Props>) => Partial<Props>)) => void | Promise<void>;
  __getProps: () => Partial<Props>;
  __setColumns: (cols: GridColumn<Row>[] | ((columns: GridColumn<Row>[]) => GridColumn<Row>[])) => void;
  __columns: () => GridColumn<Row>[];
};

// 追加(1.3.0 / RV5-4): `&hb=<列のキー>` でその列を狭く(46px)し、renderHeader の中にボタンを置く(React 版と同じ)。
const withHeaderButton = (columns: GridColumn<Row>[]): GridColumn<Row>[] => {
  const key = params.get('hb');
  return key === null
    ? columns
    : columns.map((column) =>
        column.key === key
          ? {
              ...column,
              width: 46,
              renderHeader: () => (
                <button type="button" data-testid="hdr-btn" onClick={() => log('hdr-btn')}>
                  B
                </button>
              ),
            }
          : column,
      );
};

function baseColumns(): GridColumn<Row>[] {
  const columns = withWideColumns(baseColumnsWithoutWide(), wide);
  if (params.get('aic') === '1') {
    return withAiColumns(columns, harnessAiCells);
  }
  return params.get('ps') === '3' ? withCustomFilters(columns, harnessFilters) : columns;
}

function baseColumnsWithoutWide(): GridColumn<Row>[] {
  return withHeaderButton(sharedBaseColumns({
    numberFormatter,
    // React 版は autoFocus。Solid は描き終わった後に入力欄へフォーカスする(autofocus は後から足した要素には効かない)。
    customEditor: (ctx) => {
      let input: HTMLInputElement | undefined;
      onSettled(() => input?.focus());
      return (
        <input
          ref={(element) => {
            input = element;
          }}
          data-testid="custom-editor"
          value={ctx.initialText}
          onKeyDown={(e) => {
            if (e.key === 'Enter') ctx.commit((e.target as HTMLInputElement).value, 'down');
            if (e.key === 'Escape') ctx.cancel();
          }}
          // 追加(1.4.1 / AP-11): window.__customEditorBlur で onBlur の確定の仕方を切り替える(t-v141。既定は何もしない)。
          onBlur={(e) => customEditorBlur(ctx, e.currentTarget.value)}
        />
      );
    },
  }) as unknown as GridColumn<Row>[]);
}

const contextItems = (p: ContextMenuParams) => {
  log('getContextMenuItems', { type: p.target.type, rowIndex: p.target.rowIndex });
  // 追加(1.8.0): 変更の追跡の「変更を取り消す」(React 版と同じ)。
  return [
    ...p.revertItems,
    { kind: 'label' as const, label: '操作' },
    { label: 'ログ', onSelect: () => log('ctx-select', p.target.rowIndex) },
    { kind: 'separator' as const },
    { label: '削除', danger: true, onSelect: () => log('ctx-delete', p.target.rowKey) },
  ];
};

type NestedRow = { id: number; a: string; b: string };
const NESTED_COLUMNS: GridColumn<NestedRow>[] = [
  { key: 'a', title: 'A', width: 120, editor: { type: 'text' } },
  { key: 'b', title: 'B', width: 120, editor: { type: 'text' } },
];
const makeNestedRows = (): NestedRow[] => Array.from({ length: 5 }, (_, id) => ({ id, a: `a${id}`, b: `b${id}` }));

function NestedGrid() {
  const [rows, setRows] = createSignal(makeNestedRows());
  return (
    <div data-testid="nested" style="padding: 6px">
      <SpreadsheetGrid<NestedRow>
        rows={rows()}
        columns={NESTED_COLUMNS}
        onRowsChange={setRows}
        rowKeyGetter={(row) => row.id}
        height={200}
        touch
        fillHandle
        enableContextMenu="standard"
      />
    </div>
  );
}

function GridHost(hostProps: { which: 1 | 2; extra?: Partial<Props> }) {
  const which = hostProps.which;
  const [rows, setRowsState] = createSignal<Row[]>(scenario === 'ssrm' || scenario === 'empty' ? [] : makeRows(n, which));
  const [columns, setColumns] = createSignal<GridColumn<Row>[]>(scenario === 'empty' ? [] : baseColumns());
  // __setProps の値は prop ごとの signal に置く(1 つの signal にまとめると、どの prop を変えても全部の prop を読む所が
  //   動き直し、Solid の開発ビルドが HUGE_FAN_OUT で知らせる。実際のアプリは JSX の prop ごとに getter で渡すので、
  //   変えた prop を読む所だけが動く)。
  const overrides = new Map(PROP_KEYS.map((key) => [key, createSignal<unknown>(UNSET)] as const));
  let currentOverrides: Partial<Props> = {};
  const setProps = (patch: Partial<Props>) => {
    currentOverrides = { ...currentOverrides, ...patch };
    for (const [key, value] of Object.entries(patch)) {
      const signal = overrides.get(key);
      if (!signal) {
        console.error(`[harness] Solid 版の SpreadsheetGrid が受けない prop です: ${key}`);
        continue;
      }
      signal[1](() => value);
    }
  };
  window.__renderCount += 1;

  if (which === 1) {
    win.__rows = () => rows();
    win.__setRows = (r) => setRowsState(() => r);
    // 後から読むポップアップとタッチの部品を先に読む(t-touch が、読み終わる前に押さないように待つ)。
    win.__preloadPopups = () => gridEntry.preloadGridPopups();
    win.__setProps = (patch) => {
      setProps(typeof patch === 'function' ? patch(currentOverrides) : patch);
      return afterSetProps(lazyEntry, () => currentOverrides.loading === true);
    };
    win.__getProps = () => currentOverrides;
    win.__setColumns = (c) => setColumns((columns) => (typeof c === 'function' ? c(columns) : c));
    win.__columns = () => columns();
  }
  const onRef = (handle: SpreadsheetGridHandle<Row>) => {
    if (which === 1) win.__grid = handle;
    else win.__grid2 = handle;
    window.__ready = true;
  };
  onCleanup(() => {
    if (which === 1) win.__grid = null;
    else win.__grid2 = null;
  });

  const onRowsChange = (next: Row[]) => {
    log('onRowsChange', { len: next.length });
    setRowsState(() => next);
  };
  const onColumnsChange = (next: GridColumn<Row>[]) => {
    log('onColumnsChange', { keys: next.map((c) => `${c.key}:${c.pinned ?? '-'}:${c.visible === false ? 'h' : 'v'}`) });
    setColumns(() => next);
  };
  const dataSource = scenario === 'ssrm' ? makeDataSource() : undefined;

  // シナリオの props(columns は列の state から作り直すので別に持つ)。
  const scenarioColumns =
    scenario === 'grouping'
      ? createMemo(() => columns().map((c) => (c.key === 'category' || c.key === 'status' ? { ...c, rowGroup: true } : c)))
      : scenario === 'autoheight'
        ? createMemo(() => columns().map((c) => (c.key === 'note' ? { ...c, autoHeight: true, wordBreak: 'auto-phrase' as const } : c)))
        : undefined;
  const scenarioProps = ((): Partial<Props> => {
    const sp: Partial<Props> = {};
    // ?nested=1 = 展開行の中に、タッチ操作を書いた別の表を置く(2.10.0)。
    if (scenario === 'detail' && params.get('nested') === '1') {
      sp.detailRow = { render: () => <NestedGrid />, height: 230 };
    } else if (scenario === 'detail') {
      sp.detailRow = {
        render: ({ row }) => (
          <div data-testid="detail-card" style="padding: 8px">
            <strong>詳細 {row.id}</strong>
            <input data-testid="detail-input" value={row.name} />
            <button type="button" onClick={() => log('detail-button', row.id)}>
              ボタン
            </button>
          </div>
        ),
        height: 120,
        isExpandable: (row) => row.id % 50 !== 0,
      };
      sp.onExpandedDetailRowKeysChange = (keys) => log('onExpandedDetailRowKeysChange', keys);
    }
    if (scenario === 'label') {
      sp.labelRow = {
        isLabelRow: (row) => row.isLabel === true,
        getLabel: (row) => row.label ?? '',
        sticky: true,
        height: 32,
      };
    }
    if (scenario === 'rowdrag') {
      sp.enableRowDrag = true;
      sp.isRowDraggable = (row) => row.id % 10 !== 0;
      sp.onRowMove = (p) => log('onRowMove', { rowKey: p.rowKey, from: p.fromIndex, to: p.toIndex, len: p.rows.length });
    }
    if (scenario === 'autoheight') {
      sp.autoHeight = true;
      if (params.get('detail') === '1') {
        sp.detailRow = { render: ({ row }) => <div data-testid="detail-card">詳細 {row.id}</div>, height: 200 };
      }
    }
    if (scenario === 'height') {
      sp.height = '100%';
    }
    // 追加(1.6.0 / 列見出しの多段化): 列のグループ(React 版と同じ定義)。
    if (scenario === 'groups') {
      sp.columnGroups = HARNESS_COLUMN_GROUPS as unknown as Props['columnGroups'];
      sp.onColumnGroupOpenChange = (p) => log('onColumnGroupOpenChange', p);
    }
    // 追加(1.9.0 / ツリーデータ。?s=tree。React 版と同じ)。
    if (scenario === 'tree') {
      const depth = params.get('td');
      sp.treeData = {
        getParentKey: harnessTreeParent,
        column: 'name',
        defaultOpenDepth: depth === null ? 'all' : Number(depth),
      };
      sp.onTreeRowOpenChange = (p) => log('onTreeRowOpenChange', p);
    }
    // 追加(1.8.0 / 変更の追跡。?tc=1。React 版と同じ)。
    if (params.get('tc') === '1') {
      sp.trackChanges = true;
      sp.onChangesChange = (summary) => log('onChangesChange', summary);
    }
    // 追加(1.10.0 / 入力行と Excel のキー。React 版と同じ)。
    if (params.get('tc') === 'rows') {
      sp.trackChanges = { rows: true };
      sp.onChangesChange = (summary) => log('onChangesChange', summary);
    }
    if (params.get('nr') === '1') {
      sp.newRow = true;
    }
    if (params.get('xk') === '1') {
      sp.excelShortcuts = true;
    }
    // 追加(2.3.0 / ポップアップの差し替え口の 1 回目。React 版と同じ)。
    if (params.get('ps') === '1') {
      sp.renderCalendar = (ctx) => {
        window.__psCalls.calendar += 1;
        return <HarnessCalendar ctx={ctx} />;
      };
      sp.renderOption = (ctx) => {
        window.__psCalls.option += 1;
        return <HarnessOption ctx={ctx} />;
      };
      sp.optionHeight = 40;
    }
    if (params.get('ps') === 'day') {
      sp.renderCalendarDay = (day, ctx) => (
        <span class="hc-daynum" data-where={ctx.where}>
          {day.day}
          {day.today ? '•' : ''}
        </span>
      );
    }
    // 追加(2.4.0 / ポップアップの差し替え口の 2 回目。React 版と同じ): ?ps=2 で renderMenu・renderNoteEditor・renderFindBar、?ps=item で
    //   renderMenuItem だけ。`window.__psMenuDefault` に 'cell' / 'column' を入れると、そのメニューは undefined を返して内製の中身。
    if (params.get('ps') === '2') {
      sp.renderMenu = (ctx) => {
        window.__psCalls.menu += 1;
        return window.__psMenuDefault === ctx.menu ? undefined : <HarnessMenu ctx={ctx} />;
      };
      sp.renderNoteEditor = (ctx) => {
        window.__psCalls.note += 1;
        return harnessNote(ctx);
      };
      sp.renderFindBar = (ctx) => {
        window.__psCalls.find += 1;
        return harnessFind(ctx);
      };
    }
    if (params.get('ps') === 'item') {
      sp.renderMenuItem = (item, ctx) => {
        window.__psCalls.menuItem += 1;
        return item.name === 'copy' ? undefined : (
          <span class="hm-inner" data-menu={ctx.menu} data-name={item.name ?? ''} data-checked={String(item.checked)}>
            ★ {item.label}
          </span>
        );
      };
    }
    return sp;
  })();

  // React 版の JSX と同じ順(基本 → シナリオ → extra → __setProps)で上書きする。
  const baseProps: Partial<Props> = {
    get rows() {
      return dataSource ? undefined : rows();
    },
    dataSource,
    get columns() {
      return columns();
    },
    onRowsChange,
    onColumnsChange,
    rowKeyGetter: (row) => row.id,
    createRow: () => ({ ...makeRows(1, 999)[0]!, id: Date.now() + Math.floor(Math.random() * 1000), name: '' }),
    createOverflowColumn: (i) => ({ key: `extra${i}`, title: `追加 ${i}`, width: 100, editable: true }),
    enableRowSelection: true,
    enableContextMenu: true,
    getContextMenuItems: contextItems,
    onContextMenuOpen: (p) => log('onContextMenuOpen', p.target.type),
    scrollHint: scenario === 'big' || scenario === 'ssrm' ? { hintColumn: 'name' } : undefined,
    showFilterChipBar: true,
    onStateChange: (s) => log('onStateChange', s),
    onFiltersChange: (f) => log('onFiltersChange', f),
    onSortChange: (s) => log('onSortChange', s),
    onRowSelectionChange: (m) => log('onRowSelectionChange', { type: m.type, n: m.rowKeys.length }),
    onUndoRedoStateChange: (s) => log('onUndoRedoStateChange', s),
    onScroll: (p) => log('onScroll', p),
    onHoveredRowChange: (i) => log('onHoveredRowChange', i),
    onCellClick: (p) => log('onCellClick', { rowKey: p.rowKey, columnKey: p.columnKey, rowIndex: p.rowIndex, ctrl: p.event.ctrlKey }),
    onCellDoubleClick: (p) => {
      log('onCellDoubleClick', { rowKey: p.rowKey, columnKey: p.columnKey, type: p.event.type });
      if (window.__preventDblclick) {
        p.preventDefault();
      }
    },
    onActiveCellChange: (c) => log('onActiveCellChange', c && { rowKey: c.rowKey, columnKey: c.columnKey, rowIndex: c.rowIndex }),
    onServerSideLoadError: (e, p) => log('onServerSideLoadError', { msg: String((e as Error)?.message ?? e), ...p }),
    onServerSideWriteError: (e, p) => log('onServerSideWriteError', { msg: String((e as Error)?.message ?? e), n: p.updates.length }),
    showCellOverflowTooltip: true,
    localeText: lang === 'en' ? localeTextEn : undefined,
    height: scenario === 'height' ? undefined : 420,
  };
  const extra: Partial<Props> = hostProps.extra ?? {};
  const gridProps = {} as Props;
  for (const key of PROP_KEYS) {
    const override = overrides.get(key)![0];
    Object.defineProperty(gridProps, key, {
      enumerable: true,
      get: () => {
        const value = override();
        if (value !== UNSET) return value;
        if (key === 'columns' && scenarioColumns) return scenarioColumns();
        if (key in scenarioProps) return scenarioProps[key as keyof Props];
        if (key in extra) return extra[key as keyof Props];
        return baseProps[key as keyof Props];
      },
    });
  }

  return <SpreadsheetGrid {...gridProps} ref={onRef} />;
}

// React 版の DialogHost と同じ(?host=native / radixlike / mantinelike)。
function DialogHost() {
  const host = params.get('host') ?? 'native';
  let dialog: HTMLDialogElement | undefined;
  let content: HTMLDivElement | undefined;
  onSettled(() => {
    if (host === 'native') {
      dialog?.showModal();
      return undefined;
    }
    if (!content) return undefined;
    const target = content;
    const previous = document.body.style.pointerEvents;
    document.body.style.pointerEvents = 'none';
    const onFocusIn = (event: FocusEvent) => {
      if (event.target instanceof Node && !target.contains(event.target)) {
        window.__events.push({ type: 'dialog-focus-outside', t: performance.now() });
        target.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !target.contains(event.target)) {
        window.__events.push({ type: 'dialog-pointer-outside', t: performance.now() });
      }
    };
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('pointerdown', onPointerDown, true);
    // onSettled の中では onCleanup を使えない(片付けは戻り値で返す)。
    return () => {
      document.body.style.pointerEvents = previous;
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  });
  const grid = () => <GridHost which={1} extra={{ height: 360 }} />;
  if (host === 'mantinelike') {
    return (
      <div>
        <div style="position: fixed; inset: 0; background: rgb(0 0 0 / 0.4); z-index: 199" />
        <div
          data-testid="host-layer"
          style="position: fixed; width: 100%; top: 0; bottom: 0; z-index: 200; pointer-events: none; display: flex; justify-content: center; align-items: flex-start; padding-top: 40px; box-sizing: border-box"
        >
          <section
            role="dialog"
            aria-modal="true"
            tabindex={-1}
            data-testid="host-dialog"
            style="pointer-events: all; transform: translateY(0); overflow-y: auto; max-height: 300px; width: 960px; max-width: 95vw; padding: 16px; box-sizing: border-box; background: #fff"
          >
            {grid()}
          </section>
        </div>
      </div>
    );
  }
  if (host === 'native') {
    return (
      <dialog
        ref={(element) => {
          dialog = element;
        }}
        data-testid="host-dialog"
        style="width: 960px; max-width: 95vw; padding: 16px"
      >
        {grid()}
      </dialog>
    );
  }
  return (
    <div
      ref={(element) => {
        content = element;
      }}
      role="dialog"
      tabindex={-1}
      data-testid="host-dialog"
      style="position: fixed; left: 50%; top: 50%; translate: -50% -50%; width: 960px; max-width: 95vw; padding: 16px; background: #fff; box-shadow: 0 8px 32px rgb(0 0 0 / 0.3); pointer-events: auto; z-index: 50"
    >
      {grid()}
    </div>
  );
}

function App() {
  const [mounted, setMounted] = createSignal(true);
  const [activityVisible, setActivityVisible] = createSignal(true);
  window.__mount = (on) => setMounted(on);
  window.__activity = (visible) => setActivityVisible(visible);
  const body = (): JSX.Element => {
    if (scenario === 'two') {
      return (
        <div style="display: flex; gap: 8px">
          <div style="flex: 1">
            <GridHost which={1} />
          </div>
          <div style="flex: 1">
            <GridHost which={2} extra={{ theme: 'dark', density: 'compact' }} />
          </div>
        </div>
      );
    }
    if (scenario === 'dialog') {
      return <DialogHost />;
    }
    if (scenario === 'height') {
      return (
        <div class="parent-fixed">
          <GridHost which={1} />
        </div>
      );
    }
    return <GridHost which={1} />;
  };
  return (
    <div>
      <Show when={mounted()} fallback={<div data-testid="unmounted">unmounted</div>}>
        {/* display: contents は箱を作らないので、見えている間のレイアウトは React 版(<Activity> は DOM を足さない)と同じ。 */}
        <div style={activityVisible() ? 'display: contents' : 'display: none'}>{body()}</div>
      </Show>
    </div>
  );
}

// ?attr=1 で Solid の attribution(動き直しの理由を console へ出す)を有効にする(開発時の知らせの出どころを調べるとき)。
if (params.get('attr') === '1') {
  const { attribution } = await import('solid-js/attribution');
  attribution.enable();
}
render(() => <App />, mountPoint(shadowCss));