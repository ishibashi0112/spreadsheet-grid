// 追加(date-picker B): dateSet フィルター条件の内製日付フィールドです。
//   ネイティブ <input type="date">(ブラウザ依存で見た目・使い勝手が悪い)を置き換える
//   「自由入力テキスト + カレンダーボタン + ドリルアップカレンダー(日 → 月 → 年)」の
//   複合フィールドです(密度プレビューで合意したオプション B)。
//   - テキストは '2026/7/1' 等の表記ゆれを受け付け、Enter / blur で 'YYYY-MM-DD' へ正規化して
//     onCommit します(解釈できない入力は赤枠表示のまま確定しません)。
//   - カレンダーはフィールド直下に絶対配置で開きます(filter popover の DOM 内のため
//     外側クリック判定に影響しません)。日クリック / 今日 / クリア で確定して閉じます。
//   - renderFilterDateInput(利用側スロット)指定時は本フィールドは使われません。
import {
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { cx } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/cx';
import {
  buildCalendarDayCells,
  buildYearGrid,
  formatFilterDateDisplay,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/datePickerCalendar';
import { buildCalendarContext, calendarDayContent, calendarDayLabel, formatCalendarTitle } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/calendarContext';
import { FILTER_DATE_ERROR_DELAY_MS, createFilterDateFieldController } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/filterDateFieldController';
import { isImeComposingKeyEvent } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/domGuards';
import { useDelayedFlag } from '../hooks/useDelayedFlag';
import { usePopupLocaleText } from '../hooks/usePopupLocaleText';
import { FilterDateColumnContext, usePopupSlots } from '../hooks/usePopupSlots';
import { useIsomorphicLayoutEffect } from '../hooks/useController';
import { pressHandlers } from './pressHandlers';
import { getEventTarget } from '@ishibashi0112/spreadsheet-grid-core/internal/utils/shadowDom';
import { createFilterDateFocusKeeper } from '@ishibashi0112/spreadsheet-grid-core/internal/utils/filterDateFocus';

type FilterDateFieldProps = {
  // 'YYYY-MM-DD' か ''(未入力)です。
  value: string;
  // 正規化済みの確定通知です('' = クリア。dateSet は即時適用のため親がそのまま dispatch します)。
  onCommit: (value: string) => void;
  ariaLabel: string;
  // autofocus 対象(controller の textInputRef)。範囲の先頭フィールドのみ割り当てます。
  inputRef?: RefObject<HTMLInputElement | null>;
  // カレンダーが閉じている状態での Escape です(popover ごと閉じる従来挙動へ配線)。
  onRequestClose: () => void;
  // カレンダーパネルの寄せです(範囲の右側フィールドは右寄せで popover 内に収めます)。
  align?: 'left' | 'right';
};

export function FilterDateField({
  value,
  onCommit,
  ariaLabel,
  inputRef,
  onRequestClose,
  align = 'left',
}: FilterDateFieldProps) {
  const texts = usePopupLocaleText();
  const slots = usePopupSlots();
  const columnKey = useContext(FilterDateColumnContext);
  // 変更(2.3.0 / ポップアップの差し替え口の 1 回目): 打った文字・読めない印・カレンダーの開閉と段と年月は core の
  //   controllers/filterDateFieldController へ移しました(Solid 版と同じ動き。renderCalendar へ同じ形で渡すため)。
  const [controller] = useState(() => createFilterDateFieldController());
  useIsomorphicLayoutEffect(() => {
    controller.update({ value, onCommit });
  });
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const { editingText, invalid: isInvalid, panelOpen, view, year: visibleYear, month: visibleMonth } = snapshot;
  // 追加(2.12.0 / WCAG 3.3.1): 日付として読めないときは、赤い枠だけでなく理由も文字で出します。
  const errorId = useId();
  const showsError = useDelayedFlag(isInvalid, FILTER_DATE_ERROR_DELAY_MS);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  // 追加(2.3.0 / 別視点の見直し R-中1): 描いたカレンダー(renderCalendar)の中のフォーカスが、閉じた・描き替わったことで消えたら
  //   入力欄へ戻します(core utils/filterDateFocus)。
  const [focusKeeper] = useState(createFilterDateFocusKeeper);
  const customCalendar = slots.renderCalendar !== undefined;
  useIsomorphicLayoutEffect(() => {
    if (customCalendar) {
      focusKeeper.afterRender(rootRef.current, panelRef.current);
    }
  });

  const displayText = editingText ?? formatFilterDateDisplay(value);
  const todayKey = controller.todayKey();

  // パネル表示中は、フィールド外の pointerdown(popover 内の別要素含む)で閉じます。
  //   popover root が bubble を遮断するため、capture 相の document リスナで拾います。
  useEffect(() => {
    if (!panelOpen) {
      return;
    }
    const handleDocumentPointerDown = (event: globalThis.PointerEvent) => {
      // 変更(1.3.0 / S11-05): Shadow root の中で押したときの target は host なので、押した要素はこの欄の木へ付け替えて見ます。
      const target = getEventTarget(event, rootRef.current ?? null) as Node | null;
      if (target && rootRef.current?.contains(target)) {
        return;
      }
      focusKeeper.noteOutsidePress();
      controller.closePanel();
    };
    document.addEventListener('pointerdown', handleDocumentPointerDown, true);
    return () => {
      document.removeEventListener(
        'pointerdown',
        handleDocumentPointerDown,
        true,
      );
    };
  }, [panelOpen, controller, focusKeeper]);

  // ── キーボード(input) ──────────────────────────────
  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // grid 側へは流しません(他の popover 内入力と同じ規則)。
    event.stopPropagation();
    if (event.key === 'Enter') {
      if (isImeComposingKeyEvent(event.nativeEvent)) {
        return;
      }
      event.preventDefault();
      controller.commitText();
      controller.closePanel();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      if (panelOpen) {
        controller.closePanel();
        return;
      }
      onRequestClose();
    }
  };

  // カレンダーが開いているときの Escape(パネルの中のボタンから)。カレンダーだけ閉じて入力欄へフォーカスを戻し(押したボタンが
  //   消えてフォーカスを失わないように)、閉じていればポップオーバーを閉じます。
  const handlePanelEscape = (event: KeyboardEvent<HTMLElement>) => {
    event.preventDefault();
    if (panelOpen) {
      controller.closePanel();
      // ref はここ(描画中に作るハンドラ)から読まず、押した要素から入力欄を探します。
      event.currentTarget.closest('.ssg-dp-root')?.querySelector<HTMLInputElement>('.ssg-dp-input')?.focus();
      return;
    }
    onRequestClose();
  };

  // 追加(2.12.0 / アクセシビリティ): Tab で欄とカレンダーの外へ出たら閉じます。残すと、次に止まるボタンがカレンダーの下に隠れて
  //   見えません(WCAG 2.4.11)。外を押したときと同じ扱いです。
  const handleRootBlur = (event: FocusEvent<HTMLElement>) => {
    if (panelOpen && event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) {
      focusKeeper.noteOutsidePress();
      controller.closePanel();
    }
  };

  // ── パネル内ボタン共通(フォーカスを奪わず、離したときに動く = pressHandlers) ──
  const pressHandler = (action: () => void) => ({
    ...pressHandlers(action),
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      event.stopPropagation();
      // 追加(dogfood DF-05): ボタンにフォーカスがあるときの Escape も入力欄と同じく扱います。
      if (event.key === 'Escape') {
        handlePanelEscape(event);
      }
    },
  });

  const navTitle = formatCalendarTitle(view, visibleYear, visibleMonth, texts);

  // 追加(2.3.0 / ポップアップの差し替え口の 1 回目): 中身を描く口。renderCalendar はパネルの中身まるごと、renderCalendarDay は
  //   日のマスの中身だけ(並び・ボタン・読み上げの名前は下の既定のまま)。
  //   変更(別視点の見直し R-低7): 閉じている間は作らない(打つたびに描く口を呼んでいた)。
  //   変更(2.8.0): undefined を返したときは標準のカレンダー(renderMenu と同じ約束)。
  let panelBody: ReactNode = undefined;
  if (panelOpen && slots.renderCalendar) {
    panelBody = slots.renderCalendar(
      buildCalendarContext({
        where: 'filter',
        columnKey,
        view,
        year: visibleYear,
        monthIndex: visibleMonth,
        selected: value === '' ? null : value,
        todayKey,
        texts,
        actions: controller,
      }),
    );
  }
  const customPanel = panelBody !== undefined;
  if (panelOpen && !customPanel) {
    const renderDay = slots.renderCalendarDay;
    const dayContext = renderDay ? { where: 'filter' as const, columnKey } : null;
    const dayLabels = renderDay
      ? buildCalendarContext({
          where: 'filter',
          columnKey,
          view: 'days',
          year: visibleYear,
          monthIndex: visibleMonth,
          selected: value === '' ? null : value,
          todayKey,
          texts,
          actions: controller,
        }).days
      : null;
    panelBody = (
      <>
        <div className="ssg-dp-nav">
          <button
            type="button"
            className="ssg-dp-nav-btn"
            aria-label={texts.calendarPrevious}
            {...pressHandler(() => controller.navigate(-1))}
          >
            ‹
          </button>
          <button
            type="button"
            className="ssg-dp-nav-title"
            // 年ビューが最上段のため、これ以上のドリルアップはありません。
            disabled={view === 'years'}
            // 変更(2.9.0 / V4-07): 見えている年月を名前の先に入れます(名前だけの読み上げで、いまの年月が分からなかった)。
            aria-label={`${navTitle} ${texts.calendarChangeView}`}
            {...pressHandler(controller.drillUp)}
          >
            {navTitle}
          </button>
          <button
            type="button"
            className="ssg-dp-nav-btn"
            aria-label={texts.calendarNext}
            {...pressHandler(() => controller.navigate(1))}
          >
            ›
          </button>
        </div>

        {view === 'days' && (
          <>
            <div className="ssg-dp-dow">
              {texts.calendarWeekdays.map((label, index) => (
                <span
                  key={index}
                  className={cx(
                    index === 0 && 'ssg-dp-dow--sun',
                    index === 6 && 'ssg-dp-dow--sat',
                  )}
                >
                  {label}
                </span>
              ))}
            </div>
            <div className="ssg-dp-days">
              {buildCalendarDayCells(visibleYear, visibleMonth).map(
                (cell, index) => (
                  <button
                    key={cell.key}
                    type="button"
                    className={cx(
                      'ssg-dp-day',
                      !cell.inCurrentMonth && 'ssg-dp-day--out',
                      cell.key === todayKey && 'ssg-dp-day--today',
                      cell.key === value && 'ssg-dp-day--selected',
                    )}
                    aria-label={calendarDayLabel(cell.key, cell.day, texts.calendarDay)}
                    aria-current={cell.key === todayKey ? 'date' : undefined}
                    aria-pressed={cell.key === value}
                    data-ssg-date={cell.key}
                    {...pressHandler(() => controller.chooseDay(cell.key))}
                  >
                    {calendarDayContent(renderDay && dayContext && dayLabels ? renderDay(dayLabels[index], dayContext) : undefined, cell.day)}
                  </button>
                ),
              )}
            </div>
          </>
        )}

        {view === 'months' && (
          <div className="ssg-dp-grid">
            {texts.calendarMonths.map((label, monthIndex) => (
              <button
                key={monthIndex}
                type="button"
                className={cx(
                  'ssg-dp-cell',
                  monthIndex === visibleMonth && 'ssg-dp-cell--selected',
                )}
                aria-current={monthIndex === visibleMonth ? 'true' : undefined}
                {...pressHandler(() => controller.chooseMonth(monthIndex))}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {view === 'years' && (
          <div className="ssg-dp-grid">
            {buildYearGrid(visibleYear).map((year) => (
              <button
                key={year}
                type="button"
                className={cx(
                  'ssg-dp-cell',
                  year === visibleYear && 'ssg-dp-cell--selected',
                )}
                aria-current={year === visibleYear ? 'true' : undefined}
                {...pressHandler(() => controller.chooseYear(year))}
              >
                {year}
              </button>
            ))}
          </div>
        )}

        <div className="ssg-dp-foot">
          {/* 追加(0.28.1): 月・年ビューの明示的な戻る動線です(選択せずに 1 段戻る)。 */}
          {view !== 'days' && (
            <button
              type="button"
              className="ssg-dp-foot-btn"
              {...pressHandler(controller.drillDown)}
            >
              {texts.calendarBack}
            </button>
          )}
          <button
            type="button"
            className="ssg-dp-foot-btn"
            {...pressHandler(controller.chooseToday)}
          >
            {texts.calendarToday}
          </button>
          <button
            type="button"
            className="ssg-dp-foot-btn ssg-dp-foot-btn--muted"
            {...pressHandler(controller.clear)}
          >
            {texts.clear}
          </button>
        </div>
      </>
    );
  }

  return (
    <div ref={rootRef} className="ssg-dp-root" onBlur={handleRootBlur}>
      <div
        className={cx(
          'ssg-dp-field',
          panelOpen && 'ssg-dp-field--open',
          isInvalid && 'ssg-dp-field--invalid',
        )}
      >
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          value={displayText}
          placeholder="yyyy/mm/dd"
          aria-label={ariaLabel}
          aria-invalid={isInvalid || undefined}
          aria-describedby={showsError ? errorId : undefined}
          className="ssg-dp-input"
          onChange={(event) => controller.input(event.target.value)}
          onKeyDown={handleInputKeyDown}
          onBlur={controller.commitText}
        />
        <button
          type="button"
          className="ssg-dp-cal-btn"
          aria-label={panelOpen ? texts.calendarClose : texts.calendarOpen}
          {...pressHandler(controller.togglePanel)}
        >
          <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true">
            <rect
              x="1.5"
              y="2.5"
              width="13"
              height="12"
              rx="1.5"
              fill="none"
              stroke="currentColor"
            />
            <line x1="1.5" y1="6" x2="14.5" y2="6" stroke="currentColor" />
            <line x1="5" y1="1" x2="5" y2="4" stroke="currentColor" />
            <line x1="11" y1="1" x2="11" y2="4" stroke="currentColor" />
          </svg>
        </button>
      </div>
      {showsError && (
        <div id={errorId} className="ssg-filter-input-error" role="alert">
          {texts.enterDate}
        </div>
      )}

      {panelOpen && (
        <div
          ref={panelRef}
          className={cx(
            'ssg-dp-panel',
            align === 'right' && 'ssg-dp-panel--right',
            // 追加(2.3.0 / ポップアップの差し替え口の 1 回目): renderCalendar で描いた中身は枠の幅を中身に合わせる。
            customPanel && 'ssg-dp-panel--custom',
          )}
          // 自分で描いた中身のキーはグリッドへ流さず、Escape はカレンダーだけ閉じます(既定のボタンは自分で止める)。
          onKeyDown={
            customPanel
              ? (event) => {
                  event.stopPropagation();
                  if (event.key === 'Escape' && !isImeComposingKeyEvent(event.nativeEvent)) {
                    handlePanelEscape(event);
                  }
                }
              : undefined
          }
          onFocus={customPanel ? focusKeeper.noteFocusIn : undefined}
        >
          {panelBody}
        </div>
      )}
    </div>
  );
}

export default FilterDateField;
