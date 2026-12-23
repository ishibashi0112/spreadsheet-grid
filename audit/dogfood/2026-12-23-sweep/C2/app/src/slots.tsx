import { For, Show, createSignal } from 'solid-js'
import type { GridCalendarContext, GridCalendarDay, GridFilterContext, GridFindBarContext, GridMenuActionItem, GridMenuContext, GridNoteEditorContext, GridOptionContext } from '@ishibashi0112/spreadsheet-grid-solid'
import { PEOPLE } from './data'

// 口の中身から読む、グリッドの外の signal
export const [accent, setAccent] = createSignal('赤')
export const [slotMode, setSlotMode] = createSignal<'full' | 'item'>('full')
const closed = new Set(['2027-01-01', '2027-01-02', '2027-01-03'])

export const Calendar = (props: { ctx: GridCalendarContext }) => {
  const tab = () => (props.ctx.focusable ? 0 : -1)
  return (
    <div class="my-cal" data-my="calendar" data-accent={accent()}>
      <header>
        <button type="button" tabindex={tab()} aria-label={props.ctx.texts.previous} onClick={() => props.ctx.navigate(-1)}>‹</button>
        <button type="button" data-my-title tabindex={tab()} aria-label={props.ctx.texts.changeView} onClick={() => props.ctx.drillUp()}>{props.ctx.title}</button>
        <button type="button" tabindex={tab()} aria-label={props.ctx.texts.next} onClick={() => props.ctx.navigate(1)}>›</button>
      </header>
      <Show when={props.ctx.view === 'days'} fallback={
        <div class="my-cells">
          <For each={props.ctx.view === 'months' ? props.ctx.months : props.ctx.years}>
            {(c) => <button type="button" tabindex={tab()} aria-pressed={c.selected ? 'true' : 'false'} onClick={() => (props.ctx.view === 'months' ? props.ctx.chooseMonth(c.value) : props.ctx.chooseYear(c.value))}>{c.label}</button>}
          </For>
        </div>}>
        <div class="my-days">
          <For each={props.ctx.weekdays}>{(w) => <span>{w}</span>}</For>
          <For each={props.ctx.days}>
            {(d) => <button type="button" data-day={d.key} tabindex={tab()} aria-label={d.label} aria-pressed={d.selected ? 'true' : 'false'} class={{ out: !d.inMonth, closed: closed.has(d.key) }} onClick={() => props.ctx.chooseDay(d.key)}>{d.day}</button>}
          </For>
        </div>
      </Show>
      <footer>
        <button type="button" tabindex={tab()} onClick={() => props.ctx.chooseToday()}>{props.ctx.texts.today}</button>
        <button type="button" tabindex={tab()} onClick={() => props.ctx.clear()}>{props.ctx.texts.clear}</button>
        <span data-my-accent>{accent()}</span>
      </footer>
    </div>
  )
}
export const calendarDay = (day: GridCalendarDay) => <>{day.day}{closed.has(day.key) ? <span class="dot" data-my-dot>{accent()}</span> : null}</>

