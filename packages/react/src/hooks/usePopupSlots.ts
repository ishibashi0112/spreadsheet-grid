// 追加(2.3.0 / ポップアップの差し替え口の 1 回目): ポップアップの中身を描く口(renderCalendar / renderCalendarDay / renderOption /
//   optionHeight)を、シェルからセルのエディタと列フィルターの日付の欄へ渡す context です(エディタの層と列フィルターの画面は
//   ペインごと・遅れて読み込む部品なので、props で何段も通さない)。口を書かない表は空のまま(今の見た目)。
import { createContext, useContext, type ReactNode } from 'react';
import type {
  GridCalendarContext,
  GridCalendarDay,
  GridCalendarDayContext,
  GridFindBarContext,
  GridMenuActionItem,
  GridMenuContext,
  GridMenuItemContext,
  GridNoteEditorContext,
  GridOptionContext,
} from '../model/gridTypes';

export type PopupSlots = {
  renderCalendar?: ((ctx: GridCalendarContext) => ReactNode) | undefined;
  renderCalendarDay?: ((day: GridCalendarDay, ctx: GridCalendarDayContext) => ReactNode) | undefined;
  renderOption?: ((ctx: GridOptionContext) => ReactNode) | undefined;
  optionHeight?: number | undefined;
  // 追加(2.4.0 / 2 回目): 右クリックのメニューと列メニューの中身・項目の中身・メモの画面・検索バーの中身を描く口。
  renderMenu?: ((ctx: GridMenuContext<object>) => ReactNode) | undefined;
  renderMenuItem?: ((item: GridMenuActionItem, ctx: GridMenuItemContext) => ReactNode) | undefined;
  renderNoteEditor?: ((ctx: GridNoteEditorContext) => ReactNode) | undefined;
  renderFindBar?: ((ctx: GridFindBarContext) => ReactNode) | undefined;
};

export const NO_POPUP_SLOTS: PopupSlots = {};

export const PopupSlotsContext = /* @__PURE__ */ createContext<PopupSlots>(NO_POPUP_SLOTS);

export const usePopupSlots = (): PopupSlots => useContext(PopupSlotsContext);

// 列フィルターの画面が開いている列のキー(列フィルターの日付の欄の renderCalendar / renderCalendarDay の ctx.columnKey)。画面の根が
//   渡します(日付の欄は列を知らないため)。
export const FilterDateColumnContext = /* @__PURE__ */ createContext('');