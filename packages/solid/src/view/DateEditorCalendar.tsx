// 追加(1.11.0 / カレンダーの日付・日時のエディタ): エディタの下に出すカレンダーの中身(遅れて読み込む部品)。React 版の
//   view/DateEditorCalendar.tsx と同じ DOM と class。状態と操作は core controllers/dateTimeEditorController(押したときはそこへ渡す
//   だけ)。ボタンはフォーカスを取らず(tabIndex -1)、日時の時刻の入力欄(timeInput)だけはフォーカスを取ります。
import { For, Show, createMemo, createRenderEffect, untrack } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { formatDateKey } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/filtering';
import {
  buildCalendarDayCells,
  buildYearGrid,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/datePickerCalendar';
import {
  buildCalendarContext,
  calendarDayContent,
  calendarDayLabel,
  formatCalendarTitle,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/calendarContext';
import type {
  DateTimeEditorController,
  DateTimeEditorSnapshot,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/dateTimeEditorController';
import type { GridCalendarContext } from '@ishibashi0112/spreadsheet-grid-core';
import { usePopupLocaleText } from '../context/localeText';
import { CALENDAR_CONTEXT_KEYS, usePopupSlots } from '../context/popupSlots';
import { createLiveObject } from '../primitives/liveObject';

export type DateEditorCalendarProps = {
  controller: DateTimeEditorController;
  snapshot: DateTimeEditorSnapshot;
  // 追加(2.3.0 / ポップアップの差し替え口の 1 回目): 列のキー(renderCalendar / renderCalendarDay の ctx.columnKey)。
  columnKey?: string | undefined;
  timeInput: boolean;
  timeInputLabel: string;
  onTimeKeyDown?: ((event: KeyboardEvent & { currentTarget: HTMLInputElement }) => void) | undefined;
  onTimeBlur?: ((event: FocusEvent) => void) | undefined;
  // 知らせ(読めない文字・検査で拒まれた)。カレンダーの一番上に出す。
  notice: JSX.Element;
};

export function DateEditorCalendar(props: DateEditorCalendarProps) {
  const texts = usePopupLocaleText();
  const todayKey = formatDateKey(new Date());
  // 年と月は値が変わったときだけ知らせます(打つたびに替わる snapshot で日の一覧を作り直さない。ED5-03)。
  const year = createMemo(() => props.snapshot.calendarYear);
  const month = createMemo(() => props.snapshot.calendarMonth);
  const view = createMemo(() => props.snapshot.calendarView);
  const selectedDate = createMemo(() => props.snapshot.selectedDate);
  const title = createMemo(() => formatCalendarTitle(view(), year(), month(), texts()));
  const days = createMemo(() => buildCalendarDayCells(year(), month()));
  // 追加(2.3.0 / ポップアップの差し替え口の 1 回目): 中身を描く口。renderCalendar は中身まるごと(知らせと日時の時刻の入力欄は
  //   グリッドのまま)、renderCalendarDay は日のマスの中身だけ(並び・ボタン・読み上げの名前は既定のまま)。React 版と同じ。
  //   変更(別視点の見直し S-低3 / S-低4): ctx は読まれるまで作らず(lazy。口の無い表では作らない)、前の ctx を渡して中身の同じ
  //   日・月・年のマスと文言を使い回す(`<For each={ctx.days}>` で描いたボタンを、月を替えないのに作り直さない)。renderCalendar は
  //   口で描く枝の中で呼ぶ(枝を外すと中身も片付く)。
  const slots = usePopupSlots();
  const calendarContext = createMemo<GridCalendarContext>(
    (previous) =>
      buildCalendarContext({
        where: 'editor',
        columnKey: props.columnKey ?? '',
        view: view(),
        year: year(),
        monthIndex: month(),
        selected: selectedDate(),
        todayKey,
        texts: texts(),
        actions: props.controller,
        previous,
      }),
    { lazy: true },
  );
  const liveCalendar = createLiveObject(CALENDAR_CONTEXT_KEYS, calendarContext);
  const renderCalendarFn = createMemo(() => slots.renderCalendar);
  const customCalendar = createMemo(() => {
    const render = renderCalendarFn();
    return render ? render(liveCalendar) : undefined;
  });
  const renderDayFn = createMemo(() => slots.renderCalendarDay);
  let timeElement: HTMLInputElement | undefined;
  // 時刻の入力欄の value は今の値と違うときだけ書きます(打っている間に書き直さない)。
  createRenderEffect(
    () => props.snapshot.timeText,
    (text) => {
      if (timeElement && timeElement.value !== text) {
        timeElement.value = text;
      }
    },
  );
  // 日時の時刻の入力欄(timeInput)。口で中身を描くときもグリッドのまま出します。
  const timeField = () => (
    <Show when={props.timeInput}>
      <label class="ssg-date-editor-time">
        <span class="ssg-date-editor-time-label">{props.timeInputLabel}</span>
        <input
          ref={(element) => {
            timeElement = element;
          }}
          type="text"
          inputmode="numeric"
          autocomplete="off"
          spellcheck="false"
          class="ssg-date-editor-time-input"
          value={untrack(() => props.snapshot.timeText)}
          placeholder="--:--"
          onInput={(event) => props.controller.inputTime(event.currentTarget.value, event.isComposing)}
          onCompositionEnd={(event) => props.controller.inputTime(event.currentTarget.value, false)}
          onKeyDown={(event) => props.onTimeKeyDown?.(event)}
          onBlur={(event) => props.onTimeBlur?.(event)}
        />
      </label>
    </Show>
  );
  // 日のマスの中身(renderCalendarDay が undefined を返した日は標準の数字。2.8.0)。
  const dayContent = (day: number, index: number): JSX.Element => {
    return calendarDayContent(renderDayFn()?.(calendarContext().days[index]!, { where: 'editor', columnKey: props.columnKey ?? '' }), day);
  };
  const standard = () => (
    <>
      {props.notice}
      <div class="ssg-dp-nav">
        <button
          type="button"
          tabindex={-1}
          class="ssg-dp-nav-btn"
          aria-label={texts().calendarPrevious}
          onClick={() => props.controller.navigate(-1)}
        >
          ‹
        </button>
        <button
          type="button"
          tabindex={-1}
          class="ssg-dp-nav-title"
          disabled={view() === 'years'}
          // 変更(2.9.0 / V4-07): 見えている年月を名前の先に入れます(名前だけの読み上げで、いまの年月が分からなかった)。
          aria-label={`${title()} ${texts().calendarChangeView}`}
          onClick={() => props.controller.drillUp()}
        >
          {title()}
        </button>
        <button
          type="button"
          tabindex={-1}
          class="ssg-dp-nav-btn"
          aria-label={texts().calendarNext}
          onClick={() => props.controller.navigate(1)}
        >
          ›
        </button>
      </div>
      <Show
        when={view() === 'days'}
        fallback={
          <div class="ssg-dp-grid">
            <Show
              when={view() === 'months'}
              fallback={
                <For each={buildYearGrid(year())}>
                  {(entry) => (
                    <button
                      type="button"
                      tabindex={-1}
                      class={['ssg-dp-cell', { 'ssg-dp-cell--selected': entry === year() }]}
                      aria-current={entry === year() ? 'true' : undefined}
                      onClick={() => props.controller.chooseYear(entry)}
                    >
                      {entry}
                    </button>
                  )}
                </For>
              }
            >
              <For each={texts().calendarMonths}>
                {(label, index) => (
                  <button
                    type="button"
                    tabindex={-1}
                    class={['ssg-dp-cell', { 'ssg-dp-cell--selected': index() === month() }]}
                    aria-current={index() === month() ? 'true' : undefined}
                    onClick={() => props.controller.chooseMonth(untrack(index))}
                  >
                    {label}
                  </button>
                )}
              </For>
            </Show>
          </div>
        }
      >
        <div class="ssg-dp-dow" aria-hidden="true">
          <For each={texts().calendarWeekdays}>
            {(label, index) => (
              <span class={{ 'ssg-dp-dow--sun': index() === 0, 'ssg-dp-dow--sat': index() === 6 }}>{label}</span>
            )}
          </For>
        </div>
        <div class="ssg-dp-days">
          {/* 変更(1.11.0 の実アプリの点検 ED5-03): 日のボタンは位置で使い回します(keyed={false})。月を動かすたび・打つたびに
              作り直した日の記録で 42 個のボタンを作り直し、開発時に UNSTABLE_LIST_IDENTITY が出ていた。 */}
          <For each={days()} keyed={false}>
            {(cell, index) => (
              <button
                type="button"
                tabindex={-1}
                class={[
                  'ssg-dp-day',
                  {
                    'ssg-dp-day--out': !cell().inCurrentMonth,
                    'ssg-dp-day--today': cell().key === todayKey,
                    'ssg-dp-day--selected': cell().key === selectedDate(),
                  },
                ]}
                aria-label={calendarDayLabel(cell().key, cell().day, texts().calendarDay)}
                aria-current={cell().key === todayKey ? 'date' : undefined}
                data-ssg-date={cell().key}
                aria-pressed={cell().key === selectedDate() ? 'true' : 'false'}
                onClick={() => props.controller.chooseDay(untrack(cell).key)}
              >
                {dayContent(cell().day, index)}
              </button>
            )}
          </For>
        </div>
      </Show>
      {timeField()}
      <div class="ssg-dp-foot">
        <Show when={view() !== 'days'}>
          <button type="button" tabindex={-1} class="ssg-dp-foot-btn" onClick={() => props.controller.drillDown()}>
            {texts().calendarBack}
          </button>
        </Show>
        <button type="button" tabindex={-1} class="ssg-dp-foot-btn" onClick={() => props.controller.chooseToday()}>
          {texts().calendarToday}
        </button>
        <button
          type="button"
          tabindex={-1}
          class="ssg-dp-foot-btn ssg-dp-foot-btn--muted"
          onClick={() => props.controller.clear()}
        >
          {texts().clear}
        </button>
      </div>
    </>
  );
  return (
    <Show
      when={customCalendar() !== undefined}
      fallback={
        // 変更(2.8.0): renderCalendar が undefined を返したときは標準のカレンダー。枠は中身の幅に合わせる形(--custom)なので、標準の
        //   幅の箱に入れます(React 版と同じ)。
        <Show when={renderCalendarFn() !== undefined} fallback={standard()}>
          <div class="ssg-date-editor-standard">{standard()}</div>
        </Show>
      }
    >
      {props.notice}
      {customCalendar()}
      {timeField()}
    </Show>
  );
}

export default DateEditorCalendar;