export const option = (ctx: GridOptionContext) => {
  if (ctx.list === 'time') return <span data-my="time">{ctx.option.label}</span>
  const p = () => ctx.option.data as { color: string; team: string } | undefined
  return (
    <span class="my-opt" data-my="option" data-active={ctx.active ? 'true' : 'false'}>
      <span class="sw" style={{ background: p()?.color ?? '#ccc' }} />
      <span>{ctx.option.label}<small>{p()?.team ?? ctx.columnKey}<i data-my-accent>{accent()}</i></small></span>
      {ctx.selected ? <b>✓</b> : null}
    </span>
  )
}
const ItemButton = (props: { item: GridMenuActionItem }) => (
  <button type="button" data-item={props.item.name ?? props.item.id} role={props.item.checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={props.item.checked === undefined ? undefined : props.item.checked ? 'true' : 'false'}
    disabled={props.item.disabled} class={{ danger: !!props.item.danger }} onClick={() => props.item.select()}>
    {props.item.label}{props.item.shortcut ? <kbd>{props.item.shortcut}</kbd> : null}
  </button>
)
export const Menu = <T extends object>(props: { ctx: GridMenuContext<T> }) => (
  <div class="my-menu" data-my="menu">
    <div class="my-menu-t">{props.ctx.title}<i data-my-accent>{accent()}</i></div>
    <For each={props.ctx.items}>
      {(item) => {
        switch (item.kind) {
          case 'separator': return <hr />
          case 'label': return <div>{item.label}</div>
          case 'custom': return <div>{item.content}</div>
          case 'submenu': return <div role="group" aria-label={item.label} class="my-sub"><For each={item.items}>{(s) => (s.kind === 'action' ? <ItemButton item={s} /> : null)}</For></div>
          default: return <ItemButton item={item} />
        }
      }}
    </For>
  </div>
)
export const menuItem = (item: GridMenuActionItem) => <span class="mi" data-my="menuitem"><span class={item.danger ? 'danger' : undefined}>{item.label}</span>{item.shortcut ? <kbd>{item.shortcut}</kbd> : null}<i data-my-accent>{accent()}</i></span>
export const noteEditor = (ctx: GridNoteEditorContext) => (
  <div class="my-note" data-my="note">
    <strong>{ctx.texts.title}</strong> {ctx.cellLabel} <i data-my-accent>{accent()}</i>
    {ctx.input}
    {ctx.hasNote && !ctx.readOnly ? <button type="button" data-note="del" onClick={() => ctx.remove()}>{ctx.texts.delete}</button> : null}
    <button type="button" data-note="cancel" onClick={() => ctx.cancel()}>{ctx.texts.close}</button>
    {ctx.readOnly ? null : <button type="button" data-note="save" onClick={() => ctx.save()}>{ctx.texts.save}</button>}
  </div>
)
export const findBar = (ctx: GridFindBarContext) => (
  <div class="my-find" data-my="find">
    {ctx.replace ? <button type="button" data-find="toggle" aria-expanded={ctx.replace.open ? 'true' : 'false'} onClick={() => ctx.replace?.toggle()}>{ctx.replace.texts.toggle}</button> : null}
    {ctx.input}
    <span data-find="count">{ctx.countText}</span><i data-my-accent>{accent()}</i>
    <button type="button" data-find="prev" aria-label={ctx.texts.previous} onClick={() => ctx.prev()}>↑</button>
    <button type="button" data-find="next" aria-label={ctx.texts.next} onClick={() => ctx.next()}>↓</button>
    <button type="button" data-find="close" aria-label={ctx.texts.close} onClick={() => ctx.close()}>×</button>
    <Show when={ctx.replace?.open}>
      <div class="my-rep">
        {ctx.replace?.input}
        <button type="button" data-find="rep" disabled={!ctx.replace?.canReplace} onClick={() => ctx.replace?.replace()}>{ctx.replace?.texts.replace}</button>
        <button type="button" data-find="repall" onClick={() => ctx.replace?.replaceAll()}>{ctx.replace?.texts.replaceAll}</button>
        <label><input type="checkbox" data-find="scope" checked={ctx.replace?.scope.enabled} onChange={(e) => { const wanted = e.currentTarget.checked; e.currentTarget.checked = !wanted; ctx.replace?.scope.set(wanted) }} />{ctx.replace?.texts.inSelection}</label>
        {ctx.replace?.message ? <span data-find="msg">{ctx.replace.message}</span> : null}
      </div>
    </Show>
  </div>
)
export const StatusFilter = (props: { ctx: GridFilterContext }) => {
  const sel = () => (props.ctx.value ?? []) as string[]
  const toggle = (v: string) => { const n = sel().includes(v) ? sel().filter((x) => x !== v) : [...sel(), v]; if (n.length) props.ctx.apply(n); else props.ctx.clear() }
  return (
    <div class="chips" data-my="statusFilter"><i data-my-accent>{accent()}</i>
      <For each={props.ctx.options?.items}>{(o) => <button type="button" data-chip={o.value} aria-pressed={sel().includes(o.value) ? 'true' : 'false'} onClick={() => toggle(o.value)}>{o.label}</button>}</For>
    </div>
  )
}
export const CostFilter = (props: { ctx: GridFilterContext }) => (
  <div data-my="costFilter" class="costf"><strong>{props.ctx.title}</strong>
    <input type="range" aria-label={props.ctx.title} min={0} max={200000} step={10000} value={Number(props.ctx.draft ?? 0)} onInput={(e) => props.ctx.setDraft(Number(e.currentTarget.value))} />
    <output>{Number(props.ctx.draft ?? 0)}</output>
    {props.ctx.footer}
  </div>
)
export const PERSON_DATA = PEOPLE
