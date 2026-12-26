// フィルハンドルを引いている間に出す値の吹き出しの置き場所です(純ロジック。React 版・Solid 版の view/FillHandleLayer が style へ書く)。
//   マウスではポインタの右下、指では指に隠れないように指の上へ出します(画面の左半分では右へ、右半分では左へ伸ばす。幅は
//   styles.css で画面の半分までにしているので、画面の外へは出ない)。

// 引いている間のポインタの位置。isTouch は指で引いているか。
export type FillPointer = { x: number; y: number; isTouch: boolean };

export type FillTooltipPosition = { left: number; top: number; transform: string | undefined };

const MOUSE_OFFSET_X = 14;
const MOUSE_OFFSET_Y = 18;
// 指の中心から、吹き出しの下の端までと、近いほうの横の端まで。
const TOUCH_OFFSET_Y = 44;
const TOUCH_OFFSET_X = 24;
const SCREEN_MARGIN = 8;
// 吹き出しの高さの見込み(画面の上の端で切れないように)。
const TOUCH_TOOLTIP_HEIGHT = 34;

export const resolveFillTooltipPosition = (
  { x, y, isTouch }: FillPointer,
  screenWidth: number,
): FillTooltipPosition => {
  if (!isTouch) {
    return { left: x + MOUSE_OFFSET_X, top: y + MOUSE_OFFSET_Y, transform: undefined };
  }
  const top = Math.max(y - TOUCH_OFFSET_Y, SCREEN_MARGIN + TOUCH_TOOLTIP_HEIGHT);
  return x < screenWidth / 2
    ? { left: Math.max(x - TOUCH_OFFSET_X, SCREEN_MARGIN), top, transform: 'translateY(-100%)' }
    : {
        left: Math.min(x + TOUCH_OFFSET_X, screenWidth - SCREEN_MARGIN),
        top,
        transform: 'translate(-100%, -100%)',
      };
};