'use client';

// ポップアップの中身を描く口の 2 回目のデモ(2.4.0): 作業の一覧。「項目の中身」は renderMenuItem で右クリックのメニューと
//   列メニューの項目にアイコンとキーを描く(ボタン・役割・キー操作は内製のメニューのまま)。「まるごと」は renderMenu で
//   メニューの中身を、renderNoteEditor でメモの画面を、renderFindBar で検索バーを一から描く(枠・位置・開け閉め・入力欄・
//   キーはグリッドのまま)。色はグリッドのトークン(--ssg-*)で付けるので、ライトとダークの両方で表と同じ色になる。
import { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowDownUp,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  ArrowUpToLine,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Columns3,
  Copy,
  Eraser,
  Filter,
  Group,
  ListFilter,
  MoveHorizontal,
  PanelLeft,
  PanelRight,
  PinOff,
  Replace,
  RotateCcw,
  Scissors,
  Search,
  StickyNote,
  Trash2,
  Undo2,
  Ungroup,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  SpreadsheetGrid,
  type GridCellNote,
  type GridColumn,
  type GridFindBarContext,
  type GridMenuActionItem,
  type GridMenuContext,
  type GridMenuItemName,
  type GridNoteEditorContext,
} from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { trDeep } from '@/lib/demo-text';
import { useT } from '@/lib/use-lang';
import type { Lang } from '@/lib/i18n';

type Task = { id: number; task: string; owner: string; due: string; progress: number };

type Mode = 'default' | 'items' | 'whole';

const TASKS: [string, string, string, number][] = [
  ['見積書の作成', '佐藤', '2026-12-04', 80],
  ['仕入れ先への発注', '鈴木', '2026-12-10', 30],
  ['検品の手順書', '高橋', '2026-11-28', 100],
  ['在庫の棚卸し', '田中', '2026-12-05', 60],
  ['請求書の送付', '伊藤', '2026-12-15', 0],
  ['出荷の手配', '渡辺', '2026-12-08', 45],
];

const EN_WORDS: Record<string, string> = {
  見積書の作成: 'Write the quote',
  仕入れ先への発注: 'Order from suppliers',
  検品の手順書: 'Inspection manual',
  在庫の棚卸し: 'Stocktaking',
  請求書の送付: 'Send invoices',
  出荷の手配: 'Arrange shipping',
  佐藤: 'Sato',
  鈴木: 'Suzuki',
  高橋: 'Takahashi',
  田中: 'Tanaka',
  伊藤: 'Ito',
  渡辺: 'Watanabe',
  作業: 'Task',
  担当: 'Owner',
  期限: 'Due',
  進み具合: 'Progress',
};

const buildRows = (lang: Lang): Task[] =>
  trDeep(
    lang,
    TASKS.map(([task, owner, due, progress], i) => ({ id: i + 1, task, owner, due, progress })),
    EN_WORDS,
  );

const buildColumns = (lang: Lang): GridColumn<Task>[] => {
  const columns: GridColumn<Task>[] = [
    { key: 'task', title: '作業', width: 170, editor: { type: 'text' } },
    { key: 'owner', title: '担当', width: 110, editor: { type: 'text' } },
    { key: 'due', title: '期限', width: 120, editor: { type: 'date' } },
    {
      key: 'progress',
      title: '進み具合',
      width: 100,
      align: 'right',
      editor: { type: 'number', min: 0, max: 100 },
      valueFormatter: ({ value }) => `${String(value)}%`,
    },
  ];
  return trDeep(lang, columns, EN_WORDS);
};

