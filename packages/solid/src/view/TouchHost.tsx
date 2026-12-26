// 追加(2.10.0 / タッチ操作 touch): 機能 touch の入口です(React 版の view/TouchHost.tsx と同じ)。指で触れる端末かを
//   見張り(core utils/touchDevice)、触れる端末だけでタッチの部品(後から読むかたまり view/TouchLayer)を読んで描きます。
//   マウスだけの PC では何も読まず、何も描きません。読めるまで・読めなかったときは、タッチの部品が無いだけで表は
//   ふつうに使えます(失敗は console.error に出す)。
import { Show, untrack } from 'solid-js';
import { createTouchDeviceStore } from '@ishibashi0112/spreadsheet-grid-core/internal/utils/touchDevice';
import { createExternalStoreSignal } from '../primitives/externalStore';
import { createLazyModuleSignal, touchLayerModule } from './lazyPopups';
import type { TouchLayerProps } from './TouchLayer';

export type TouchHostProps<T extends object> = Omit<TouchLayerProps<T>, 'isTouching'> & {
  // 表を最後に押したのが指か(この部品が後から届く表 /lazy で、届く前に触っていたとき)。
  wasTouched: () => boolean;
};

export function TouchHost<T extends object>(props: TouchHostProps<T>) {
  const device = createTouchDeviceStore(() => props.wasTouched());
  const available = createExternalStoreSignal(
    { subscribe: device.subscribe, getSnapshot: device.isAvailable, getServerSnapshot: () => false },
    'touchDevice',
  );
  const views = createLazyModuleSignal(touchLayerModule, { needed: available, prefetch: () => false }, 'touchLayer');
  return (
    <Show when={views()}>
      {(loaded) => {
        // 読み込んだ部品は変わらない(1 回読めば同じもの)ので、追わずに読む。
        const TouchLayer = untrack(loaded).TouchLayer;
        return (
          <TouchLayer<T>
            isTouching={device.isTouching}
            gridRootRef={props.gridRootRef}
            scrollContainerRef={props.scrollContainerRef}
            geometry={props.geometry}
            rowModel={props.rowModel}
            orderedColumns={props.orderedColumns}
            handleSelection={props.handleSelection}
            selection={props.selection}
            activeCell={props.activeCell}
            startFill={props.startFill}
            fillTarget={props.fillTarget}
            startHandleDrag={props.startHandleDrag}
            cancelPendingTouchTap={props.cancelPendingTouchTap}
            noteFollowMove={props.noteFollowMove}
            isEditing={props.isEditing}
            finishEditing={props.finishEditing}
            getMenuArgs={props.getMenuArgs}
            menuState={props.menuState}
            menuRef={props.menuRef}
            onCloseMenu={props.onCloseMenu}
            themeClassName={props.themeClassName}
            slots={props.slots}
          />
        );
      }}
    </Show>
  );
}