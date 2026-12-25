// 追加(2.10.0 / タッチ操作 touch): スクロール領域の見えている所の座標(左上から。レイアウトの px)を、画面の座標(client)へ
//   写します。祖先の transform: scale() の倍率も掛けます(logic/elementScale)。
import { resolveElementScale } from '../logic/elementScale';

export const createScrollPointMapper = (scroller: HTMLElement): ((x: number, y: number) => { x: number; y: number }) => {
  const rect = scroller.getBoundingClientRect();
  const scale = resolveElementScale(scroller, rect);
  return (x, y) => ({
    x: rect.left + (scroller.clientLeft + x) * scale.x,
    y: rect.top + (scroller.clientTop + y) * scale.y,
  });
};