// 組み込みの項目の名前 → アイコン(足した項目と名前の無い項目はアイコンなし)。
const ICONS: Partial<Record<GridMenuItemName, LucideIcon>> = {
  cut: Scissors,
  copy: Copy,
  paste: ClipboardPaste,
  insertRowAbove: ArrowUpToLine,
  insertRowBelow: ArrowDownToLine,
  deleteRows: Trash2,
  clearContents: Eraser,
  note: StickyNote,
  noteDelete: Trash2,
  filterByValue: ListFilter,
  sortAscending: ArrowUpNarrowWide,
  sortDescending: ArrowDownWideNarrow,
  revertChanges: Undo2,
  filter: Filter,
  manageSort: ArrowDownUp,
  manageFilters: ListFilter,
  groupBy: Group,
  ungroup: Ungroup,
  pinNone: PinOff,
  pinLeft: PanelLeft,
  pinRight: PanelRight,
  autosize: MoveHorizontal,
  autosizeAll: MoveHorizontal,
  columns: Columns3,
  resetColumns: RotateCcw,
};

const hover = 'hover:bg-[var(--ssg-panel-hover-bg)] focus-visible:bg-[var(--ssg-panel-hover-bg)] focus-visible:outline-none';

// 押せる項目の中身(アイコン・名前・選んでいる印・キー)。renderMenuItem と、まるごとのメニューのボタンの中で使う。
function renderMenuItem(item: GridMenuActionItem) {
  const Icon = item.name ? ICONS[item.name] : undefined;
  return (
    <span className="flex w-full min-w-0 items-center gap-2">
      <span aria-hidden="true" className="grid size-4 shrink-0 place-items-center text-[var(--ssg-panel-text-muted)]">
        {Icon ? <Icon size={14} /> : item.icon}
      </span>
      <span className={['min-w-0 flex-1 truncate', item.danger ? 'text-[var(--ssg-danger)]' : ''].join(' ')}>{item.label}</span>
      {item.checked ? <Check aria-hidden="true" size={14} className="shrink-0 text-[var(--ssg-panel-accent)]" /> : null}
      {item.shortcut ? (
        <kbd className="shrink-0 rounded border border-[var(--ssg-panel-border)] px-1 font-sans text-[10.5px] text-[var(--ssg-panel-text-muted)]">
          {item.shortcut}
        </kbd>
      ) : null}
    </span>
  );
}

function MenuButton({ item }: { item: GridMenuActionItem }) {
  return (
    <button
      type="button"
      role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
      aria-checked={item.checked}
      disabled={item.disabled}
      title={item.hint}
      onClick={item.select}
      className={['flex w-full items-center rounded-md px-2 py-1.5 text-left disabled:opacity-40', hover].join(' ')}
    >
      {renderMenuItem(item)}
    </button>
  );
}

// メニューの中身まるごと: 見出しに列の名前(右クリックのメニューは読み上げの名前)、列の固定は 3 つのアイコンを横に並べる。
function renderMenu(ctx: GridMenuContext<Task>) {
  return (
    <div className="flex min-w-[230px] flex-col text-[13px]">
      <div className="px-2 pb-1.5 text-[11px] font-semibold tracking-wide text-[var(--ssg-panel-text-muted)]">{ctx.title}</div>
      {ctx.items.map((item) => {
        switch (item.kind) {
          case 'separator':
            return <div key={item.id} role="separator" className="mx-1 my-1 h-px bg-[var(--ssg-panel-border)]" />;
          case 'label':
            return (
              <div key={item.id} className="px-2 pt-1 text-[11px] text-[var(--ssg-panel-text-muted)]">
                {item.label}
              </div>
            );
          case 'custom':
            return <div key={item.id}>{item.content}</div>;
          case 'submenu':
            return (
              <div key={item.id} role="group" aria-label={item.label} title={item.hint} className="flex items-center gap-2 px-2 py-1">
                <span className="flex-1">{item.label}</span>
                <span className="flex gap-0.5 rounded-md border border-[var(--ssg-panel-border)] p-0.5">
                  {item.items.map((sub) => {
                    if (sub.kind !== 'action') return null;
                    const Icon = sub.name ? ICONS[sub.name] : undefined;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={sub.checked ?? false}
                        aria-label={typeof sub.label === 'string' ? sub.label : undefined}
                        title={typeof sub.label === 'string' ? sub.label : undefined}
                        disabled={sub.disabled}
                        onClick={sub.select}
                        className={[
                          'grid size-6 place-items-center rounded disabled:opacity-40',
                          sub.checked ? 'bg-[var(--ssg-panel-accent)] text-[var(--ssg-panel-bg)]' : hover,
                        ].join(' ')}
                      >
                        {Icon ? <Icon size={14} /> : sub.label}
                      </button>
                    );
                  })}
                </span>
              </div>
            );
          default:
            return <MenuButton key={item.id} item={item} />;
        }
      })}
    </div>
  );
}

