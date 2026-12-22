// 追加(バッチ②/コンテキストメニュー): ボディのセル/行に対する完全カスタムメニューの portal 描画です。
//   ライブラリは既定項目を持たず、getContextMenuItems が返した項目配列(action / separator / custom)
//   だけを描画します。外装は列メニューと同じ .ssg-menu-panel / .ssg-menu-item を再利用します
//   (portal 先 = document.body で .ssg-root 外のため、CSS はリテラル色で定義済み)。
import { createPortal } from 'react-dom';
import { cx } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/cx';
import { toAriaKeyShortcuts } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/ariaKeyShortcuts';
import { toContextMenuSlotAction, toContextMenuSlotItems } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/contextMenuSlot';
import { MENU_PANEL_CUSTOM_CLASS } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/popoverSupport';
import type {
  CSSProperties,
  KeyboardEvent,
  PointerEvent,
  RefObject,
} from 'react';
import type {
  GridContextMenuItem,
  GridContextMenuParams,
  GridMenuContext,
  GridResolvedSlots,
} from '../model/gridTypes';
import type { CellContextMenuLayout } from '../hooks/useCellContextMenuController';
import { usePopupContainer, usePortalTokens } from '../hooks/usePortalTokens';
import { usePopupSlots } from '../hooks/usePopupSlots';
import { useGridLocaleText } from '../hooks/useGridLocaleText';

type CellContextMenuPopoverProps = {
  isOpen: boolean;
  // 追加(TH-DK-2): ダークテーマ修飾子クラス('ssg-theme-dark' | 'ssg-theme-class' | undefined)。ポータルは
  //   .ssg-root 外のため、root と同じ修飾子を自身の root 要素へ直接付与します。
  themeClassName?: string;
  // 追加(slot-props): classNames 由来の解決済みスロット表(popover = パネル root / menuItem = 項目)。
  slots?: GridResolvedSlots;
  items: GridContextMenuItem[];
  layout: CellContextMenuLayout | null;
  popoverRef: RefObject<HTMLDivElement | null>;
  onRequestClose: () => void;
  // 追加(1.2.0 / 1.1.0 の確かめ直し RV3-H2): メニューの読み上げの名前(localeText の contextMenuCell / contextMenuRow)。
  ariaLabel?: string;
  // 追加(2.4.0 / ポップアップの差し替え口の 2 回目): 開いたときの params(renderMenu の ctx.params / ctx.columnKey)。
  params?: GridContextMenuParams<object> | null;
};

