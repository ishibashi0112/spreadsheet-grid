// dateSet の列フィルターの条件の日付の入力欄(自由入力 + カレンダーのボタン + 日 → 月 → 年のカレンダー)。React 版の
//   view/FilterDateField.tsx と同じ DOM と class。
//   - 文字は '2026/7/1' などの書き方を受け、Enter / フォーカスが外れたときに 'YYYY-MM-DD' へそろえて知らせます(読めない入力は
//     赤い枠のまま確定しない)。
//   - カレンダーは入力欄の下に開き(ポップオーバーの中)、日 / 今日 / クリアで確定して閉じます。開いている間は、入力欄の外の
//     押下で閉じます(ポップオーバーが押下の伝播を止めるので、document の capture 相で見る)。
//   - renderFilterDateInput(利用側の部品)を渡したときは使いません。
import type { JSX } from '@solidjs/web';
import { For, Show, createEffect, createMemo, createSignal, createUniqueId, onCleanup, untrack } from 'solid-js';
import {
  buildCalendarDayCells,
  buildYearGrid,
  formatFilterDateDisplay,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/datePickerCalendar';
import {
  buildCalendarContext,
  calendarDayContent,
  calendarDayLabel,
  formatCalendarTitle,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/calendarContext';
import { FILTER_DATE_ERROR_DELAY_MS, createFilterDateFieldController } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/filterDateFieldController';
import { createFilterDateFocusKeeper } from '@ishibashi0112/spreadsheet-grid-core/internal/utils/filterDateFocus';
import { isImeComposingKeyEvent } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/domGuards';
import type { GridCalendarContext } from '@ishibashi0112/spreadsheet-grid-core';
import { usePopupLocaleText } from '../context/localeText';
import { CALENDAR_CONTEXT_KEYS, useFilterDateColumnKey, usePopupSlots } from '../context/popupSlots';
import { createDelayedFlag } from '../primitives/delayedFlag';
import { createInputValue } from '../primitives/inputValue';
import { pressHandlers } from './pressHandlers';
import { createLiveObject } from '../primitives/liveObject';
import { getEventTarget } from '@ishibashi0112/spreadsheet-grid-core/internal/utils/shadowDom';

type FilterDateFieldProps = {
  // 'YYYY-MM-DD' か ''(未入力)。
  value: string;
  // そろえた値の確定('' = クリア)。
  onCommit: (value: string) => void;
  ariaLabel: string;
  // 開いた後のフォーカスの先(コントローラの textInputRef。範囲の先頭の欄だけ)。
  inputRef?: { current: HTMLInputElement | null } | undefined;
  // カレンダーを閉じているときの Escape(ポップオーバーを閉じる)。
  onRequestClose: () => void;
  // カレンダーの寄せ(範囲の右側の欄は右に寄せてポップオーバーの中に収める)。
  align?: 'left' | 'right' | undefined;
};

export function FilterDateField(props: FilterDateFieldProps) {
  const texts = usePopupLocaleText();
  const slots = usePopupSlots();
  const columnKey = useFilterDateColumnKey();
  // 変更(2.3.0 / ポップアップの差し替え口の 1 回目): 打った文字・読めない印・カレンダーの開閉と段と年月は core の
  //   controllers/filterDateFieldController へ移しました(React 版と同じ動き。renderCalendar へ同じ形で渡すため)。value と onCommit は
  //   押したとき・確定したときに今の props を読みます。
  const controller = createFilterDateFieldController();
  controller.update({
    get value() {
      return props.value;
    },
    get onCommit() {
      return props.onCommit;
    },
  });
  const [snapshot, setSnapshot] = createSignal(controller.getSnapshot(), { name: 'filterDateFieldSnapshot' });
  onCleanup(controller.subscribe(() => setSnapshot(controller.getSnapshot())));
  // 項目ごとに値が変わったときだけ知らせます(打つたびに替わる snapshot で日の一覧やカレンダーを作り直さない)。
  const editingText = createMemo(() => snapshot().editingText);
  const isInvalid = createMemo(() => snapshot().invalid);
  // 追加(2.12.0 / WCAG 3.3.1): 日付として読めないときは、赤い枠だけでなく理由も文字で出します。
  const errorId = createUniqueId();
  const showsError = createDelayedFlag(isInvalid, FILTER_DATE_ERROR_DELAY_MS);
  const panelOpen = createMemo(() => snapshot().panelOpen);
  const view = createMemo(() => snapshot().view);
  const visibleYear = createMemo(() => snapshot().year);
  const visibleMonth = createMemo(() => snapshot().month);
  let rootElement: HTMLDivElement | undefined;
  // 利用側が描いたカレンダー(renderCalendar)の中のフォーカスを守る(別視点の見直し R-中1。core utils/filterDateFocus)。
  let panelElement: HTMLDivElement | undefined;
  const focusKeeper = createFilterDateFocusKeeper();
  // 消えた後(ポップオーバーを閉じた)のフォーカスの外れでは確定しません(React 版は消えた部品のイベントを呼ばない)。
  let disposed = false;
  onCleanup(() => {
    disposed = true;
    if (props.inputRef && props.inputRef.current === inputElement) {
      props.inputRef.current = null;
    }
  });
  let inputElement: HTMLInputElement | undefined;

  const displayText = createMemo(() => editingText() ?? formatFilterDateDisplay(props.value));
  const todayKey = () => controller.todayKey();
  const bindValue = createInputValue<HTMLInputElement>(displayText);

  // カレンダーを開いている間は、この欄の外の押下(ポップオーバーの中の別の要素を含む)で閉じます。
  createEffect(panelOpen, (open) => {
    if (!open) {
      return undefined;
    }
    const handleDocumentPointerDown = (event: PointerEvent) => {
      // 変更(1.3.0 / S11-05): Shadow root の中で押したときの target は host なので、押した要素はこの欄の木へ付け替えて見ます。
      const target = getEventTarget(event, rootElement ?? null) as Node | null;
      if (target && rootElement?.contains(target)) {
        return;
      }
      focusKeeper.noteOutsidePress();
      controller.closePanel();
    };
    document.addEventListener('pointerdown', handleDocumentPointerDown, true);
    return () => {
      document.removeEventListener('pointerdown', handleDocumentPointerDown, true);
    };
  }, { name: 'dateFieldOutsidePress' });

  // ── 入力欄のキー ──
  const handleInputKeyDown = (event: KeyboardEvent) => {
    // グリッドへは流しません(ほかのポップオーバーの中の入力欄と同じ)。
    event.stopPropagation();
    if (event.key === 'Enter') {
      if (isImeComposingKeyEvent(event)) {
        return;
      }
      event.preventDefault();
      controller.commitText();
      controller.closePanel();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      if (untrack(panelOpen)) {
        controller.closePanel();
        return;
      }
      props.onRequestClose();
    }
  };

  // カレンダーが開いているときの Escape(パネルの中から): カレンダーだけ閉じて入力欄へフォーカスを戻し、閉じていればポップオーバーを
  //   閉じます(入力欄と同じ)。
  const handlePanelEscape = (event: KeyboardEvent & { currentTarget: HTMLElement }) => {
    event.preventDefault();
    if (untrack(panelOpen)) {
      controller.closePanel();
      event.currentTarget.closest('.ssg-dp-root')?.querySelector<HTMLInputElement>('.ssg-dp-input')?.focus();
      return;
    }
    props.onRequestClose();
  };

  // 追加(2.12.0 / アクセシビリティ): Tab で欄とカレンダーの外へ出たら閉じます。残すと、次に止まるボタンがカレンダーの下に隠れて
  //   見えません(WCAG 2.4.11)。外を押したときと同じ扱いです。
  const handleRootFocusOut = (event: FocusEvent & { currentTarget: HTMLElement }) => {
    if (untrack(panelOpen) && event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) {
      focusKeeper.noteOutsidePress();
      controller.closePanel();
    }
  };

  // ── カレンダーの中のボタン(フォーカスを奪わず、離したときに動く = pressHandlers) ──
  const press = (action: () => void) => ({
    ...pressHandlers(action),
    onKeyDown: (event: KeyboardEvent & { currentTarget: HTMLElement }) => {
      event.stopPropagation();
      if (event.key === 'Escape') {
        handlePanelEscape(event);
      }
    },
  });

  const navTitle = () => formatCalendarTitle(view(), visibleYear(), visibleMonth(), texts());

  // 追加(2.3.0 / ポップアップの差し替え口の 1 回目): 中身を描く口。renderCalendar はパネルの中身まるごと、renderCalendarDay は日の
  //   マスの中身だけ(並び・ボタン・読み上げの名前は既定のまま)。
  //   変更(別視点の見直し S-中1 / S-低3 / S-低4): ctx は読まれるまで作らず(lazy。口の無い表・閉じている間は作らない)、前の ctx を
  //   渡して中身の同じ日・月・年のマスと文言を使い回す(`<For each={ctx.days}>` で描いた 42 のボタンを月を替えずに作り直さない)。
  //   renderCalendar はパネルを開いている間だけ、開いた枝の中で呼ぶ(下の customPanelContent。枝を閉じると中身も片付く)。
  const calendarContext = createMemo<GridCalendarContext>(
    (previous) =>
      buildCalendarContext({
        where: 'filter',
        columnKey,
        view: view(),
        year: visibleYear(),
        monthIndex: visibleMonth(),
        selected: props.value === '' ? null : props.value,
        todayKey: todayKey(),
        texts: texts(),
        actions: controller,
        previous,
      }),
    { lazy: true },
  );
  const liveCalendar = createLiveObject(CALENDAR_CONTEXT_KEYS, calendarContext);
  const renderCalendarFn = createMemo(() => slots.renderCalendar);
  const renderDayFn = createMemo(() => slots.renderCalendarDay);
  // 描いたカレンダーのボタンが消えた(日を選んで閉じた・段を描き替えた)ときに、フォーカスを欄の入力欄へ戻します。描き替えは
  //   ctx の変化で起きるので、ctx・開閉・口の関数が変わって DOM を描いた後に見ます(口の無い表では何もしない)。
  createEffect(
    () => {
      const render = renderCalendarFn();
      if (!render) {
        return undefined;
      }
      return { render, context: panelOpen() ? calendarContext() : null };
    },
    (state) => {
      if (state) {
        focusKeeper.afterRender(rootElement ?? null, panelElement?.isConnected ? panelElement : null);
      }
    },
    { name: 'filterDateFocusKeeper' },
  );
  // 日のマスの中身(renderCalendarDay が undefined を返した日は標準の数字。2.8.0)。
  const dayContent = (day: number, index: number): JSX.Element => {
    return calendarDayContent(renderDayFn()?.(calendarContext().days[index]!, { where: 'filter', columnKey }), day);
  };
  // カレンダーのパネル(開いている間だけ作る)。変更(2.8.0): renderCalendar が undefined を返したときは標準のカレンダー。
  const CalendarPanel = () => {
    const customContent = createMemo(() => {
      const render = renderCalendarFn();
      return render ? render(liveCalendar) : undefined;
    });
    return (
      <Show
        when={customContent() !== undefined}
        fallback={
          <div class={['ssg-dp-panel', { 'ssg-dp-panel--right': props.align === 'right' }]}>
            <div class="ssg-dp-nav">
              <button type="button" class="ssg-dp-nav-btn" aria-label={texts().calendarPrevious} {...press(() => controller.navigate(-1))}>
                ‹
              </button>
              <button
                type="button"
                class="ssg-dp-nav-title"
                // 年の段が一番上なので、それより上へは行けません。
                disabled={view() === 'years'}
                // 変更(2.9.0 / V4-07): 見えている年月を名前の先に入れます(名前だけの読み上げで、いまの年月が分からなかった)。
                aria-label={`${navTitle()} ${texts().calendarChangeView}`}
                {...press(controller.drillUp)}
              >
                {navTitle()}
              </button>
              <button type="button" class="ssg-dp-nav-btn" aria-label={texts().calendarNext} {...press(() => controller.navigate(1))}>
                ›
              </button>
            </div>

            <Show when={view() === 'days'}>
              <div class="ssg-dp-dow">
                <For each={texts().calendarWeekdays}>
                  {(label, index) => (
                    <span class={{ 'ssg-dp-dow--sun': index() === 0, 'ssg-dp-dow--sat': index() === 6 }}>{label}</span>
                  )}
                </For>
              </div>
              <div class="ssg-dp-days">
                <For each={buildCalendarDayCells(visibleYear(), visibleMonth())}>
                  {(cell, index) => (
                    <button
                      type="button"
                      class={[
                        'ssg-dp-day',
                        {
                          'ssg-dp-day--out': !cell.inCurrentMonth,
                          'ssg-dp-day--today': cell.key === todayKey(),
                          'ssg-dp-day--selected': cell.key === props.value,
                        },
                      ]}
                      aria-label={calendarDayLabel(cell.key, cell.day, texts().calendarDay)}
                      aria-current={cell.key === todayKey() ? 'date' : undefined}
                      aria-pressed={cell.key === props.value ? 'true' : 'false'}
                      data-ssg-date={cell.key}
                      {...press(() => controller.chooseDay(cell.key))}
                    >
                      {dayContent(cell.day, index())}
                    </button>
                  )}
                </For>
              </div>
            </Show>

            <Show when={view() === 'months'}>
              <div class="ssg-dp-grid">
                <For each={texts().calendarMonths}>
                  {(label, monthIndex) => (
                    <button
                      type="button"
                      class={['ssg-dp-cell', { 'ssg-dp-cell--selected': monthIndex() === visibleMonth() }]}
                      aria-current={monthIndex() === visibleMonth() ? 'true' : undefined}
                      {...press(() => controller.chooseMonth(untrack(monthIndex)))}
                    >
                      {label}
                    </button>
                  )}
                </For>
              </div>
            </Show>

            <Show when={view() === 'years'}>
              <div class="ssg-dp-grid">
                <For each={buildYearGrid(visibleYear())}>
                  {(year) => (
                    <button
                      type="button"
                      class={['ssg-dp-cell', { 'ssg-dp-cell--selected': year === visibleYear() }]}
                      aria-current={year === visibleYear() ? 'true' : undefined}
                      {...press(() => controller.chooseYear(year))}
                    >
                      {year}
                    </button>
                  )}
                </For>
              </div>
            </Show>

            <div class="ssg-dp-foot">
              {/* 月・年の段から 1 段戻る(選ばずに)。 */}
              <Show when={view() !== 'days'}>
                <button type="button" class="ssg-dp-foot-btn" {...press(controller.drillDown)}>
                  {texts().calendarBack}
                </button>
              </Show>
              <button type="button" class="ssg-dp-foot-btn" {...press(controller.chooseToday)}>
                {texts().calendarToday}
              </button>
              <button type="button" class="ssg-dp-foot-btn ssg-dp-foot-btn--muted" {...press(controller.clear)}>
                {texts().clear}
              </button>
            </div>
          </div>
        }
      >
        <div
          ref={(node) => (panelElement = node)}
          // 追加(2.3.0 / ポップアップの差し替え口の 1 回目): 描いた中身は枠の幅を中身に合わせる(ssg-dp-panel--custom)。
          class={['ssg-dp-panel', { 'ssg-dp-panel--right': props.align === 'right' }, 'ssg-dp-panel--custom']}
          // 自分で描いた中身のキーはグリッドへ流さず、Escape はカレンダーだけ閉じます(IME の変換中の Escape は変換の取り消し)。
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === 'Escape' && !isImeComposingKeyEvent(event)) {
              handlePanelEscape(event);
            }
          }}
          onFocusIn={() => focusKeeper.noteFocusIn()}
        >
          {customContent()}
        </div>
      </Show>
    );
  };

  return (
    <div ref={(node) => (rootElement = node)} class="ssg-dp-root" onFocusOut={handleRootFocusOut}>
      <div class={['ssg-dp-field', { 'ssg-dp-field--open': panelOpen(), 'ssg-dp-field--invalid': isInvalid() }]}>
        <input
          ref={(node) => {
            inputElement = node;
            if (props.inputRef) {
              props.inputRef.current = node;
            }
            bindValue(node);
          }}
          type="text"
          inputmode="numeric"
          placeholder="yyyy/mm/dd"
          aria-label={props.ariaLabel}
          aria-invalid={isInvalid() ? 'true' : undefined}
          aria-describedby={showsError() ? errorId : undefined}
          class="ssg-dp-input"
          onInput={(event) => controller.input(event.currentTarget.value)}
          onKeyDown={handleInputKeyDown}
          onBlur={() => {
            if (!disposed) {
              controller.commitText();
            }
          }}
        />
        <button
          type="button"
          class="ssg-dp-cal-btn"
          aria-label={panelOpen() ? texts().calendarClose : texts().calendarOpen}
          {...press(controller.togglePanel)}
        >
          <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true">
            <rect x="1.5" y="2.5" width="13" height="12" rx="1.5" fill="none" stroke="currentColor" />
            <line x1="1.5" y1="6" x2="14.5" y2="6" stroke="currentColor" />
            <line x1="5" y1="1" x2="5" y2="4" stroke="currentColor" />
            <line x1="11" y1="1" x2="11" y2="4" stroke="currentColor" />
          </svg>
        </button>
      </div>
      <Show when={showsError()}>
        <div id={errorId} class="ssg-filter-input-error" role="alert">
          {texts().enterDate}
        </div>
      </Show>

      <Show when={panelOpen()}>
        <CalendarPanel />
      </Show>
    </div>
  );
}