// メモの画面の中身: 付箋の色の見出し。入力欄はグリッドのもの(ctx.input)を置く。
function renderNoteEditor(ctx: GridNoteEditorContext) {
  const button = ['rounded-md px-2.5 py-1 text-[12px]', hover].join(' ');
  return (
    <div className="flex w-[280px] flex-col gap-2 text-[13px]">
      <div className="-mx-2.5 -mt-2.5 flex items-center gap-2 rounded-t-[9px] bg-amber-100 px-2.5 py-1.5 text-amber-900 dark:bg-amber-950 dark:text-amber-100">
        <StickyNote aria-hidden="true" size={14} />
        <span className="font-semibold">{ctx.texts.title}</span>
        <span className="truncate text-[12px] opacity-75">{ctx.cellLabel}</span>
      </div>
      {ctx.input}
      <div className="flex items-center gap-1">
        {ctx.hasNote && !ctx.readOnly ? (
          <button type="button" className={[button, 'text-[var(--ssg-danger)]'].join(' ')} onClick={ctx.remove}>
            {ctx.texts.delete}
          </button>
        ) : null}
        <span className="flex-1" />
        <button type="button" className={button} onClick={ctx.cancel}>
          {ctx.texts.close}
        </button>
        {ctx.readOnly ? null : (
          <button
            type="button"
            className="rounded-md bg-[var(--ssg-panel-accent)] px-2.5 py-1 text-[12px] font-semibold text-[var(--ssg-panel-bg)]"
            onClick={ctx.save}
          >
            {ctx.texts.save}
          </button>
        )}
      </div>
    </div>
  );
}

