// 追加(2.3.0 / ポップアップの差し替え口の 1 回目): ポップアップの中身を描く口(renderCalendar / renderCalendarDay / renderOption /
//   optionHeight)を、シェルからセルのエディタと列フィルターの日付の欄へ渡す文脈です(React 版の hooks/usePopupSlots.ts)。値は
//   読んだときに今の props を返すオブジェクト(シェルがゲッターで作る)。Provider の外では口なし(今の見た目)。
import { createContext, useContext } from 'solid-js';
import type { JSX } from '@solidjs/web';
import type {
  GridCalendarContext,
  GridCalendarDay,
  GridCalendarDayContext,
  GridOptionContext,
} from '@ishibashi0112/spreadsheet-grid-core';
import type {
  GridFilterContext,
  GridFindBarContext,
  GridFindReplaceContext,
  GridMenuActionItem,
  GridMenuContext,
  GridMenuItemContext,
  GridNoteEditorContext,
} from '../model/gridTypes';

export type PopupSlots = {
  readonly renderCalendar?: ((ctx: GridCalendarContext) => JSX.Element) | undefined;
  readonly renderCalendarDay?: ((day: GridCalendarDay, ctx: GridCalendarDayContext) => JSX.Element) | undefined;
  readonly renderOption?: ((ctx: GridOptionContext) => JSX.Element) | undefined;
  readonly optionHeight?: number | undefined;
  // 追加(2.4.0 / 2 回目): 右クリックのメニューと列メニューの中身・項目の中身・メモの画面・検索バーの中身を描く口。
  readonly renderMenu?: ((ctx: GridMenuContext<object>) => JSX.Element | undefined) | undefined;
  readonly renderMenuItem?: ((item: GridMenuActionItem, ctx: GridMenuItemContext) => JSX.Element | undefined) | undefined;
  readonly renderNoteEditor?: ((ctx: GridNoteEditorContext) => JSX.Element | undefined) | undefined;
  readonly renderFindBar?: ((ctx: GridFindBarContext) => JSX.Element | undefined) | undefined;
};

export const NO_POPUP_SLOTS: PopupSlots = {};

export const PopupSlotsContext = createContext<PopupSlots>(NO_POPUP_SLOTS);

export const usePopupSlots = (): PopupSlots => useContext(PopupSlotsContext);

// 列フィルターの画面が開いている列のキー(列フィルターの日付の欄の ctx.columnKey)。画面の持ち手が列ごとに渡します。
export const FilterDateColumnContext = createContext<string>('');

export const useFilterDateColumnKey = (): string => useContext(FilterDateColumnContext);

// 追加(2.3.0 / ポップアップの差し替え口の 1 回目): renderCalendar へ渡す ctx の項目(読んだときに今の値。renderCell と同じ)。
export const CALENDAR_CONTEXT_KEYS = [
  'where',
  'columnKey',
  'focusable',
  'view',
  'year',
  'month',
  'title',
  'selected',
  'weekdays',
  'days',
  'months',
  'years',
  'texts',
  'chooseDay',
  'chooseToday',
  'clear',
  'navigate',
  'drillUp',
  'drillDown',
  'chooseMonth',
  'chooseYear',
] as const satisfies readonly (keyof GridCalendarContext)[];

// 追加(2.3.0 / ポップアップの差し替え口の 1 回目): renderOption へ渡す ctx の項目(候補の行ごと。読んだときに今の値)。
export const OPTION_CONTEXT_KEYS = [
  'list',
  'columnKey',
  'option',
  'index',
  'active',
  'selected',
  'match',
] as const satisfies readonly (keyof GridOptionContext)[];

// 追加(2.4.0 / ポップアップの差し替え口の 2 回目): renderMenu へ渡す ctx の項目(読んだときに今の値)。
export const MENU_CONTEXT_KEYS = [
  'menu',
  'title',
  'columnKey',
  'items',
  'params',
  'close',
  'texts',
] as const satisfies readonly (keyof GridMenuContext<object>)[];
export const NOTE_EDITOR_CONTEXT_KEYS = [
  'rowKey',
  'columnKey',
  'cellLabel',
  'readOnly',
  'hasNote',
  'input',
  'save',
  'remove',
  'cancel',
  'texts',
] as const satisfies readonly (keyof GridNoteEditorContext)[];
export const FIND_BAR_CONTEXT_KEYS = [
  'query',
  'count',
  'current',
  'searching',
  'truncated',
  'countText',
  'input',
  'next',
  'prev',
  'close',
  'texts',
  'replace',
] as const satisfies readonly (keyof GridFindBarContext)[];
export const FIND_REPLACE_CONTEXT_KEYS = [
  'open',
  'toggle',
  'input',
  'canReplace',
  'running',
  'replace',
  'replaceAll',
  'scope',
  'message',
  'texts',
] as const satisfies readonly (keyof GridFindReplaceContext)[];
// 追加(2.5.0 / ポップアップの差し替え口の 3 回目): 列の renderFilter へ渡す ctx の項目(読んだときに今の値)。
export const FILTER_CONTEXT_KEYS = [
  'columnKey',
  'title',
  'value',
  'draft',
  'setDraft',
  'apply',
  'clear',
  'close',
  'footer',
  'options',
  'texts',
] as const satisfies readonly (keyof GridFilterContext)[];