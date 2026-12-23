import type {
  GridCalendarContext,
  GridCalendarDay,
  GridFindBarContext,
  GridMenuActionItem,
  GridMenuContext,
  GridNoteEditorContext,
  GridOptionContext,
} from '@ishibashi0112/spreadsheet-grid';
import type { Deal, Person } from './data';

const btn = 'rounded px-2 py-1 text-xs hover:bg-teal-50 disabled:opacity-40 dark:hover:bg-slate-700';

export const renderCalendar = (ctx: GridCalendarContext) => {
  const tab = ctx.focusable ? 0 : -1;
  return (
    <div className="my-cal w-60 p-2 text-slate-800 dark:text-slate-100">
      <header className="mb-1 flex items-center justify-between">
        <button type="button" className={btn} tabIndex={tab} aria-label={ctx.texts.previous} onClick={() => ctx.navigate(-1)}>‹</button>
        <button type="button" className={`${btn} font-bold`} tabIndex={tab} aria-label={ctx.texts.changeView} onClick={ctx.drillUp}>{ctx.title}</button>
        <button type="button" className={btn} tabIndex={tab} aria-label={ctx.texts.next} onClick={() => ctx.navigate(1)}>›</button>
      </header>
      {ctx.view === 'days' ? (
        <div className="grid grid-cols-7 text-center text-xs">
          {ctx.weekdays.map((w) => <span key={w} className="text-slate-400">{w}</span>)}
          {ctx.days.map((day) => (
            <button
              key={day.key}
              type="button"
              tabIndex={tab}
              aria-label={day.label}
              aria-pressed={day.selected}
              className={`rounded py-1 hover:bg-teal-100 dark:hover:bg-teal-900 ${day.inMonth ? '' : 'opacity-30'} ${day.today ? 'ring-1 ring-teal-500' : ''} ${day.selected ? 'bg-teal-600 text-white' : ''}`}
              onClick={() => ctx.chooseDay(day.key)}
            >
              {day.day}
            </button>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1">
          {(ctx.view === 'months' ? ctx.months : ctx.years).map((cell) => (
            <button key={cell.value} type="button" tabIndex={tab} className={btn} aria-pressed={cell.selected} onClick={() => (ctx.view === 'months' ? ctx.chooseMonth(cell.value) : ctx.chooseYear(cell.value))}>
              {cell.label}
            </button>
          ))}
        </div>
      )}
      <footer className="mt-1 flex justify-between">
        <button type="button" className={btn} tabIndex={tab} onClick={ctx.chooseToday}>{ctx.texts.today}</button>
        <button type="button" className={btn} tabIndex={tab} onClick={ctx.clear}>{ctx.texts.clear}</button>
      </footer>
    </div>
  );
};

export const renderCalendarDay = (day: GridCalendarDay) => (
  <span className="relative">
    {day.day}
    {day.key.endsWith('-15') ? <i className="closed-dot absolute -right-1 -top-1 h-1 w-1 rounded-full bg-red-500" /> : null}
  </span>
);

export const renderOption = (ctx: GridOptionContext) => {
  const person = ctx.option.data as Person | undefined;
  return (
    <span className="my-option flex items-center gap-2" data-active={ctx.active} data-selected={ctx.selected}>
      <span className="h-3 w-3 rounded-full" style={{ background: person?.color ?? '#94a3b8' }} />
      <span className="flex-1">
        {ctx.option.label}
        {person ? <small className="ml-2 text-slate-400">{person.team}</small> : null}
      </span>
      {ctx.selected ? <span aria-hidden="true">✓</span> : null}
    </span>
  );
};

const menuButton = (item: GridMenuActionItem) => (
  <button
    key={item.id}
    type="button"
    role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
    aria-checked={item.checked}
    disabled={item.disabled}
    title={item.hint}
    className="flex w-full items-center justify-between gap-4 rounded px-2 py-1 text-left text-sm hover:bg-teal-50 focus:bg-teal-100 focus:outline-none disabled:opacity-40 dark:hover:bg-slate-700 dark:focus:bg-slate-600"
    onClick={() => item.select()}
  >
    <span className={item.danger ? 'text-red-600' : undefined}>{item.checked ? '● ' : ''}{item.label}</span>
    {item.shortcut ? <kbd className="text-xs text-slate-400">{item.shortcut}</kbd> : null}
  </button>
);
const fullMenu = (ctx: GridMenuContext<Deal>) => (
  <div className="my-menu min-w-52 p-1 text-slate-800 dark:text-slate-100">
    <div className="px-2 py-1 text-xs text-slate-400">{ctx.title}</div>
    {ctx.items.map((item) => {
      switch (item.kind) {
        case 'separator': return <hr key={item.id} className="my-1 border-slate-200 dark:border-slate-700" />;
        case 'label': return <div key={item.id} className="px-2 text-xs text-slate-400">{item.label}</div>;
        case 'custom': return <div key={item.id}>{item.content}</div>;
        case 'submenu': return (
          <div key={item.id} role="group" className="border-l-2 border-teal-500 pl-1">
            {item.items.map((sub) => (sub.kind === 'action' ? menuButton(sub) : null))}
          </div>
        );
        default: return menuButton(item);
      }
    })}
  </div>
);
/** 列メニューだけまるごと描き、右クリックは renderMenuItem に任せる */
export const renderColumnMenu = (ctx: GridMenuContext<Deal>) => (ctx.menu === 'column' ? fullMenu(ctx) : undefined);
export const renderAllMenus = (ctx: GridMenuContext<Deal>) => fullMenu(ctx);

export const renderMenuItem = (item: GridMenuActionItem) => (
  <span className="my-item flex w-full items-center gap-2">
    <span className="w-4 text-center" aria-hidden="true">{item.danger ? '✕' : '・'}</span>
    <span className={item.danger ? 'flex-1 text-red-600' : 'flex-1'}>{item.label}</span>
    {item.shortcut ? <kbd className="text-xs text-slate-400">{item.shortcut}</kbd> : null}
  </span>
);

export const renderNoteEditor = (ctx: GridNoteEditorContext) => (
  <div className="my-note w-64 p-2 text-sm text-slate-800 dark:text-slate-100">
    <strong>{ctx.texts.title}</strong> <span className="text-slate-400">{ctx.cellLabel}</span>
    {ctx.input}
    <div className="mt-1 flex justify-end gap-1">
      {ctx.hasNote && !ctx.readOnly ? <button type="button" className={btn} onClick={() => ctx.remove()}>{ctx.texts.delete}</button> : null}
      <button type="button" className={btn} onClick={() => ctx.cancel()}>{ctx.texts.close}</button>
      {ctx.readOnly ? null : <button type="button" className={`${btn} bg-teal-600 text-white`} onClick={() => ctx.save()}>{ctx.texts.save}</button>}
    </div>
  </div>
);

export const renderFindBar = (ctx: GridFindBarContext) => (
  <div className="my-find flex flex-col gap-1 p-1 text-sm">
    <div className="flex items-center gap-1">
      {ctx.replace ? <button type="button" className={btn} aria-label={ctx.replace.texts.toggle} aria-expanded={ctx.replace.open} onClick={() => ctx.replace?.toggle()}>{ctx.replace.open ? '▾' : '▸'}</button> : null}
      {ctx.input}
      <span className="my-find-count min-w-14 text-xs">{ctx.countText}</span>
      <button type="button" className={btn} aria-label={ctx.texts.previous} onClick={() => ctx.prev()}>↑</button>
      <button type="button" className={btn} aria-label={ctx.texts.next} onClick={() => ctx.next()}>↓</button>
      <button type="button" className={btn} aria-label={ctx.texts.close} onClick={() => ctx.close()}>×</button>
    </div>
    {ctx.replace?.open ? (
      <div className="flex flex-wrap items-center gap-1">
        {ctx.replace.input}
        <button type="button" className={btn} disabled={!ctx.replace.canReplace} onClick={() => ctx.replace?.replace()}>{ctx.replace.texts.replace}</button>
        <button type="button" className={btn} onClick={() => ctx.replace?.replaceAll()}>{ctx.replace.texts.replaceAll}</button>
        <label className="text-xs"><input type="checkbox" checked={ctx.replace.scope.enabled} onChange={(e) => ctx.replace?.scope.set(e.currentTarget.checked)} /> {ctx.replace.texts.inSelection}</label>
        {ctx.replace.message ? <span className="my-replace-msg text-xs">{ctx.replace.message}</span> : null}
      </div>
    ) : null}
  </div>
);
