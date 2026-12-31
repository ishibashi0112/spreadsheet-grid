// 追加(/lazy の初回を軽くする 2026-12-28): 列メニューの中身(controllers/columnMenuController)が届く前に押された「開く」操作を
//   控えに積む窓口です。イベントの currentTarget はイベントの後で null になるので、ここで取り出しておきます。判定(左ボタン
//   だけ・離したとき = click で開く・押下を伴わない click)は columnMenuController と同じです。React 版と Solid 版で共有します。
import type { GridColumn } from '../model/gridTypes.unbound';
import type {
  ColumnMenuController,
  MenuButtonClickEvent,
  MenuButtonPointerEvent,
  MenuContextEvent,
} from './columnMenuController';
import type { LateCommandQueue } from './lateCommandQueue';

export type PendingColumnMenu<T extends object> = Pick<
  ColumnMenuController<T>,
  'openFromButton' | 'openFromButtonClick' | 'openFromContextMenu' | 'openFromKeyboard' | 'close'
>;

const noop = () => undefined;

export const createPendingColumnMenu = <T extends object,>(
  queue: Pick<LateCommandQueue<PendingColumnMenu<T>>, 'push' | 'clear'>,
): PendingColumnMenu<T> => {
  let pressedAnchor: HTMLButtonElement | null = null;

  const openLater = (column: GridColumn<T>, anchor: HTMLButtonElement) => {
    queue.push((controller) => {
      if (anchor.isConnected) {
        controller.openFromButtonClick(column, {
          // 押して開いた(= 先頭の項目へフォーカスを移さない)形で渡します。
          detail: 1,
          currentTarget: anchor,
          preventDefault: noop,
          stopPropagation: noop,
        });
      }
    });
  };
  const openFromKeyboard = (column: GridColumn<T>, anchor: HTMLElement) => {
    queue.push((controller) => {
      if (anchor.isConnected) {
        controller.openFromKeyboard(column, anchor);
      }
    });
  };

  return {
    openFromButton: (_column, event: MenuButtonPointerEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.button === 0) {
        pressedAnchor = event.currentTarget;
      }
    },
    openFromButtonClick: (column, event: MenuButtonClickEvent) => {
      const anchor = event.currentTarget;
      const fromKeyboard = pressedAnchor !== anchor && event.detail === 0;
      pressedAnchor = null;
      if (fromKeyboard) {
        openFromKeyboard(column, anchor);
      } else {
        openLater(column, anchor);
      }
      event.preventDefault();
      event.stopPropagation();
    },
    openFromContextMenu: (column, event: MenuContextEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const { clientX, clientY } = event;
      queue.push((controller) => {
        controller.openFromContextMenu(column, { clientX, clientY, preventDefault: noop, stopPropagation: noop });
      });
    },
    openFromKeyboard,
    close: queue.clear,
  };
};