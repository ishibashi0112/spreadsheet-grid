// 変更(13-A2): フラットな項目列挙 → AG Grid 同様のカスケード(サブメニュー)UI へ変更します。
//             ルートメニューには「列の固定 ›」を置き、hover / クリックで右隣に
//             サブメニュー(固定しない / 左に固定 / 右に固定)を開きます。
// 変更(13-B1): 13-A2 セッションの設計決定どおり、サブメニュー開閉状態を
//             isPinSubmenuOpen: boolean → openSubmenuKey: string | null へ一般化し、
//             ルート項目に「この列の幅を自動調整」「すべての列の幅を自動調整」を
//             追加します(AG Grid の Autosize This Column / Autosize All Columns 相当)。
//             サブメニューを持たないルート項目への hover で openSubmenuKey を null に
//             戻すことで、AG Grid の「別項目 hover でカスケードが閉じる」挙動になります。
// 変更(13-B2-1): ルート項目「列の表示」を追加します(AG Grid の Choose Columns 相当)。
//             サブメニューではなく別 popover(ColumnChooserPanel)を開くリーフ項目です。
// 追加(13-B2-3 / gpt5.5対応): ルート項目「列のリセット」を追加します。
//             既存の ColumnChooserPanel フッターと同じ reset 処理を呼び出し、列メニュー側からも
//             AG Grid の Reset Columns 相当を実行できるようにします。
import { useEffect, useId, useRef, useState } from 'react';
import { useIsomorphicLayoutEffect } from '../hooks/useController';
import { createPortal } from 'react-dom';
import { cx } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/cx';
import type {
  CSSProperties,
  KeyboardEvent,
  MouseEvent,
  PointerEvent,
  ReactNode,
  RefObject,
} from 'react';
import {
  buildColumnMenuItems,
  type ColumnMenuMove,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/columnMenuItems';
import type { ColumnStepDirection } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/columnStepMove';
import type { ColumnWidthLimits } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/columnWidthBox';
import { formatLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeText';
import { toAriaKeyShortcuts } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/ariaKeyShortcuts';
import { isMacPlatform } from '@ishibashi0112/spreadsheet-grid-core/internal/utils/platform';
import { MENU_PANEL_CUSTOM_CLASS } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/popoverSupport';
import type {
  GridColumnPinned,
  GridMenuActionItem,
  GridMenuContext,
  GridMenuSubmenuItem,
  GridSortDirection,
} from '../model/gridTypes';
import { ColumnWidthBox } from './ColumnWidthBox';
import { usePopupSlots } from '../hooks/usePopupSlots';
import type { ColumnMenuLayout } from '../hooks/useColumnMenuController';
import type { GridResolvedSlots } from '../model/gridTypes';
import { usePopupContainer, usePortalTokens } from '../hooks/usePortalTokens';
import { useFeatureLocaleText } from '../hooks/useGridLocaleText';
import type { DEFAULT_COLUMN_MENU_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextFeatures';

// 追加(13-A2): サブメニューの幅と、ルートメニューとの水平間隔です。
//             左右どちらへ開くかの判定(viewport はみ出し)にも使います。
const SUBMENU_WIDTH = 180;
const SUBMENU_GAP = 4;
const VIEWPORT_MARGIN = 8;

// 追加(13-B1): サブメニューを持つルート項目の識別キーです。
//             openSubmenuKey(string | null) との比較で開閉を判定します。
//             13-B 後続でサブメニュー持ち項目を増やす場合はキーを追加します。
const PIN_SUBMENU_KEY = 'pin';
// 追加(1.2.0 の確かめ直し L): 項目の下に開いた小メニューを開いた直後の、同じ所への 2 回目のタップは項目を選ばせません
//   (スマートフォンで「列の固定」をダブルタップすると、開いた小メニューを見せるためにパネルがスクロールし、指の下へ来た
//   「左に固定」を 2 回目のタップが選んでいた。1.1.0 から)。ダブルタップの間隔と指のぶれの範囲です。
const REPEAT_TAP_MS = 500;
const REPEAT_TAP_PX = 24;
type TapPoint = { x: number; y: number; at: number };
const isRepeatTap = (first: TapPoint | null, event: MouseEvent): boolean =>
  first !== null &&
  event.detail > 0 &&
  event.timeStamp - first.at < REPEAT_TAP_MS &&
  Math.abs(event.clientX - first.x) <= REPEAT_TAP_PX &&
  Math.abs(event.clientY - first.y) <= REPEAT_TAP_PX;

type ColumnMenuPopoverProps = {
  isOpen: boolean;
  // 追加(TH-DK-2): ダークテーマ修飾子クラス('ssg-theme-dark' | 'ssg-theme-class' | undefined)。ポータルは
  //   .ssg-root 外のため、root と同じ修飾子を自身の root 要素へ直接付与します。
  themeClassName?: string;
  // 追加(slot-props): classNames 由来の解決済みスロット表(popover = パネル root / menuItem = 項目)。
  slots?: GridResolvedSlots;
  title: string;
  columnKey: string;
  // 追加(③): フィルターをメニューへ集約します。canFilter=false(enableColumnFilter=false や
  //          この列に filterType 未設定)のときは項目を出しません。クリックで列メニューを閉じて
  //          フィルター popover を開く配線は SpreadsheetGrid 側(onOpenFilter)が担います。
  canFilter: boolean;
  onOpenFilter: () => void;
  // 追加(13-B4): ソート(昇順/降順)をメニューから操作するための状態とハンドラです。
  //             canSort=false(enableSorting=false 相当)のときは項目自体を出しません
  //             (AG Grid の sortable:false でソート項目が消えるのと同じ挙動です)。
  //             sortDirection はこの列の現在のソート方向で、✓ 表示の単一ソースです。
  //             同じ方向を再選択したときの「解除」判定は SpreadsheetGrid 側が行います。
  canSort: boolean;
  sortDirection: GridSortDirection;
  onSortChange: (direction: Exclude<GridSortDirection, null>) => void;
  // 追加(MS-3-1): 並び替え管理パネル(SortManagementPanel)を開くハンドラです。
  //             canSort=true のときだけ、昇順/降順の下にリーフ項目として出します
  //             (サブメニューではなく別 popover を開く点は「列の表示」と同じ作法です)。
  //             クリックで列メニューを閉じてパネルを開く配線は SpreadsheetGrid 側が担います。
  // 変更(差し込み式 段階 3): ツールパネルの機能が無い構成では渡さず、項目を出しません(下の 2 つも同じ)。
  onOpenSortManager?: () => void;
  // 追加(FM-1): フィルター管理パネル(FilterManagementPanel)を開くハンドラです。
  //             canManageFilters はグリッドレベルの enableColumnFilter 相当です(canFilter と
  //             違い「この列に filterType があるか」は見ません — パネルは全列のフィルターを
  //             扱うためです)。canSort=false でも項目は出ます(並び替えブロックの直後)。
  //             クリックで列メニューを閉じてパネルを開く配線は SpreadsheetGrid 側が担います。
  canManageFilters: boolean;
  onOpenFilterManager?: () => void;
  // 追加: 開いている列の現在の固定状態です(✓ 表示に使います)。
  pinned: GridColumnPinned | undefined;
  // 追加: onColumnsChange 未指定時は false になり、固定切替の項目を無効化します
  //       (columns は controlled props のため、callback なしでは反映できません)。
  canChangePinned: boolean;
  layout: ColumnMenuLayout | null;
  popoverRef: RefObject<HTMLDivElement | null>;
  onPinnedChange: (
    columnKey: string,
    pinned: GridColumnPinned | undefined,
  ) => void;
  // 追加(13-B1): 幅自動調整のハンドラです。幅は grid 内部 state(columnWidths)で
  //             管理されるため、pinned と違い onColumnsChange の有無に依存せず
  //             常に有効です(手動リサイズと同じ扱い)。
  // 変更(差し込み式 段階 2): 列幅の自動調整の機能が無い構成では渡さず、2 つの項目を出しません。
  onAutosizeColumn?: (columnKey: string) => void;
  onAutosizeAllColumns?: () => void;
  // 追加(13-B2-1): 列の表示/非表示パネル(ColumnChooserPanel)を開くハンドラです。
  //             この項目はサブメニューではなく別 popover を開くリーフ項目です
  //             (クリックで列メニューを閉じてパネルを開きます。配線は SpreadsheetGrid 側)。
  onOpenColumnChooser?: () => void;
  // 追加(13-B2-3 / gpt5.5対応): 列メニュー root の「列のリセット」用です。
  //             columns は controlled props のため、onColumnsChange 未指定時は無効化します。
  canResetColumns: boolean;
  onResetColumns: () => void;
  // 追加(段階 2 DU-24): 「この列でグループ化」/「グループ化を外す」(グループ化の入口を出す条件はシェルが決め、出さないときは渡さない)。
  onGroupByColumn?: () => void;
  onUngroup?: () => void;
  // 追加(1.6.0 の実アプリの点検 G5-02): この列が入っている列のグループの開閉(列のグループの機能があるときだけ。label はシェルが
  //   文言から作る)。キーボードだけでも開閉できるように、メニューの一番上に出します。
  columnGroupToggles?: readonly { key: string; label: string; open: boolean }[] | undefined;
  onToggleColumnGroup?: ((groupKey: string, open: boolean) => void) | undefined;
  // 追加(2.12.0 / アクセシビリティ): 引かずに列を動かす項目(この列と、入っているグループ。機能と onColumnsChange があるときだけ)。
  columnMoves?: readonly ColumnMenuMove[] | undefined;
  onMoveColumn?: ((direction: ColumnStepDirection, groupKey?: string | undefined) => void) | undefined;
  // 追加(2.12.0): 「列の幅…」。開いている間は項目の代わりに幅を打つ欄(ColumnWidthBox)を出します。
  isWidthOpen: boolean;
  columnWidth: number;
  columnWidthLimits: ColumnWidthLimits;
  onOpenColumnWidth: () => void;
  onColumnWidthChange: (width: number) => void;
  onRequestClose: () => void;
};

export function ColumnMenuPopover({
  isOpen,
  themeClassName,
  slots,
  title,
  columnKey,
  canFilter,
  onOpenFilter,
  canSort,
  sortDirection,
  onSortChange,
  onOpenSortManager,
  canManageFilters,
  onOpenFilterManager,
  pinned,
  canChangePinned,
  layout,
  popoverRef,
  onPinnedChange,
  onAutosizeColumn,
  onAutosizeAllColumns,
  onOpenColumnChooser,
  canResetColumns,
  onResetColumns,
  onGroupByColumn,
  onUngroup,
  columnGroupToggles,
  onToggleColumnGroup,
  columnMoves,
  onMoveColumn,
  isWidthOpen,
  columnWidth,
  columnWidthLimits,
  onOpenColumnWidth,
  onColumnWidthChange,
  onRequestClose,
}: ColumnMenuPopoverProps) {
  // 追加(英語対応): 文言(localeText)。
  const texts = useFeatureLocaleText<typeof DEFAULT_COLUMN_MENU_LOCALE_TEXT>();
  // 追加(2.4.0 / ポップアップの差し替え口の 2 回目): メニューの中身・項目の中身を描く口(書かない表は今の中身)。
  const { renderMenu, renderMenuItem } = usePopupSlots();
  // 変更(13-B1): isPinSubmenuOpen: boolean → openSubmenuKey: string | null へ一般化します
  //             (13-A2 セッションの設計決定どおり)。
  //   - サブメニューを持つルート項目: onPointerEnter で setOpenSubmenuKey(自分の key)
  //   - サブメニューを持たないルート項目: onPointerEnter で setOpenSubmenuKey(null)
  //     (= 開いているカスケードが閉じる。AG Grid の挙動の肝)
  // 注記: AG Grid と同様、一度開いたサブメニューはポインタが離れても開いたままにし、
  //       別のルート項目へ hover したとき・メニュー自体が閉じたときに閉じます。
  //       チラつき防止のため pointerleave では閉じません。
  const [openSubmenuKey, setOpenSubmenuKey] = useState<string | null>(null);

  // 追加(13-A2): 開いたまま別列へ切り替えた場合(popover は mount されたまま
  //             columnKey だけ変わる)に、サブメニューの開閉状態を初期化します。
  // 変更(13-B1): リセット先を openSubmenuKey = null に読み替えます。
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- prop(columnKey / isOpen)変更時のサブメニュー状態リセットです。render 中調整パターンへの書き換えは可能ですが、動作実績を優先して現状維持しています(React Compiler 導入時に再検討)。
    setOpenSubmenuKey(null);
  }, [columnKey, isOpen]);
  // 追加(1.1.0 の確かめ直しの見直し): 開いたまま別の列へ切り替えたら、パネルのスクロールを先頭へ戻します(画面に収まらない
  //   メニューで「列の固定」の小メニューを項目の下に開いてスクロールした位置が、次の列のメニューに残っていた)。
  useIsomorphicLayoutEffect(() => {
    const panel = popoverRef.current;
    if (panel) {
      panel.scrollTop = 0;
    }
  }, [columnKey, popoverRef]);
  // 追加(DevBI の報告): 表で決まったトークン(--ssg-*)をメニューへ写します(body 直下のため継承で届かない)。
  usePortalTokens(popoverRef, isOpen && layout !== null, themeClassName, { layout });
  // 列の固定のサブメニューも同じトークンの既定値を持つ要素(.ssg-menu-panel)なので、外側のメニューからは継承されません。
  const pinSubmenuRef = useRef<HTMLDivElement>(null);
  // 変更(1.1.0 / AP-07 の見直し): 小メニューはメニューの中に absolute で置くので、位置のずれの打ち消しはしません。
  // 変更(1.1.0 の確かめ直しの見直し): 項目の下に開いている間(下の submenuInline)はパネルの一部なので写さず、横に出すへ
  //   切り替わったときに写し直します(開いたまま画面が高くなると、小メニューが表で決めた色を失っていた)。
  usePortalTokens(
    pinSubmenuRef,
    isOpen && layout !== null && openSubmenuKey === PIN_SUBMENU_KEY && layout.maxHeight === undefined,
    themeClassName,
    { origin: false },
  );
  // 追加(1.1.0 / AP-07): 描く場所(既定はグリッドを囲むダイアログの中、無ければ body)。
  const popupContainer = usePopupContainer(isOpen && layout !== null);
  // 追加(1.0.1 / 2026-11-09 実アプリの総点検 AP-31): キーボード(→ / Enter / Space)で開いたときは小メニューの先頭の項目へ
  //   フォーカスを移します(開いた後の描画で)。← で閉じて「列の固定」へ戻ります。
  const pinButtonRef = useRef<HTMLButtonElement>(null);
  const pinOpenTap = useRef<TapPoint | null>(null);
  // 追加(1.1.0 / AP-33): 固定できないときの注記を、小メニューの項目の説明として読ませます(メニューの中の素の文は読まれにくい)。
  const pinNoteId = useId();
  const focusPinSubmenuOnOpen = useRef(false);
  const focusFirstPinItem = (): boolean => {
    const item = pinSubmenuRef.current?.querySelector<HTMLElement>('.ssg-menu-item:not(:disabled)');
    item?.focus();
    return item != null;
  };
  useEffect(() => {
    if (openSubmenuKey !== PIN_SUBMENU_KEY) {
      return;
    }
    // 追加(1.1.0 の確かめ直し X-1): 項目の下に開いたときは、開いた項目をパネルの中で見せます。
    const submenu = pinSubmenuRef.current;
    if (submenu?.classList.contains('ssg-menu-subgroup') && typeof submenu.scrollIntoView === 'function') {
      submenu.scrollIntoView({ block: 'nearest' });
    }
    if (!focusPinSubmenuOnOpen.current) {
      return;
    }
    focusPinSubmenuOnOpen.current = false;
    focusFirstPinItem();
  }, [openSubmenuKey]);

  if (!isOpen || !layout || !popupContainer) {
    return null;
  }

  const isPinSubmenuOpen = openSubmenuKey === PIN_SUBMENU_KEY;
  // 追加(1.1.0 の確かめ直し X-1): メニューが画面の高さに収まらずパネルの中でスクロールするときは、「列の固定」の小メニューを
  //   横に出さず項目の下に開きます(横に出すと小メニューがパネルの枠で切れて押せなかった。スマートフォンや低い画面で、
  //   1.0 から)。このときはホバーで開け閉めしません(開くと下の項目が動くため。押す / → で開き、← で閉じる)。
  const submenuInline = layout.maxHeight !== undefined;
  const closeSubmenuOnHover = () => {
    if (!submenuInline) {
      setOpenSubmenuKey(null);
    }
  };

  // 追加(13-A2): サブメニューを右に開くと viewport をはみ出す場合は左へ開きます
  //             (AG Grid と同じフリップ挙動です)。layout はルートメニューの
  //             fixed 座標なので、右端 = layout.left + layout.width です。
  const submenuOpensLeft =
    layout.left + layout.width + SUBMENU_GAP + SUBMENU_WIDTH >
    window.innerWidth - VIEWPORT_MARGIN;
  // 追加(英語対応の確かめ直し): 左へ開いても画面の左端からはみ出す(スマートフォンの幅など)ときは、画面の中に収まる位置で
  //   ルートメニューに重ねます(これまでは左へはみ出し、「左に固定」などの ✓ が見えなかった)。基準の行の左端は
  //   ルートメニューの左端 + パネルの padding(8) + border(1)。
  const submenuOverlapLeft =
    submenuOpensLeft && layout.left - SUBMENU_GAP - SUBMENU_WIDTH < VIEWPORT_MARGIN
      ? Math.max(VIEWPORT_MARGIN, Math.min(window.innerWidth - VIEWPORT_MARGIN - SUBMENU_WIDTH, layout.left - SUBMENU_GAP - SUBMENU_WIDTH)) -
        (layout.left + 9)
      : undefined;

  const wrapperStyle: CSSProperties = {
    position: 'fixed',
    top: layout.top,
    left: layout.left,
    width: layout.width,
    zIndex: 1000,
    // 追加(touch): viewport に収まらないときだけパネル内スクロールにします(通常は未指定)。
    ...(layout.maxHeight !== undefined
      ? { maxHeight: layout.maxHeight, overflowY: 'auto' as const }
      : {}),
  };

  // 追加(13-A2): サブメニューはルート項目(position: relative の行)を基準に
  //             絶対配置します。top: -9 はパネルの padding(8) + border(1) ぶんを
  //             相殺し、サブメニューの先頭項目をルート項目と上端揃えにするためです。
  const submenuStyle: CSSProperties = {
    position: 'absolute',
    top: -9,
    ...(submenuOverlapLeft !== undefined
      ? { left: submenuOverlapLeft }
      : submenuOpensLeft
        ? { right: `calc(100% + ${SUBMENU_GAP}px)` }
        : { left: `calc(100% + ${SUBMENU_GAP}px)` }),
    width: SUBMENU_WIDTH,
    zIndex: 1,
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    // 追加: popover 内 pointer 操作を grid 側へ伝播させません
    //       (列選択開始や outside click 判定との競合を避けます)。
    event.stopPropagation();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // 追加: portal 内 keyboard イベントを React ツリー上の parent へ流しません。
    //       Escape での close は controller の window keydown リスナーが担当します。
    // 変更(POP-KEY): capture 相(onKeyDownCapture)→ bubble 相(onKeyDown)へ変更します。
    //   capture 相の stopPropagation() はネイティブ伝播ごと止めるため、パネル内部要素の
    //   bubble 相 onKeyDown や window(bubble)リスナーまで殺してしまいます
    //   (ColumnFilterPopover の SF-ENTER fix と同一パターンの統一です)。bubble 相なら
    //   「内部要素のハンドラが先に処理 → 最後にここで外側への合成バブリングだけ遮断」に
    //   なり、Escape close は controller 側の capture 登録(POP-KEY)が受けます。
    event.stopPropagation();
  };

  // 変更(2.4.0 / ポップアップの差し替え口の 2 回目): 出す項目・並び・区切り・押せるか・選ばれているかは core の
  //   logic/columnMenuItems が決め、ここはその項目を順に描きます(DOM は前と同じ)。renderMenu の ctx.items と renderMenuItem へも
  //   同じ項目を渡します。
  const items = buildColumnMenuItems({
    texts,
    columnKey,
    columnGroupToggles,
    onToggleColumnGroup,
    canFilter,
    onOpenFilter,
    canSort,
    sortDirection,
    onSortChange,
    onOpenSortManager,
    canManageFilters,
    onOpenFilterManager,
    onGroupByColumn,
    onUngroup,
    pinned,
    canChangePinned,
    onPinnedChange,
    columnMoves,
    onMoveColumn,
    isMac: isMacPlatform(),
    onOpenColumnWidth,
    onAutosizeColumn,
    onAutosizeAllColumns,
    onOpenColumnChooser,
    canResetColumns,
    onResetColumns,
  });
  // 追加(2.4.0 / 2 回目): メニューの中身を描く口(undefined なら今の中身)。描いた中身の枠は中身の幅に合わせます。
  const drawn =
    renderMenu !== undefined && !isWidthOpen
      ? renderMenu({
          menu: 'column',
          title,
          columnKey,
          items,
          params: null,
          close: onRequestClose,
          texts: { close: texts.close },
        } satisfies GridMenuContext<object>)
      : undefined;
  const custom = drawn !== undefined;
  const widthLabel = formatLocaleText(texts.columnWidthTitle, { column: title });
  // 項目の中身(renderMenuItem が返したもの。undefined なら今の中身)。
  const itemContent = (item: GridMenuActionItem, fallback: ReactNode): ReactNode => {
    const content = renderMenuItem?.(item, { menu: 'column', columnKey });
    return content !== undefined ? content : fallback;
  };
  const itemClassName = (extra?: string | false) => cx('ssg-menu-item', extra, slots?.menuItem?.className);

  const renderAction = (item: GridMenuActionItem): ReactNode => {
    if (item.name === 'sortAscending' || item.name === 'sortDescending') {
      // 昇順 / 降順で並び替え(13-B4)。今の方向に ✓(未適用は方向のアイコン ↑ / ↓)。同じ方向をもう一度選ぶと解除
      //   (解除の判定はシェル)。
      const checked = item.checked === true;
      return (
        <button
          key={item.id}
          type="button"
          onPointerEnter={closeSubmenuOnHover}
          onClick={item.select}
          role="menuitemradio"
          aria-checked={checked}
          className={itemClassName()}
          style={slots?.menuItem?.style}
        >
          {itemContent(
            item,
            <>
              {/* 注記: 14px 列は他項目の ✓ 列と左端を揃えます。未適用時は方向アイコン(↑/↓)を、適用中は ✓ を出します。 */}
              <span className={cx('ssg-menu-sort-icon', checked && 'ssg-menu-sort-icon--active')} aria-hidden="true">
                {checked ? '✓' : item.name === 'sortAscending' ? '↑' : '↓'}
              </span>
              <span className={cx('ssg-menu-label', checked && 'ssg-menu-label--sorted')}>{item.label}</span>
            </>,
          )}
        </button>
      );
    }
    if (item.name === 'resetColumns') {
      // 列のリセット(13-B2-3)。onColumnsChange が無い表では押せない形(理由はツールチップ)。
      return (
        <button
          key={item.id}
          type="button"
          role="menuitem"
          aria-disabled={item.disabled}
          tabIndex={item.disabled ? -1 : 0}
          data-ssg-tooltip={item.hint}
          onPointerEnter={closeSubmenuOnHover}
          onClick={item.select}
          // 修正(audit V-15): 他の項目と同じく menuItem スロット(classNames.menuItem 等)を適用します。
          className={itemClassName(item.disabled && 'ssg-menu-item--disabled')}
          style={slots?.menuItem?.style}
        >
          {itemContent(
            item,
            <>
              <span className="ssg-menu-icon" />
              <span className="ssg-menu-label">{item.label}</span>
            </>,
          )}
        </button>
      );
    }
    // そのほか(列のグループの開閉・フィルター…・並び替えを管理…・フィルターを管理…・グループ化・幅の自動調整・列の表示)。
    //   列の移動・列の幅… も)。押せない項目(端の列の「左へ移動」)は Tab と ↑↓ で飛ばします。
    //   hover で開いているカスケード(列の固定)を閉じ、✓ 列ぶんのスペーサで他の項目と左端をそろえます。押したときに
    //   列メニューを閉じるのはシェルの処理。
    return (
      <button
        key={item.id}
        type="button"
        role="menuitem"
        disabled={item.disabled}
        aria-keyshortcuts={item.shortcut === undefined ? undefined : toAriaKeyShortcuts(item.shortcut)}
        onPointerEnter={closeSubmenuOnHover}
        onClick={item.select}
        className={itemClassName()}
        style={slots?.menuItem?.style}
      >
        {itemContent(
          item,
          <>
            <span className="ssg-menu-icon" />
            <span className="ssg-menu-label">{item.label}</span>
            {item.shortcut !== undefined && (
              <span className="ssg-menu-shortcut" aria-hidden="true">
                {item.shortcut}
              </span>
            )}
          </>,
        )}
      </button>
    );
  };

  const renderPinSubmenu = (submenu: GridMenuSubmenuItem): ReactNode => (
    // ── 列の固定 ›(小メニューの親)── サブメニューはこの行(position: relative)基準で絶対配置します。パネル自体は overflow を
    //   持たないため、wrapper の外側(右隣 / 左隣)へはみ出して表示されます。popoverRef(wrapper)の子孫なので、controller の
    //   outside-pointerdown 判定(contains)にもそのまま含まれます。
    <div key={submenu.id} className="ssg-menu-submenu-anchor" role="none">
      <button
        ref={pinButtonRef}
        type="button"
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={isPinSubmenuOpen}
        onPointerEnter={(event) => {
          // 変更(13-B1): AG Grid と同様、hover でこの項目のサブメニューを開きます。
          // 変更(1.0.1 / AP-31): マウスのときだけ。タッチでは押すと pointerenter が先に来て開き、続く click の
          //   トグルで閉じていた(iPad)。スマホでは開いた小メニューが指の下に重なり、click がその項目を選んでいた。
          if (event.pointerType === 'mouse' && !submenuInline) {
            setOpenSubmenuKey(PIN_SUBMENU_KEY);
          }
        }}
        onClick={(event) => {
          // 変更(1.0.1 / AP-31): トグルではなく開くだけ(閉じるのは別の項目へのホバー・← ・メニューを閉じたとき)。
          //   キーボード(Enter / Space = detail 0)では先頭の項目へ。
          if (event.detail === 0) {
            if (isPinSubmenuOpen) {
              // 変更(1.1.0 の確かめ直しの見直し): 項目の下に開いていて押せる項目が無い(固定を変えられない)ときは閉じます。
              if (!focusFirstPinItem() && submenuInline) {
                setOpenSubmenuKey(null);
              }
              return;
            }
            focusPinSubmenuOnOpen.current = true;
          } else if (submenuInline && isPinSubmenuOpen) {
            // 項目の下に開いているときは、押し直すと閉じます。
            setOpenSubmenuKey(null);
            return;
          }
          pinOpenTap.current = event.detail > 0 ? { x: event.clientX, y: event.clientY, at: event.timeStamp } : null;
          setOpenSubmenuKey(PIN_SUBMENU_KEY);
        }}
        onKeyDown={(event) => {
          // 追加(1.1.0 の確かめ直しの見直し): 項目の下に開いているときは、この項目の上の ← でも閉じます。
          if (event.key === 'ArrowLeft' && submenuInline && isPinSubmenuOpen) {
            event.preventDefault();
            setOpenSubmenuKey(null);
            return;
          }
          // 追加(1.0.1 / AP-31): → で小メニューを開いて先頭の項目へ。
          if (event.key !== 'ArrowRight') {
            return;
          }
          event.preventDefault();
          if (isPinSubmenuOpen) {
            focusFirstPinItem();
          } else {
            focusPinSubmenuOnOpen.current = true;
            setOpenSubmenuKey(PIN_SUBMENU_KEY);
          }
        }}
        className={itemClassName(isPinSubmenuOpen && 'ssg-menu-item--active')}
        style={slots?.menuItem?.style}
      >
        {/* 注記: ✓ 列との左端揃えのため、サブメニュー項目と同じ幅のスペーサを置きます。*/}
        <span className="ssg-menu-icon" />
        <span className="ssg-menu-label">{submenu.label}</span>
        <span className="ssg-menu-caret" aria-hidden="true">
          ›
        </span>
      </button>

      {/* ── サブメニュー: 固定しない / 左に固定 / 右に固定 ── */}
      {isPinSubmenuOpen && (
        <div
          ref={pinSubmenuRef}
          role="menu"
          aria-label={submenu.label}
          className={submenuInline ? 'ssg-menu-subgroup' : cx('ssg-menu-panel', themeClassName, slots?.popover?.className)}
          style={submenuInline ? undefined : { ...slots?.popover?.style, ...submenuStyle }}
          onKeyDown={(event) => {
            // 追加(1.0.1 / AP-31): ← で小メニューを閉じて「列の固定」へ戻ります。
            if (event.key !== 'ArrowLeft') {
              return;
            }
            event.preventDefault();
            setOpenSubmenuKey(null);
            pinButtonRef.current?.focus();
          }}
        >
          {submenu.items.map((item) => {
            if (item.kind !== 'action') {
              return null;
            }
            const isSelected = item.checked === true;
            return (
              <button
                key={item.id}
                type="button"
                disabled={item.disabled}
                role="menuitemradio"
                aria-checked={isSelected}
                aria-describedby={item.disabled ? pinNoteId : undefined}
                onClick={(event) => {
                  if (item.disabled || (submenuInline && isRepeatTap(pinOpenTap.current, event))) {
                    return;
                  }
                  // 注記: 現在値と同じ項目を選んでも閉じるだけになります(no-op 判定はシェル側)。
                  item.select();
                }}
                className={itemClassName()}
                style={slots?.menuItem?.style}
              >
                {itemContent(
                  item,
                  <>
                    {/* 追加: 現在の固定状態に ✓ を出します(未選択は幅だけ確保して揃えます)。*/}
                    <span className={cx('ssg-menu-check', !isSelected && 'ssg-menu-check--hidden')} aria-hidden="true">
                      ✓
                    </span>
                    <span className="ssg-menu-label">{item.label}</span>
                  </>,
                )}
              </button>
            );
          })}

          {submenu.hint !== undefined && (
            <div id={pinNoteId} role="none" className="ssg-menu-note">
              {submenu.hint}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return createPortal(
    <div
      ref={popoverRef}
      onPointerDown={handlePointerDown}
      onKeyDown={handleKeyDown}
      onContextMenu={(event) => {
        // 追加: メニュー上での右クリックはブラウザ標準メニューを出しません。
        event.preventDefault();
      }}
      // 追加(1.1.0 / 2026-11-09 実アプリの総点検 AP-33): メニューとして支援技術へ伝えます(これまではボタンの並び)。
      //   マウスで開いたときはパネルにフォーカスを置きます(controller。これまでは body のまま)。
      // 変更(2.12.0): 幅を打つ欄の間はメニューではなくダイアログ(中に入力欄を持つため)。
      role={isWidthOpen ? 'dialog' : 'menu'}
      aria-label={isWidthOpen ? widthLabel : title}
      tabIndex={-1}
      className={cx('ssg-menu-panel', custom && MENU_PANEL_CUSTOM_CLASS, themeClassName, slots?.popover?.className)}
      style={{ ...slots?.popover?.style, ...wrapperStyle, ...(custom ? { width: undefined } : null) }}
    >
      {isWidthOpen ? (
        <ColumnWidthBox
          key={columnKey}
          title={title}
          label={widthLabel}
          width={columnWidth}
          limits={columnWidthLimits}
          onChange={onColumnWidthChange}
          onClose={onRequestClose}
        />
      ) : custom ? (
        drawn
      ) : (
        <>
          <div className="ssg-menu-title" aria-hidden="true">
            {title}
          </div>

          {items.map((item) => {
            if (item.kind === 'separator') {
              return <div key={item.id} role="separator" className="ssg-menu-separator" />;
            }
            if (item.kind === 'submenu') {
              return renderPinSubmenu(item);
            }
            return item.kind === 'action' ? renderAction(item) : null;
          })}

          <div className="ssg-menu-footer" role="none">
            <button type="button" role="menuitem" onClick={onRequestClose} className="ssg-menu-close-btn">
              {texts.close}
            </button>
          </div>
        </>
      )}
    </div>,
    popupContainer,
  );
}

export default ColumnMenuPopover;