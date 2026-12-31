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
import { toDateKey } from './filtering';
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
  // 前に作った文脈(省略可)。中身の同じ日・月・年のマスと配列は前のものを使い回します(Solid 版の `<For each={ctx.days}>` が、
  //   選んだ日が変わるたびに 42 個のボタンを作り直さないように。別視点の見直し S-低3)。
  previous?: GridCalendarContext | undefined;
};

type CalendarContextActions = Pick<
  GridCalendarContext,
  'chooseDay' | 'chooseToday' | 'clear' | 'navigate' | 'drillUp' | 'drillDown' | 'chooseMonth' | 'chooseYear'
>;

// 修正(別視点の見直し S-中2): 外へ渡す操作は、中の操作(エディタ / 欄ごとのコントローラ)ごとに 1 回だけ作ります。描くたびに
//   別の関数になると、Solid 版で `({ navigate }) => …` と分割代入した描画の関数が押すたびにまるごと走り直し、列フィルターでは
//   フォーカスしていたボタンが消えていた。
// 修正(別視点の見直し R-低1): 引数を確かめます。日は読める日付だけ('YYYY-MM-DD' へそろえる。読めない文字は何もしない)、
//   月と年は数でなければ何もしない(「2026年 NaN月」にならないように)。
const contextActionsCache = /* @__PURE__ */ new WeakMap<CalendarActions, CalendarContextActions>();

const resolveContextActions = (actions: CalendarActions): CalendarContextActions => {
  const cached = contextActionsCache.get(actions);
  if (cached) {
    return cached;
  }
  const created: CalendarContextActions = {
    chooseDay: (key) => {
      const dateKey = typeof key === 'string' ? toDateKey(key) : null;
      if (dateKey) {
        actions.chooseDay(dateKey);
      }
    },
    chooseToday: () => actions.chooseToday(),
    clear: () => actions.clear(),
    navigate: (direction) => actions.navigate(direction < 0 ? -1 : 1),
    drillUp: () => actions.drillUp(),
    drillDown: () => actions.drillDown(),
    // 外の月は 1〜12。範囲の外は寄せる(押し間違いで別の年へ流れないように)。
    chooseMonth: (month) => {
      if (typeof month === 'number' && Number.isFinite(month)) {
        actions.chooseMonth(Math.min(11, Math.max(0, Math.trunc(month) - 1)));
      }
    },
    chooseYear: (year) => {
      if (typeof year === 'number' && Number.isFinite(year)) {
        actions.chooseYear(Math.trunc(year));
      }
    },
  };
  contextActionsCache.set(actions, created);
  return created;
};

// 中身の同じマスは前のものを、すべて同じなら前の配列を返します。
const reuseCells = <C extends object>(next: C[], previous: readonly C[] | undefined, same: (a: C, b: C) => boolean): C[] => {
  if (!previous) {
    return next;
  }
  let allSame = previous.length === next.length;
  const merged = next.map((cell, index) => {
    const old = previous[index];
    if (old && same(old, cell)) {
      return old;
    }
    allSame = false;
    return cell;
  });
  return allSame ? (previous as C[]) : merged;
};

const sameDay = (a: GridCalendarDay, b: GridCalendarDay): boolean =>
  a.key === b.key &&
  a.day === b.day &&
  a.inMonth === b.inMonth &&
  a.today === b.today &&
  a.selected === b.selected &&
  a.label === b.label;

const sameCell = (a: GridCalendarCell, b: GridCalendarCell): boolean =>
  a.value === b.value && a.label === b.label && a.selected === b.selected;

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

// 日のマスの読み上げの名前(「2026年12月1日」)。見えている日の数をそのまま含むので、音声入力でも押せます(WCAG 2.5.3)。
export const calendarDayLabel = (key: string, day: number, calendarDay: CalendarLocaleTexts['calendarDay']): string => {
  const [year, month] = key.split('-');
  return formatLocaleText(calendarDay, { year: Number(year), month: Number(month), day });
};

export const buildCalendarDays = (
  year: number,
  monthIndex: number,
  selected: string | null,
  todayKey: string,
  calendarDay: CalendarLocaleTexts['calendarDay'],
): GridCalendarDay[] =>
  buildCalendarDayCells(year, monthIndex).map((cell) => ({
    key: cell.key,
    day: cell.day,
    inMonth: cell.inCurrentMonth,
    today: cell.key === todayKey,
    selected: cell.key === selected,
    label: calendarDayLabel(cell.key, cell.day, calendarDay),
  }));

export const buildCalendarContext = (input: CalendarContextInput): GridCalendarContext => {
  const { view, year, monthIndex, selected, todayKey, texts, previous } = input;
  const months = reuseCells<GridCalendarCell>(
    texts.calendarMonths.map((label, index) => ({ value: index + 1, label, selected: index === monthIndex })),
    previous?.months,
    sameCell,
  );
  const years = reuseCells<GridCalendarCell>(
    buildYearGrid(year).map((entry) => ({ value: entry, label: String(entry), selected: entry === year })),
    previous?.years,
    sameCell,
  );
  const days = reuseCells(
    buildCalendarDays(year, monthIndex, selected, todayKey, texts.calendarDay),
    previous?.days,
    sameDay,
  );
  const nextTexts = {
    previous: texts.calendarPrevious,
    next: texts.calendarNext,
    changeView: texts.calendarChangeView,
    today: texts.calendarToday,
    clear: texts.clear,
    back: texts.calendarBack,
  };
  const previousTexts = previous?.texts;
  const sameTexts =
    previousTexts !== undefined &&
    (Object.keys(nextTexts) as (keyof typeof nextTexts)[]).every((key) => previousTexts[key] === nextTexts[key]);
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
    days,
    months,
    years,
    texts: sameTexts ? previousTexts : nextTexts,
    ...resolveContextActions(input.actions),
  };
};

// 追加(2.8.0): 日のマスの中身。renderCalendarDay が undefined を返した日(と書いていない表)は標準の数字です。
export const calendarDayContent = <T>(content: T | undefined, day: number): T | number =>
  content === undefined ? day : content;