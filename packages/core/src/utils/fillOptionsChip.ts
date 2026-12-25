// 追加(2.10.0): 埋めたあとのボタン(選び直しのメニュー)を、横に見えている所へ寄せます(フレームワーク非依存の DOM 処理)。
//   ボタンは埋めた範囲の右下の角へ出すので、右端の列が途中で切れて見えている表(スマホでは普通)では、ボタンが表の外や右の固定列の
//   下に出て、連続データ / コピーを選び直せませんでした。置き場所(行の下端など)は logic/fillHandle の
//   resolveFillOptionsChipPosition が決め、ここでは描いた後に測って、はみ出した分だけ左へ動かします。
import { resolveElementScale } from '../logic/elementScale';
import { resolveScrollContentBox } from '../logic/autoScrollGeometry';

const EDGE_GAP_PX = 4;

export const keepFillOptionsChipInView = (chip: HTMLElement | null) => {
  const scroller = chip?.closest<HTMLElement>('.ssg-scroll-container');
  if (!chip || !scroller) {
    return;
  }
  chip.style.translate = '';
  const rect = scroller.getBoundingClientRect();
  const scale = resolveElementScale(scroller, rect);
  const content = resolveScrollContentBox({
    rectLeft: rect.left,
    rectTop: rect.top,
    clientLeft: scroller.clientLeft,
    clientTop: scroller.clientTop,
    clientWidth: scroller.clientWidth,
    clientHeight: scroller.clientHeight,
    scale,
  });
  // 右に固定した列があれば、その左まで(固定した列の中のボタンは除く)。
  const rightPane = scroller.querySelector('.ssg-header-row[data-pane="right"]')?.parentElement;
  const visibleRight =
    rightPane && !rightPane.contains(chip) ? Math.min(content.right, rightPane.getBoundingClientRect().left) : content.right;
  const overflow = chip.getBoundingClientRect().right + EDGE_GAP_PX * scale.x - visibleRight;
  if (overflow > 0) {
    chip.style.translate = `${-Math.ceil(overflow / scale.x)}px`;
  }
};