// 検索バーの中身: 虫めがね・入力欄・件数・↑↓×、置換の段は下に。入力欄はグリッドのもの(ctx.input / ctx.replace.input)。
function renderFindBar(ctx: GridFindBarContext) {
  const icon = ['grid size-6 shrink-0 place-items-center rounded-md disabled:opacity-40', hover].join(' ');
  const replace = ctx.replace;
  return (
    <div className="flex flex-col gap-1.5 py-0.5">
      <div className="flex items-center gap-1">
        {replace ? (
          <button
            type="button"
            className={icon}
            aria-label={replace.texts.toggle}
            title={replace.texts.toggleHint}
            aria-expanded={replace.open}
            onClick={replace.toggle}
          >
            <Replace aria-hidden="true" size={14} />
          </button>
        ) : (
          <Search aria-hidden="true" size={14} className="mx-1 shrink-0 text-[var(--ssg-panel-text-muted)]" />
        )}
        {ctx.input}
        <span
          className={[
            'min-w-12 shrink-0 text-right text-[11.5px] tabular-nums',
            ctx.query !== '' && !ctx.searching && ctx.count === 0 ? 'text-[var(--ssg-danger)]' : 'text-[var(--ssg-panel-text-muted)]',
          ].join(' ')}
        >
          {ctx.countText}
        </span>
        <button type="button" className={icon} aria-label={ctx.texts.previous} title={ctx.texts.previousHint} disabled={ctx.count === 0} onClick={ctx.prev}>
          <ChevronUp aria-hidden="true" size={14} />
        </button>
        <button type="button" className={icon} aria-label={ctx.texts.next} title={ctx.texts.nextHint} disabled={ctx.count === 0} onClick={ctx.next}>
          <ChevronDown aria-hidden="true" size={14} />
        </button>
        <button type="button" className={icon} aria-label={ctx.texts.close} title={ctx.texts.closeHint} onClick={ctx.close}>
          <X aria-hidden="true" size={14} />
        </button>
      </div>
      {replace?.open ? (
        <div className="flex flex-col gap-1 border-t border-[var(--ssg-panel-border)] pt-1.5 pl-7">
          <div className="flex items-center gap-1">
            {replace.input}
            <button
              type="button"
              className={['rounded-md px-2 py-0.5 text-[12px] disabled:opacity-40', hover].join(' ')}
              title={replace.texts.replaceHint}
              disabled={!replace.canReplace}
              onClick={replace.replace}
            >
              {replace.texts.replace}
            </button>
            <button
              type="button"
              className={['rounded-md px-2 py-0.5 text-[12px] disabled:opacity-40', hover].join(' ')}
              disabled={replace.running || ctx.count === 0}
              onClick={replace.replaceAll}
            >
              {replace.texts.replaceAll}
            </button>
          </div>
          <label className="flex items-center gap-1.5 text-[12px] text-[var(--ssg-panel-text-muted)]">
            <input type="checkbox" checked={replace.scope.enabled} onChange={(event) => replace.scope.set(event.currentTarget.checked)} />
            {replace.texts.inSelection}
          </label>
          {replace.message ? <span className="text-[12px] text-[var(--ssg-panel-text-muted)]">{replace.message}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

export function PopupSlotsMenusDemo() {
  const { lang, t } = useT();
  const [rows, setRows] = useState<Task[]>(() => buildRows(lang));
  const columns = useMemo(() => buildColumns(lang), [lang]);
  const [notes, setNotes] = useState<GridCellNote[]>(() => [
    { rowKey: 1, columnKey: 'owner', text: t('12/9 まで不在。代わりは鈴木さん', 'Away until 12/9. Suzuki covers') },
  ]);
  const [mode, setMode] = useState<Mode>('whole');
  const modes: { value: Mode; label: string }[] = [
    { value: 'default', label: t('既定', 'Default') },
    { value: 'items', label: t('項目の中身', 'Item contents') },
    { value: 'whole', label: t('まるごと', 'Whole contents') },
  ];

  return (
    <div className="not-prose flex flex-col gap-2">
      <div role="radiogroup" aria-label={t('描き方', 'Rendering')} className="flex flex-wrap gap-1 text-sm">
        {modes.map((item) => (
          <button
            key={item.value}
            type="button"
            role="radio"
            aria-checked={mode === item.value}
            onClick={() => setMode(item.value)}
            className={[
              'rounded-full border px-3 py-1',
              mode === item.value ? 'border-fd-primary bg-fd-primary text-fd-primary-foreground' : 'border-fd-border hover:bg-fd-accent',
            ].join(' ')}
          >
            {item.label}
          </button>
        ))}
      </div>
      <SpreadsheetGrid
        rows={rows}
        onRowsChange={setRows}
        columns={columns}
        theme="class"
        localeText={lang === 'en' ? localeTextEn : undefined}
        rowKeyGetter={(row) => row.id}
        height={260}
        enableContextMenu="standard"
        cellNotes={notes}
        onCellNotesChange={setNotes}
        find={{ replace: true }}
        renderMenuItem={mode === 'items' ? renderMenuItem : undefined}
        renderMenu={mode === 'whole' ? renderMenu : undefined}
        renderNoteEditor={mode === 'whole' ? renderNoteEditor : undefined}
        renderFindBar={mode === 'whole' ? renderFindBar : undefined}
      />
      <p className="text-sm text-fd-muted-foreground">
        {t(
          'セルを右クリック・列見出しの ⋮・セルで Shift+F2(メモ)・表で Ctrl+F(検索。Ctrl+H で置換の段)を試してください。',
          'Try right-clicking a cell, the ⋮ in a column header, Shift+F2 in a cell (note), and Ctrl+F in the table (find; Ctrl+H opens the replace row).',
        )}
      </p>
    </div>
  );
}