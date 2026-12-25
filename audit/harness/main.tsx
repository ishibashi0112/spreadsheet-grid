// 監査用ハーネス: URL の ?s=<scenario> でシナリオを切り替え、window.__* にハンドル / 状態 / ログを公開する。
//   計測・データ・列・SSRM のモックは Solid 版(solid/main.tsx)と共通の shared.ts。
import { Activity, StrictMode, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridColumn,
  type GridFilterContext,
  type GridState,
  type RowSelectionModel,
  type SpreadsheetGridHandle,
  type SpreadsheetGridProps,
  type GridContextMenuItem,
  type GridCalendarContext,
  type GridFindBarContext,
  type GridMenuActionItem,
  type GridMenuContext,
  type GridNoteEditorContext,
  type GridOptionContext,
} from '@ishibashi0112/spreadsheet-grid';
import * as gridEntry from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
// 追加(1.14.0): AI エージェントの道具(t-agent-tools が window.__agent から作って呼ぶ)。
import { createGridAgentTools, registerGridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai';
import { findAiGaps } from '@ishibashi0112/spreadsheet-grid/testing';
import '@ishibashi0112/spreadsheet-grid/style.css';
import shadowCss from '@ishibashi0112/spreadsheet-grid/style.css?inline';
import { AI_STATUS_LABELS, HARNESS_COLUMN_GROUPS, afterSetProps, harnessTreeParent, baseColumns as sharedBaseColumns, customEditorBlur, lang, log, makeDataSource, makeRows, mountPoint, n, ownerText, params, scenario, strict, type Row, type PriceRange, wide, withAiColumns, withCustomFilters, withWideColumns } from './shared';

window.__agent = { createGridAgentTools, registerGridAgentTools, findAiGaps };
window.__approve = (ids) => {
  log('approve', ids);
  window.__setRows(window.__rows().map((row) => (ids.includes(row.id) ? { ...row, status: 'closed' } : row)));
};
// 追加(2.6.0 / ?aic=1。t-ai-custom): 自前のセルの中身。どの列に何を描くかは shared.ts の withAiColumns。
const harnessAiCells = {
  status: ({ row }: { row: Row }) => (
    <span className="ha-badge" style={{ padding: '0 6px', borderRadius: 9, background: '#fde68a', color: '#111' }}>
      {AI_STATUS_LABELS[row.status]}
    </span>
  ),
  owner: ({ row }: { row: Row }) => <b>{ownerText(row)}</b>,
  approve: ({ row }: { row: Row }) =>
    row.status === 'open' ? (
      <button type="button" className="ha-approve" onClick={() => window.__approve([row.id])}>
        承認する
      </button>
    ) : null,
};

// 追加(2.5.0 / ポップアップの差し替え口の 3 回目。?ps=3。t-popup-slots-3): 利用側が描く列のフィルター画面(Solid 版の solid/main.tsx と
//   同じ形)。どの列に何を描くかは shared.ts の withCustomFilters。
const track = (ctx: GridFilterContext) => {
  window.__psCalls.filter += 1;
  window.__psFilterCtx = ctx;
};
const rangeOf = (ctx: GridFilterContext) => (ctx.draft as PriceRange | undefined) ?? { min: 0, max: 9999 };
const harnessFilters = {
  category: (ctx: GridFilterContext) => {
    track(ctx);
    const selected = (ctx.value as string[] | undefined) ?? [];
    return (
      <div className="hf hf-chips" style={{ padding: 8, width: 300 }}>
        <strong className="hf-title">{ctx.texts.title}</strong>
        <div>
          {ctx.options?.items.map((option) => (
            <button
              key={option.value}
              type="button"
              className="hf-chip"
              data-value={option.value}
              aria-pressed={selected.includes(option.value)}
              onClick={() => {
                const next = selected.includes(option.value) ? selected.filter((v) => v !== option.value) : [...selected, option.value];
                if (next.length === 0) ctx.clear();
                else ctx.apply(next);
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
        <button type="button" className="hf-close" onClick={ctx.close}>
          {ctx.texts.close}
        </button>
      </div>
    );
  },
  price: (ctx: GridFilterContext) => {
    track(ctx);
    const range = rangeOf(ctx);
    return (
      <div className="hf hf-range" style={{ padding: 8, width: 420 }}>
        <input className="hf-min" aria-label="下限" value={range.min} onChange={(e) => ctx.setDraft({ ...range, min: Number(e.target.value) })} />
        <input className="hf-max" aria-label="上限" value={range.max} onChange={(e) => ctx.setDraft({ ...range, max: Number(e.target.value) })} />
        <output className="hf-draft">{`${range.min}-${range.max}`}</output>
        {ctx.footer}
      </div>
    );
  },
  note: (ctx: GridFilterContext) => {
    track(ctx);
    return (
      <div className="hf hf-tall" style={{ height: 1600, width: 260 }}>
        <button type="button" className="hf-top">
          上
        </button>
      </div>
    );
  },
  custom: (ctx: GridFilterContext) => {
    track(ctx);
    return (
      <form
        className="hf hf-form"
        style={{ padding: 8, width: 260 }}
        onSubmit={(e) => {
          e.preventDefault();
          log('filterSubmit', ctx.draft);
          ctx.apply();
          ctx.close();
        }}
      >
        <input className="hf-text" aria-label="ことば" value={String(ctx.draft ?? '')} onChange={(e) => ctx.setDraft(e.target.value)} />
        {createPortal(
          <div className="hf-outside" data-ssg-filter-keep-open="" style={{ position: 'fixed', right: 8, bottom: 8, zIndex: 3000 }}>
            <button type="button" className="hf-pick" onClick={() => ctx.setDraft('3')}>
              外の部品
            </button>
          </div>,
          document.body,
        )}
      </form>
    );
  },
  status: (ctx: GridFilterContext) => {
    track(ctx);
    return ctx.options?.status === 'ready' ? (
      <div className="hf hf-status" style={{ padding: 8, width: 200 }}>
        {ctx.options.items.map((option) => (
          <button key={option.value} type="button" className="hf-one" data-value={option.value} onClick={() => ctx.apply(option.value)}>
            {option.label}
          </button>
        ))}
      </div>
    ) : undefined;
  },
  name: (ctx: GridFilterContext) => {
    track(ctx);
    return undefined;
  },
};

// 追加(2.3.0 / ポップアップの差し替え口の 1 回目。?ps=1。t-popup-slots): 利用側が描くカレンダーと候補の行(Solid 版の
//   solid/main.tsx と同じ形)。押せる所はボタン、セルのエディタではフォーカスを取らない(ctx.focusable)。
window.__psCalls = { calendar: 0, option: 0, menu: 0, menuItem: 0, note: 0, find: 0, filter: 0 };
const hcGrid = { display: 'grid', gridTemplateColumns: 'repeat(7, 32px)', gap: 2 } as const;
function HarnessCalendar({ ctx }: { ctx: GridCalendarContext }) {
  const tab = ctx.focusable ? 0 : -1;
  const cells = ctx.view === 'months' ? ctx.months : ctx.years;
  return (
    <div className="hc-cal" data-where={ctx.where} data-view={ctx.view} data-column={ctx.columnKey} style={{ padding: 8, width: 236 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
        <button type="button" tabIndex={tab} className="hc-prev" aria-label={ctx.texts.previous} onClick={() => ctx.navigate(-1)}>
          ‹
        </button>
        <button type="button" tabIndex={tab} className="hc-title" aria-label={ctx.texts.changeView} onClick={ctx.drillUp}>
          {ctx.title}
        </button>
        <button type="button" tabIndex={tab} className="hc-next" aria-label={ctx.texts.next} onClick={() => ctx.navigate(1)}>
          ›
        </button>
      </div>
      {ctx.view === 'days' ? (
        <div className="hc-grid" style={hcGrid}>
          {ctx.weekdays.map((weekday) => (
            <span key={weekday} className="hc-dow">
              {weekday}
            </span>
          ))}
          {ctx.days.map((day) => (
            <button
              key={day.key}
              type="button"
              tabIndex={tab}
              className={`hc-day${day.inMonth ? '' : ' hc-day--out'}${day.today ? ' hc-day--today' : ''}`}
              data-key={day.key}
              aria-label={day.label}
              aria-pressed={day.selected}
              onClick={() => ctx.chooseDay(day.key)}
            >
              {day.day}
            </button>
          ))}
        </div>
      ) : (
        <div className="hc-grid" style={{ ...hcGrid, gridTemplateColumns: 'repeat(4, 54px)' }}>
          {cells.map((cell) => (
            <button
              key={cell.value}
              type="button"
              tabIndex={tab}
              className="hc-cell"
              data-value={cell.value}
              aria-pressed={cell.selected}
              onClick={() => (ctx.view === 'months' ? ctx.chooseMonth(cell.value) : ctx.chooseYear(cell.value))}
            >
              {cell.label}
            </button>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
        <button type="button" tabIndex={tab} className="hc-today" onClick={ctx.chooseToday}>
          {ctx.texts.today}
        </button>
        <button type="button" tabIndex={tab} className="hc-clear" onClick={ctx.clear}>
          {ctx.texts.clear}
        </button>
      </div>
    </div>
  );
}
function HarnessOption({ ctx }: { ctx: GridOptionContext }) {
  const label = ctx.option.label;
  const range = ctx.match?.label;
  return (
    <span className="hc-opt" data-list={ctx.list} data-index={ctx.index} data-active={String(ctx.active)} data-selected={String(ctx.selected)} style={{ display: 'flex', flexDirection: 'column', lineHeight: '16px' }}>
      <span className="hc-opt-label">
        {range ? (
          <>
            {label.slice(0, range[0])}
            <b className="hc-match">{label.slice(range[0], range[1])}</b>
            {label.slice(range[1])}
          </>
        ) : (
          label
        )}
      </span>
      {ctx.option.description ? <small className="hc-opt-sub">{ctx.option.description}</small> : null}
    </span>
  );
}

// 追加(2.4.0 / ポップアップの差し替え口の 2 回目。?ps=2。t-popup-slots-2): 利用側が描くメニュー・メモの画面・検索バー(Solid 版の
//   solid/main.tsx と同じ形)。「広げる」は開いた後に中身の大きさが変わる場面、&pstall=1 は画面より背の高いメニュー。
const psTall = params.get('pstall') === '1';
function HarnessMenuAction({ item }: { item: GridMenuActionItem }) {
  return (
    <button
      type="button"
      className="hm-item"
      role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
      aria-checked={item.checked}
      data-name={item.name ?? ''}
      data-danger={String(item.danger)}
      disabled={item.disabled}
      onClick={() => item.select()}
      style={{ display: 'flex', width: '100%', justifyContent: 'space-between', gap: 8, padding: '4px 8px' }}
    >
      <span className="hm-text">{item.label}</span>
      {item.shortcut ? <kbd aria-hidden="true">{item.shortcut}</kbd> : null}
    </button>
  );
}
function HarnessMenu({ ctx }: { ctx: GridMenuContext<Row> }) {
  const [grown, setGrown] = useState(false);
  return (
    <div className="hm-menu" data-menu={ctx.menu} data-column={ctx.columnKey ?? ''} data-target={ctx.params?.target.type ?? ''} style={{ width: 260 }}>
      <div className="hm-title">{ctx.title}</div>
      {ctx.items.map((item) => {
        switch (item.kind) {
          case 'action':
            return <HarnessMenuAction key={item.id} item={item} />;
          case 'submenu':
            return (
              <div key={item.id} role="group" aria-label={item.label} className="hm-sub" data-name={item.name}>
                {item.items.map((sub) => (sub.kind === 'action' ? <HarnessMenuAction key={sub.id} item={sub} /> : null))}
              </div>
            );
          case 'label':
            return (
              <div key={item.id} className="hm-label">
                {item.label}
              </div>
            );
          case 'custom':
            return <div key={item.id}>{item.content}</div>;
          default:
            return <div key={item.id} role="separator" className="hm-sep" style={{ height: 1, background: '#ccc' }} />;
        }
      })}
      <button type="button" className="hm-grow" onClick={() => setGrown(true)}>
        広げる
      </button>
      {grown || psTall ? <div className="hm-extra" style={{ height: psTall ? 1200 : 260 }} /> : null}
    </div>
  );
}
const harnessNote = (ctx: GridNoteEditorContext) => (
  <div className="hn-note" data-row={String(ctx.rowKey)} data-column={ctx.columnKey} data-readonly={String(ctx.readOnly)} data-hasnote={String(ctx.hasNote)} style={{ width: 300 }}>
    <strong className="hn-title">{`${ctx.texts.title} ${ctx.cellLabel}`}</strong>
    {ctx.input}
    <div>
      {ctx.hasNote && !ctx.readOnly ? (
        <button type="button" className="hn-remove" onClick={() => ctx.remove()}>
          {ctx.texts.delete}
        </button>
      ) : null}
      <button type="button" className="hn-cancel" onClick={() => ctx.cancel()}>
        {ctx.texts.close}
      </button>
      {ctx.readOnly ? null : (
        <button type="button" className="hn-save" onClick={() => ctx.save()}>
          {ctx.texts.save}
        </button>
      )}
    </div>
  </div>
);
const harnessFind = (ctx: GridFindBarContext) => (
  <div className="hf-bar" data-count={ctx.count} data-current={ctx.current ?? ''} data-query={ctx.query} style={{ width: 380 }}>
    <div style={{ display: 'flex', gap: 4 }}>
      {ctx.replace ? (
        <button type="button" className="hf-toggle" aria-label={ctx.replace.texts.toggle} aria-expanded={ctx.replace.open} onClick={() => ctx.replace?.toggle()}>
          ▸
        </button>
      ) : null}
      {ctx.input}
      <span className="hf-count">{ctx.countText}</span>
      <button type="button" className="hf-prev" aria-label={ctx.texts.previous} disabled={ctx.count === 0} onClick={() => ctx.prev()}>
        ↑
      </button>
      <button type="button" className="hf-next" aria-label={ctx.texts.next} disabled={ctx.count === 0} onClick={() => ctx.next()}>
        ↓
      </button>
      <button type="button" className="hf-close" aria-label={ctx.texts.close} onClick={() => ctx.close()}>
        ×
      </button>
    </div>
    {ctx.replace?.open ? (
      <div className="hf-replace">
        {ctx.replace.input}
        <button type="button" className="hf-one" disabled={!ctx.replace.canReplace} onClick={() => ctx.replace?.replace()}>
          {ctx.replace.texts.replace}
        </button>
        <button type="button" className="hf-all" disabled={ctx.replace.running} onClick={() => ctx.replace?.replaceAll()}>
          {ctx.replace.texts.replaceAll}
        </button>
        <label>
          <input type="checkbox" className="hf-scope" checked={ctx.replace.scope.enabled} onChange={(event) => ctx.replace?.scope.set(event.currentTarget.checked)} />
          {ctx.replace.texts.inSelection}
        </label>
        <span className="hf-message">{ctx.replace.message}</span>
      </div>
    ) : null}
  </div>
);

// 追加(1.3.0 / RV5-4): `&hb=<列のキー>` でその列を狭く(46px)し、renderHeader の中にボタンを置く(押すと __events に hdr-btn)。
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
    customEditor: (ctx) => (
      <input
        autoFocus
        data-testid="custom-editor"
        defaultValue={ctx.initialText}
        onKeyDown={(e) => {
          if (e.key === 'Enter') ctx.commit((e.target as HTMLInputElement).value, 'down');
          if (e.key === 'Escape') ctx.cancel();
        }}
        // 追加(1.4.1 / AP-11): window.__customEditorBlur で onBlur の確定の仕方を切り替える(t-v141。既定は何もしない)。
        onBlur={(e) => customEditorBlur(ctx, e.currentTarget.value)}
      />
    ),
  }));
}

type NestedRow = { id: number; a: string; b: string };
const NESTED_COLUMNS: GridColumn<NestedRow>[] = [
  { key: 'a', title: 'A', width: 120, editor: { type: 'text' } },
  { key: 'b', title: 'B', width: 120, editor: { type: 'text' } },
];
const makeNestedRows = (): NestedRow[] => Array.from({ length: 5 }, (_, id) => ({ id, a: `a${id}`, b: `b${id}` }));

function NestedGrid() {
  const [rows, setRows] = useState(makeNestedRows);
  return (
    <div data-testid="nested" style={{ padding: 6 }}>
      <SpreadsheetGrid<NestedRow>
        rows={rows}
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

function GridHost({ which, extra }: { which: 1 | 2; extra?: Partial<SpreadsheetGridProps<Row>> }) {
  const ref = useRef<SpreadsheetGridHandle<Row>>(null);
  const [rows, setRowsState] = useState<Row[]>(() => (scenario === 'ssrm' || scenario === 'empty' ? [] : makeRows(n, which)));
  const [columns, setColumns] = useState<GridColumn<Row>[]>(() => (scenario === 'empty' ? [] : baseColumns()));
  const [props, setProps] = useState<Partial<SpreadsheetGridProps<Row>>>({});
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const columnsRef = useRef(columns);
  columnsRef.current = columns;
  const propsRef = useRef(props);
  propsRef.current = props;
  window.__renderCount += 1;

  // 追加(後から読む入口 2026-12-17): `/lazy`(SSG_AUDIT_LAZY=1)は表ができるまで ref が null で、下の effect の後に届くので、
  //   届いたときにも window.__grid / __grid2 へ入れる(全部入りでは effect と同じ値を先に入れるだけ。外れたときの null は effect の
  //   片付けのまま)。
  const gridRef = useCallback(
    (handle: SpreadsheetGridHandle<Row> | null) => {
      ref.current = handle;
      if (handle === null) return;
      if (which === 1) window.__grid = handle;
      else window.__grid2 = handle;
    },
    [which],
  );

  useEffect(() => {
    if (which === 1) {
      window.__grid = ref.current;
      window.__rows = () => rowsRef.current;
      window.__setRows = (r) => setRowsState(r);
      // 後から読むポップアップとタッチの部品を先に読む(t-touch が、読み終わる前に押さないように待つ)。
      window.__preloadPopups = () => gridEntry.preloadGridPopups();
      window.__setProps = (patch) => {
        setProps((p) => ({ ...p, ...(typeof patch === 'function' ? patch(p) : patch) }));
        return afterSetProps('preloadGridFeatures' in gridEntry, () => propsRef.current?.loading === true);
      };
      window.__getProps = () => propsRef.current;
      window.__setColumns = (c) => setColumns(c);
      window.__columns = () => columnsRef.current;
    } else {
      window.__grid2 = ref.current;
    }
    window.__ready = true;
    return () => {
      if (which === 1) window.__grid = null;
      else window.__grid2 = null;
    };
  }, [which]);

  const onRowsChange = useCallback((next: Row[]) => {
    log('onRowsChange', { len: next.length });
    setRowsState(next);
  }, []);
  const onColumnsChange = useCallback((next: GridColumn<Row>[]) => {
    log('onColumnsChange', { keys: next.map((c) => `${c.key}:${c.pinned ?? '-'}:${c.visible === false ? 'h' : 'v'}`) });
    setColumns(next);
  }, []);
  const dataSource = useMemo(() => (scenario === 'ssrm' ? makeDataSource() : undefined), []);

  const scenarioProps: Partial<SpreadsheetGridProps<Row>> = {};
  if (scenario === 'grouping') {
    scenarioProps.columns = columns.map((c) => (c.key === 'category' || c.key === 'status' ? { ...c, rowGroup: true } : c));
  }
  // ?nested=1 = 展開行の中に、タッチ操作を書いた別の表を置く(2.10.0)。
  if (scenario === 'detail' && params.get('nested') === '1') {
    scenarioProps.detailRow = { render: () => <NestedGrid />, height: 230 };
  } else if (scenario === 'detail') {
    scenarioProps.detailRow = {
      render: ({ row }) => (
        <div data-testid="detail-card" style={{ padding: 8 }}>
          <strong>詳細 {row.id}</strong>
          <input data-testid="detail-input" defaultValue={row.name} />
          <button type="button" onClick={() => log('detail-button', row.id)}>
            ボタン
          </button>
        </div>
      ),
      height: 120,
      isExpandable: (row) => row.id % 50 !== 0,
    };
    scenarioProps.onExpandedDetailRowKeysChange = (keys) => log('onExpandedDetailRowKeysChange', keys);
  }
  if (scenario === 'label') {
    scenarioProps.labelRow = {
      isLabelRow: (row) => row.isLabel === true,
      getLabel: (row) => row.label ?? '',
      sticky: true,
      height: 32,
    };
  }
  if (scenario === 'rowdrag') {
    scenarioProps.enableRowDrag = true;
    scenarioProps.isRowDraggable = (row) => row.id % 10 !== 0;
    scenarioProps.onRowMove = (p) => log('onRowMove', { rowKey: p.rowKey, from: p.fromIndex, to: p.toIndex, len: p.rows.length });
  }
  if (scenario === 'autoheight') {
    scenarioProps.autoHeight = true;
    scenarioProps.columns = columns.map((c) => (c.key === 'note' ? { ...c, autoHeight: true, wordBreak: 'auto-phrase' } : c));
    if (params.get('detail') === '1') {
      scenarioProps.detailRow = { render: ({ row }) => <div data-testid="detail-card">詳細 {row.id}</div>, height: 200 };
    }
  }
  if (scenario === 'height') {
    scenarioProps.height = '100%';
  }
  // 追加(1.6.0 / 列見出しの多段化): 列のグループ。固定の境目をまたぐグループ・入れ子・開閉(keep あり / なし)・中央 / 右寄せ。
  if (scenario === 'groups') {
    scenarioProps.columnGroups = HARNESS_COLUMN_GROUPS;
    scenarioProps.onColumnGroupOpenChange = (p) => log('onColumnGroupOpenChange', p);
  }
  // 追加(1.9.0 / ツリーデータ): ?s=tree(shared.ts の harnessTreeParent。&td=<数> で defaultOpenDepth)。
  if (scenario === 'tree') {
    const depth = params.get('td');
    scenarioProps.treeData = {
      getParentKey: harnessTreeParent,
      column: 'name',
      defaultOpenDepth: depth === null ? 'all' : Number(depth),
    };
    scenarioProps.onTreeRowOpenChange = (p) => log('onTreeRowOpenChange', p);
  }
  // 追加(1.8.0 / 変更の追跡。?tc=1): どのシナリオでも trackChanges を付ける(t-change-tracking)。
  if (params.get('tc') === '1') {
    scenarioProps.trackChanges = true;
    scenarioProps.onChangesChange = (summary) => log('onChangesChange', summary);
  }
  // 追加(1.10.0 / 入力行と Excel のキー。t-entry-row): ?tc=rows で行の追加と削除も追う、?nr=1 で入力行、?xk=1 で Excel のキー 7 つ。
  if (params.get('tc') === 'rows') {
    scenarioProps.trackChanges = { rows: true };
    scenarioProps.onChangesChange = (summary) => log('onChangesChange', summary);
  }
  if (params.get('nr') === '1') {
    scenarioProps.newRow = true;
  }
  if (params.get('xk') === '1') {
    scenarioProps.excelShortcuts = true;
  }
  // 追加(2.3.0 / ポップアップの差し替え口の 1 回目。t-popup-slots): ?ps=1 で renderCalendar・renderOption・optionHeight、
  //   ?ps=day で renderCalendarDay だけ。描いた回数は window.__psCalls。
  if (params.get('ps') === '1') {
    scenarioProps.renderCalendar = (ctx) => {
      window.__psCalls.calendar += 1;
      return <HarnessCalendar ctx={ctx} />;
    };
    scenarioProps.renderOption = (ctx) => {
      window.__psCalls.option += 1;
      return <HarnessOption ctx={ctx} />;
    };
    scenarioProps.optionHeight = 40;
  }
  if (params.get('ps') === 'day') {
    scenarioProps.renderCalendarDay = (day, ctx) => (
      <span className="hc-daynum" data-where={ctx.where}>
        {day.day}
        {day.today ? '•' : ''}
      </span>
    );
  }
  // 追加(2.4.0 / ポップアップの差し替え口の 2 回目。t-popup-slots-2): ?ps=2 で renderMenu・renderNoteEditor・renderFindBar、?ps=item で
  //   renderMenuItem だけ。`window.__psMenuDefault` に 'cell' / 'column' を入れると、そのメニューは undefined を返して内製の中身。
  if (params.get('ps') === '2') {
    scenarioProps.renderMenu = (ctx) => {
      window.__psCalls.menu += 1;
      return window.__psMenuDefault === ctx.menu ? undefined : <HarnessMenu ctx={ctx} />;
    };
    scenarioProps.renderNoteEditor = (ctx) => {
      window.__psCalls.note += 1;
      return harnessNote(ctx);
    };
    scenarioProps.renderFindBar = (ctx) => {
      window.__psCalls.find += 1;
      return harnessFind(ctx);
    };
  }
  if (params.get('ps') === 'item') {
    scenarioProps.renderMenuItem = (item, ctx) => {
      window.__psCalls.menuItem += 1;
      return item.name === 'copy' ? undefined : (
        <span className="hm-inner" data-menu={ctx.menu} data-name={item.name ?? ''} data-checked={String(item.checked)}>
          ★ {item.label}
        </span>
      );
    };
  }

  const contextItems = useCallback(
    (p: Parameters<NonNullable<SpreadsheetGridProps<Row>['getContextMenuItems']>>[0]): GridContextMenuItem[] => {
      log('getContextMenuItems', { type: p.target.type, rowIndex: p.target.rowIndex });
      // 追加(1.8.0): 変更の追跡の「変更を取り消す」(trackChanges が効いていなければ空)。
      return [
        ...p.revertItems,
        { kind: 'label', label: '操作' },
        { label: 'ログ', onSelect: () => log('ctx-select', p.target.rowIndex) },
        { kind: 'separator' },
        { label: '削除', danger: true, onSelect: () => log('ctx-delete', p.target.rowKey) },
      ];
    },
    [],
  );

  return (
    <SpreadsheetGrid<Row>
      ref={gridRef}
      rows={dataSource ? undefined : rows}
      dataSource={dataSource}
      columns={columns}
      onRowsChange={onRowsChange}
      onColumnsChange={onColumnsChange}
      rowKeyGetter={(row) => row.id}
      createRow={() => ({ ...makeRows(1, 999)[0], id: Date.now() + Math.floor(Math.random() * 1000), name: '' })}
      createOverflowColumn={(i) => ({ key: `extra${i}`, title: `追加 ${i}`, width: 100, editable: true })}
      enableRowSelection
      enableContextMenu
      getContextMenuItems={contextItems}
      onContextMenuOpen={(p) => log('onContextMenuOpen', p.target.type)}
      scrollHint={scenario === 'big' || scenario === 'ssrm' ? { hintColumn: 'name' } : undefined}
      showFilterChipBar
      onStateChange={(s: GridState) => log('onStateChange', s)}
      onFiltersChange={(f) => log('onFiltersChange', f)}
      onSortChange={(s) => log('onSortChange', s)}
      onRowSelectionChange={(m: RowSelectionModel) => log('onRowSelectionChange', { type: m.type, n: m.rowKeys.length })}
      onUndoRedoStateChange={(s) => log('onUndoRedoStateChange', s)}
      onScroll={(p) => log('onScroll', p)}
      onHoveredRowChange={(i) => log('onHoveredRowChange', i)}
      // 追加(G-1): セル操作の通知。
      onCellClick={(p) => log('onCellClick', { rowKey: p.rowKey, columnKey: p.columnKey, rowIndex: p.rowIndex, ctrl: p.event.ctrlKey })}
      onCellDoubleClick={(p) => {
        log('onCellDoubleClick', { rowKey: p.rowKey, columnKey: p.columnKey, type: p.event.type });
        if (window.__preventDblclick) {
          p.preventDefault();
        }
      }}
      onActiveCellChange={(c) => log('onActiveCellChange', c && { rowKey: c.rowKey, columnKey: c.columnKey, rowIndex: c.rowIndex })}
      onServerSideLoadError={(e, p) => log('onServerSideLoadError', { msg: String((e as Error)?.message ?? e), ...p })}
      onServerSideWriteError={(e, p) => log('onServerSideWriteError', { msg: String((e as Error)?.message ?? e), n: p.updates.length })}
      showCellOverflowTooltip
      localeText={lang === 'en' ? localeTextEn : undefined}
      height={scenario === 'height' ? undefined : 420}
      {...scenarioProps}
      {...extra}
      {...props}
    />
  );
}

// 追加(1.1.0 / AP-07): ダイアログの中のグリッド。?host=native は素の <dialog> を showModal() で開く(トップレイヤー)。
//   ?host=radixlike は Radix(shadcn/ui)の modal の Dialog と同じ振る舞いの模擬: role="dialog"(aria-modal なし)を translate で
//   真ん中に置き、body に pointer-events: none、外へのフォーカスは中へ戻し、外側の pointerdown を記録する(本物は閉じる)。
//   ?host=mantinelike は Mantine の Modal と同じ形の模擬(1.1.0 の見直し): position: fixed で pointer-events: none の inner の中に、
//   transform と overflow-y: auto と max-height を持つ section(role="dialog" + aria-modal)。section の中ではポップアップが枠で切れる。
function DialogHost() {
  const host = params.get('host') ?? 'native';
  const dialogRef = useRef<HTMLDialogElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (host === 'native') {
      dialogRef.current?.showModal();
      return undefined;
    }
    const content = contentRef.current;
    if (!content) return undefined;
    const previous = document.body.style.pointerEvents;
    document.body.style.pointerEvents = 'none';
    const onFocusIn = (event: FocusEvent) => {
      if (event.target instanceof Node && !content.contains(event.target)) {
        window.__events.push({ type: 'dialog-focus-outside', t: performance.now() });
        content.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !content.contains(event.target)) {
        window.__events.push({ type: 'dialog-pointer-outside', t: performance.now() });
      }
    };
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.body.style.pointerEvents = previous;
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [host]);
  const grid = <GridHost which={1} extra={{ height: 360 }} />;
  if (host === 'mantinelike') {
    return (
      <div>
        <div style={{ position: 'fixed', inset: 0, background: 'rgb(0 0 0 / 0.4)', zIndex: 199 }} />
        <div
          data-testid="host-layer"
          style={{
            position: 'fixed',
            width: '100%',
            top: 0,
            bottom: 0,
            zIndex: 200,
            pointerEvents: 'none',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'flex-start',
            paddingTop: 40,
            boxSizing: 'border-box',
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            tabIndex={-1}
            data-testid="host-dialog"
            style={{
              pointerEvents: 'all',
              transform: 'translateY(0)',
              overflowY: 'auto',
              maxHeight: 300,
              width: 960,
              maxWidth: '95vw',
              padding: 16,
              boxSizing: 'border-box',
              background: '#fff',
            }}
          >
            {grid}
          </section>
        </div>
      </div>
    );
  }
  if (host === 'native') {
    return (
      <dialog ref={dialogRef} data-testid="host-dialog" style={{ width: 960, maxWidth: '95vw', padding: 16 }}>
        {grid}
      </dialog>
    );
  }
  return (
    <div
      ref={contentRef}
      role="dialog"
      tabIndex={-1}
      data-testid="host-dialog"
      style={{
        position: 'fixed',
        left: '50%',
        top: '50%',
        translate: '-50% -50%',
        width: 960,
        maxWidth: '95vw',
        padding: 16,
        background: '#fff',
        boxShadow: '0 8px 32px rgb(0 0 0 / 0.3)',
        pointerEvents: 'auto',
        zIndex: 50,
      }}
    >
      {grid}
    </div>
  );
}

function App() {
  const [mounted, setMounted] = useState(true);
  const [activityVisible, setActivityVisible] = useState(true);
  useEffect(() => {
    window.__mount = (on) => setMounted(on);
    window.__activity = (visible) => setActivityVisible(visible);
  }, []);
  let body: ReactNode;
  if (scenario === 'two') {
    body = (
      <div style={{ display: 'flex', gap: 8 }}>
        <div style={{ flex: 1 }}>
          <GridHost which={1} />
        </div>
        <div style={{ flex: 1 }}>
          <GridHost which={2} extra={{ theme: 'dark', density: 'compact' }} />
        </div>
      </div>
    );
  } else if (scenario === 'dialog') {
    body = <DialogHost />;
  } else if (scenario === 'height') {
    body = (
      <div className="parent-fixed">
        <GridHost which={1} />
      </div>
    );
  } else {
    body = <GridHost which={1} />;
  }
  return (
    <div>
      {mounted ? <Activity mode={activityVisible ? 'visible' : 'hidden'}>{body}</Activity> : <div data-testid="unmounted">unmounted</div>}
    </div>
  );
}

const root = createRoot(mountPoint(shadowCss));
root.render(strict ? <StrictMode><App /></StrictMode> : <App />);