export function CellContextMenuPopover({
  isOpen,
  themeClassName,
  slots,
  items,
  layout,
  popoverRef,
  onRequestClose,
  ariaLabel,
  params = null,
}: CellContextMenuPopoverProps) {
  // 追加(2.4.0 / 2 回目): メニューの中身・項目の中身を描く口(書かない表は今の中身)。
  const { renderMenu, renderMenuItem } = usePopupSlots();
  const localeTexts = useGridLocaleText();
  // 追加(DevBI の報告): 表で決まったトークン(--ssg-*)をメニューへ写します(body 直下のため継承で届かない)。
  usePortalTokens(popoverRef, isOpen && layout !== null, themeClassName, { layout });
  // 追加(1.1.0 / AP-07): 描く場所(既定はグリッドを囲むダイアログの中、無ければ body)。
  const popupContainer = usePopupContainer(isOpen && layout !== null);
  if (!isOpen || !layout || !popupContainer) {
    return null;
  }

  // 追加(2.4.0 / 2 回目): 口へ渡す項目(口を書いた表だけ作る)。select() は内製の項目を押したときと同じ(onSelect の後に閉じる)。
  const columnKey = params !== null && params.target.type === 'cell' ? params.target.column.key : null;
  const drawn =
    renderMenu !== undefined
      ? renderMenu({
          menu: 'cell',
          title: ariaLabel ?? '',
          columnKey,
          items: toContextMenuSlotItems(items, onRequestClose),
          params,
          close: onRequestClose,
          texts: { close: localeTexts.close },
        } satisfies GridMenuContext<object>)
      : undefined;
  // 描いた中身の枠は中身の幅に合わせます(.ssg-menu-panel--custom。幅の指定を外す)。
  const custom = drawn !== undefined;

  const wrapperStyle: CSSProperties = {
    position: 'fixed',
    top: layout.top,
    left: layout.left,
    ...(custom ? null : { width: layout.width }),
    zIndex: 1000,
    // 追加(1.2.0 の見直し QH-2): 画面に収まらないときは高さを抑えてスクロール(列メニューと同じ)。
    ...(layout.maxHeight !== undefined ? { maxHeight: layout.maxHeight, overflowY: 'auto' as const } : null),
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    // 追加: popover 内 pointer 操作を grid 側へ伝播させません
    //       (列選択開始や outside click 判定との競合を避けます)。
    event.stopPropagation();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // 追加: portal 内 keyboard を React ツリー parent へ流しません
    //       (Escape での close は controller の window keydown が担当します)。
    // 変更(POP-KEY): capture 相(onKeyDownCapture)→ bubble 相(onKeyDown)へ変更します。
    //   capture 相の stopPropagation() はネイティブ伝播ごと止めるため、パネル内部要素の
    //   bubble 相 onKeyDown や window(bubble)リスナーまで殺してしまいます
    //   (ColumnFilterPopover の SF-ENTER fix と同一パターンの統一です)。bubble 相なら
    //   「内部要素のハンドラが先に処理 → 最後にここで外側への合成バブリングだけ遮断」に
    //   なり、Escape close は controller 側の capture 登録(POP-KEY)が受けます。
    event.stopPropagation();
  };

  return createPortal(
    <div
      ref={popoverRef}
      role="menu"
      aria-label={ariaLabel}
      // 追加(1.1.0 / AP-33): 右クリックで開いたときはパネルにフォーカスを置きます(controller)。
      tabIndex={-1}
      onPointerDown={handlePointerDown}
      onKeyDown={handleKeyDown}
      onContextMenu={(event) => {
        // 追加: メニュー上での右クリックはブラウザ標準メニューを出しません。
        event.preventDefault();
      }}
      className={cx('ssg-menu-panel', custom && MENU_PANEL_CUSTOM_CLASS, themeClassName, slots?.popover?.className)}
      style={{ ...slots?.popover?.style, ...wrapperStyle }}
    >
      {custom ? drawn : items.map((item, index) => {
        // 区切り線。
        if (item.kind === 'separator') {
          return (
            <div
              key={item.id ?? `sep-${index}`}
              // 追加(audit V-14): role="menu" の中の区切りとして公開します。
              role="separator"
              className="ssg-menu-separator"
            />
          );
        }

        // セクション見出し(非インタラクティブ / Menu.Label 相当)。
        if (item.kind === 'label') {
          return (
            <div
              key={item.id ?? `label-${index}`}
              className="ssg-menu-section-label"
              role="presentation"
            >
              {item.label}
            </div>
          );
        }

        // 完全自由描画のエスケープハッチ(レンダラ)。close を渡します。
        if (item.kind === 'custom') {
          return (
            <div key={item.id ?? `custom-${index}`} role="none">
              {item.render({ close: onRequestClose })}
            </div>
          );
        }

        // action(既定: kind 省略 or 'action')。クリックで onSelect 実行後に自動 close。
        //   disabled は native button で click 自体が抑止されます(見た目は --disabled)。
        // 追加(2.4.0 / 2 回目): renderMenuItem が中身を返したら、ボタン(役割・押せるか・キー・押したときの動き)はそのままで
        //   中身だけを差し替えます(undefined なら今の中身)。
        const itemContent =
          renderMenuItem !== undefined
            ? renderMenuItem(toContextMenuSlotAction(item, index, onRequestClose), { menu: 'cell', columnKey })
            : undefined;
        return (
          <button
            key={item.id ?? `action-${index}`}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            // 追加(1.18.0 の見直し): キーは読み上げの名前に入れず、aria-keyshortcuts で渡します(読めない文なら付けない)。
            aria-keyshortcuts={item.shortcut !== undefined ? toAriaKeyShortcuts(item.shortcut) : undefined}
            onClick={() => {
              item.onSelect();
              onRequestClose();
            }}
            className={cx(
              'ssg-menu-item',
              item.danger && 'ssg-menu-item--danger',
              item.disabled && 'ssg-menu-item--disabled',
              slots?.menuItem?.className,
            )}
            style={slots?.menuItem?.style}
          >
            {itemContent !== undefined ? (
              itemContent
            ) : (
              <>
                {/* 左 14px アイコン枠。未指定でも空スペーサとして他項目とラベル左端を揃えます。 */}
                <span className="ssg-menu-icon">{item.icon}</span>
                <span className="ssg-menu-label">{item.label}</span>
                {/* 追加(1.18.0): キーの表示(右に寄せる。表示だけ = 読み上げの名前に入れない)。 */}
                {item.shortcut !== undefined ? (
                  <span className="ssg-menu-shortcut" aria-hidden="true">
                    {item.shortcut}
                  </span>
                ) : null}
              </>
            )}
          </button>
        );
      })}
    </div>,
    popupContainer,
  );
}

export default CellContextMenuPopover;