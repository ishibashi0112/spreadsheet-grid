// 追加(2.3.0 / ポップアップの差し替え口の 1 回目): カレンダーの中身を描く口(renderCalendar / renderCalendarDay)へ渡す
//   GridCalendarContext を、カレンダーの状態(段・見ている年月・選んでいる日)と操作から作ります(React 版と Solid 版、セルの
//   エディタ = controllers/dateTimeEditorController と列フィルターの日付の欄 = controllers/filterDateFieldController で共通)。
//   月は外へ 1〜12 で渡し、中の操作は 0 始まりのまま呼びます。見出しは今の画面と同じ文言(calendarTitle / calendarYear /
//   年の段は「2016 – 2027」)。
import type {
  GridCalendarCell,
  GridCalendarContext,
  GridCalendarDay,
  GridCalendarView,
  GridLocaleText,
} from '../model/gridTypes.core';
import { buildCalendarDayCells, buildYearGrid, yearGridStart } from './datePickerCalendar';
import { formatLocaleText } from './localeTextFilters';

export type CalendarLocaleTexts = Pick<
  GridLocaleText,
  | 'calendarTitle'
  | 'calendarYear'
  | 'calendarDay'
  | 'calendarWeekdays'
  | 'calendarMonths'
  | 'calendarPrevious'
  | 'calendarNext'
  | 'calendarChangeView'
  | 'calendarToday'
  | 'calendarBack'
  | 'clear'
>;

// カレンダーの中の操作(月は 0 始まり)。
export type CalendarActions = {
  chooseDay: (key: string) => void;
  chooseToday: () => void;
  clear: () => void;
  navigate: (direction: 1 | -1) => void;
  drillUp: () => void;
  drillDown: () => void;
  chooseMonth: (monthIndex: number) => void;
  chooseYear: (year: number) => void;
};

export type CalendarContextInput = {
  where: 'editor' | 'filter';
  columnKey: string;
  view: GridCalendarView;
  year: number;
  // 0 始まり。
  monthIndex: number;
  selected: string | null;
  todayKey: string;
  texts: CalendarLocaleTexts;
  actions: CalendarActions;
};

// カレンダーの見出し(今の画面と同じ)。
export const formatCalendarTitle = (
  view: GridCalendarView,
  year: number,
  monthIndex: number,
  texts: Pick<CalendarLocaleTexts, 'calendarTitle' | 'calendarYear'>,
): string =>
  view === 'days'
    ? formatLocaleText(texts.calendarTitle, { year, month: monthIndex + 1 })
    : view === 'months'
      ? formatLocaleText(texts.calendarYear, { year })
      : `${yearGridStart(year)} – ${yearGridStart(year) + 11}`;

export const buildCalendarDays = (
  year: number,
  monthIndex: number,
  selected: string | null,
  todayKey: string,
  calendarDay: CalendarLocaleTexts['calendarDay'],
): GridCalendarDay[] =>
  buildCalendarDayCells(year, monthIndex).map((cell) => {
    const [cellYear, cellMonth] = cell.key.split('-');
    return {
      key: cell.key,
      day: cell.day,
      inMonth: cell.inCurrentMonth,
      today: cell.key === todayKey,
      selected: cell.key === selected,
      label: formatLocaleText(calendarDay, { year: Number(cellYear), month: Number(cellMonth), day: cell.day }),
    };
  });

export const buildCalendarContext = (input: CalendarContextInput): GridCalendarContext => {
  const { view, year, monthIndex, selected, todayKey, texts, actions } = input;
  const months: GridCalendarCell[] = texts.calendarMonths.map((label, index) => ({
    value: index + 1,
    label,
    selected: index === monthIndex,
  }));
  const years: GridCalendarCell[] = buildYearGrid(year).map((entry) => ({
    value: entry,
    label: String(entry),
    selected: entry === year,
  }));
  return {
    where: input.where,
    columnKey: input.columnKey,
    focusable: input.where === 'filter',
    view,
    year,
    month: monthIndex + 1,
    title: formatCalendarTitle(view, year, monthIndex, texts),
    selected,
    weekdays: texts.calendarWeekdays,
    days: buildCalendarDays(year, monthIndex, selected, todayKey, texts.calendarDay),
    months,
    years,
    texts: {
      previous: texts.calendarPrevious,
      next: texts.calendarNext,
      changeView: texts.calendarChangeView,
      today: texts.calendarToday,
      clear: texts.clear,
      back: texts.calendarBack,
    },
    chooseDay: (key) => actions.chooseDay(key),
    chooseToday: () => actions.chooseToday(),
    clear: () => actions.clear(),
    navigate: (direction) => actions.navigate(direction),
    drillUp: () => actions.drillUp(),
    drillDown: () => actions.drillDown(),
    // 外の月は 1〜12。範囲の外は寄せる(押し間違いで別の年へ流れないように)。
    chooseMonth: (month) => actions.chooseMonth(Math.min(11, Math.max(0, Math.trunc(month) - 1))),
    chooseYear: (entry) => actions.chooseYear(Math.trunc(entry)),
  };
};