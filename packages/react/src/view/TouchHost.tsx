// 追加(2.10.0 / タッチ操作 touch): 機能 touch の入口です。指で触れる端末かを見張り(core utils/touchDevice)、触れる
//   端末だけでタッチの部品(view/TouchLayer)を読んで描きます。マウスだけの PC では何も読まず、何も描きません。
//   読めるまで・読めなかったときは、タッチの部品が無いだけで表はふつうに使えます(失敗は console.error に出す)。
import { useState, useSyncExternalStore } from 'react';
import { createTouchDeviceStore } from '@ishibashi0112/spreadsheet-grid-core/internal/utils/touchDevice';
import { touchLayerModule, useLazyModule } from './lazyPopups';
import type { TouchLayerProps } from './TouchLayer';

export type TouchHostProps<T extends object> = Omit<TouchLayerProps<T>, 'isTouching'> & {
  // 表を最後に押したのが指か(この部品が後から届く表 /lazy で、届く前に触っていたとき)。
  wasTouched: () => boolean;
};

const isUnavailable = () => false;

export function TouchHost<T extends object>({ wasTouched, ...props }: TouchHostProps<T>) {
  const [device] = useState(() => createTouchDeviceStore(wasTouched));
  const available = useSyncExternalStore(device.subscribe, device.isAvailable, isUnavailable);
  const views = useLazyModule(touchLayerModule, { needed: available, prefetch: false });
  if (views === null) {
    return null;
  }
  const { TouchLayer } = views;
  return <TouchLayer isTouching={device.isTouching} {...props} />;
}