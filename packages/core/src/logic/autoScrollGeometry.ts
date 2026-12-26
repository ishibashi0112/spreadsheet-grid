// 追加(scroll-fix): ドラッグ中の端 auto-scroll 判定を純関数へ切り出します。
// 背景(2 つの不具合への対処):
//   1) 発動条件が「ポインタが端帯内にあるか」のみだったため、端付近のセル/グリップを
//      「押しただけ」(1px も動かしていない)で毎フレームのスクロールが自己発火していた。
//      → 起点から動くまで始めない見張り(2.10.0 から createAutoScrollGate = 引いた向きにだけ始める)。
//   2) 端帯 24px を rect(ボーダー・スクロールバー込みの外形)から測っていたため、右端帯の
//      大半(縦スクロールバー ≒15px + ボーダー)がスクロールバー上に乗り、実セル上の帯は
//      8px 程度しか残っていなかった(下端も横スクロールバーで同様)。
//      → resolveScrollContentBox でコンテンツ領域基準へ変更(帯が意図どおり実セル上の 24px に)。
//   あわせて computeNextScrollPosition で次位置を [0, max] へ clamp し、スクロール端到達後に
//   毎フレーム scrollTo(+選択更新 dispatch)が走り続けていた無駄も止めます。
// 利用箇所: useGridPointerInteractions(セル/行/列の範囲選択ドラッグ)と
//   useColumnHeaderDragController(列並べ替えドラッグ・横のみ)。

// 端帯の幅(px)です。従来の各フック内ローカル定数(EDGE_THRESHOLD=24)を共通化しました。
export const AUTO_SCROLL_EDGE_THRESHOLD = 24;
// 1 フレームあたりのスクロール量(px)です(従来の SCROLL_STEP=18 と同値)。
export const AUTO_SCROLL_STEP = 18;
// auto-scroll を始めるために必要な、端の向きへの移動距離(px)です。
//   クリック時の手ブレ(1〜2px)では発動せず、意図的なドラッグでのみ発動します。
export const AUTO_SCROLL_ACTIVATION_DISTANCE = 6;

// 軸ごとのスクロール方向です(-1=負方向 / 0=なし / 1=正方向)。
export type AutoScrollAxisDirection = -1 | 0 | 1;

// スクロールバー・ボーダーを除いた「コンテンツ領域」の client 座標矩形です。
export type AutoScrollContentBox = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

// getBoundingClientRect(外形)と client 系プロパティからコンテンツ領域を求めます。
//   rect.left + clientLeft がコンテンツ左端、そこへ clientWidth を足した位置が
//   (縦スクロールバーの内側の)コンテンツ右端です。縦も同様です。
// 変更(1.0.1 / 2026-11-09 実アプリの総点検 AP-29): 祖先の transform: scale() の倍率(logic/elementScale)を渡すと、client 系の
//   大きさ(レイアウトの px)を画面の px へ直します(倍率 0.8 では下端が 80px 下にずれ、下へ自動スクロールしなかった)。
export const resolveScrollContentBox = ({
  rectLeft,
  rectTop,
  clientLeft,
  clientTop,
  clientWidth,
  clientHeight,
  scale,
}: {
  rectLeft: number;
  rectTop: number;
  clientLeft: number;
  clientTop: number;
  clientWidth: number;
  clientHeight: number;
  scale?: { x: number; y: number };
}): AutoScrollContentBox => {
  const scaleX = scale?.x ?? 1;
  const scaleY = scale?.y ?? 1;
  const left = rectLeft + clientLeft * scaleX;
  const top = rectTop + clientTop * scaleY;
  return {
    left,
    top,
    right: left + clientWidth * scaleX,
    bottom: top + clientHeight * scaleY,
  };
};

// 追加(合計行 3A): 下端に固定した行(合計行)の高さ。ドラッグ中のヒットテストでは、ポインタが合計行の上に
//   あっても本体の行が見えている最後の位置(合計行の上端の 1px 上)として扱います(合計行の裏に隠れた行を
//   選ばない / そこへ落とさない)。footerHeight が 0 なら clientY をそのまま返します(従来どおり)。
export const clampClientYAboveFooter = (clientY: number, contentBottom: number, footerHeight: number): number =>
  footerHeight > 0 ? Math.min(clientY, contentBottom - footerHeight - 1) : clientY;

// 追加(1.1.0 / 固定行): 上端に固定した高さ(列見出し + 上の固定行。stickyTopHeight)の扱い。上の固定行があるときだけ
//   シェルが 0 より大きい値を渡します(無ければ 0 = 従来どおり)。
//   - ヒットテスト: ポインタが列見出し / 上の固定行の上にあっても、本体の行が見えている最初の位置として扱います
//     (固定行の裏に隠れた行を選ばない / そこへ落とさない)。
//   - 上の自動スクロールの帯: 本体の行が見え始める位置より上をすべて帯にします(固定行の上へ動かすと上へスクロール)。
//     0 なら contentTop(従来どおり、上端から threshold の帯)。
//   stickyTopHeight は画面の px(祖先の transform: scale() の倍率を掛けた値)で渡します。
export const clampClientYBelowHeader = (clientY: number, contentTop: number, stickyTopHeight: number): number =>
  stickyTopHeight > 0 ? Math.max(clientY, contentTop + stickyTopHeight) : clientY;

export const resolveTopAutoScrollStart = (contentTop: number, stickyTopHeight: number, threshold: number): number =>
  stickyTopHeight > 0 ? contentTop + Math.max(0, stickyTopHeight - threshold) : contentTop;

// ポインタの 1 軸座標が端帯(edgeThreshold)へ入っているかを判定し、スクロール方向を返します。
//   start / end はコンテンツ領域の始端/終端(横なら left/right、縦なら top/bottom)です。
//   境界ちょうど(start + threshold / end - threshold)は帯外(0)です。
export const resolveAutoScrollAxisDirection = (
  pointer: number,
  start: number,
  end: number,
  edgeThreshold: number,
): AutoScrollAxisDirection => {
  if (pointer < start + edgeThreshold) {
    return -1;
  }
  if (pointer > end - edgeThreshold) {
    return 1;
  }
  return 0;
};

// 次のスクロール位置を [0, max] へ clamp して返します。
//   従来は正方向の上限 clamp が無く、端到達後も「next !== current」が真のまま毎フレーム
//   scrollTo(範囲選択側はさらに選択更新 dispatch)が走り続けていました。clamp により
//   端到達後は current === next となり、呼び出し側の処理が完全に止まります。
export const computeNextScrollPosition = (
  current: number,
  direction: AutoScrollAxisDirection,
  step: number,
  max: number,
): number => {
  if (direction === 0) {
    return current;
  }
  const upperBound = Math.max(max, 0);
  const next = current + direction * step;
  if (next < 0) {
    return 0;
  }
  return next > upperBound ? upperBound : next;
};

// 追加(2.10.0): 自動スクロールを、引いた向きにだけ始めるための見張りです(1 回のドラッグに 1 つ作る)。
//   帯(端から 24px)の中から始めたドラッグは、どの向きへ動かしても「帯の中にいる」ので、右端に見えているセルから真下へ引くと
//   横へも流れて、範囲が右の列まで広がり、フィルでは別の列へ値を書いていました。指のつまみは見えている端に出るので、いつも
//   この形になります。端の向きへこれだけ動いたときに、その向きだけ始めます:
//   - いちばん内側にいた所から 6px 以上。ただし、もう片方の軸へ引いている途中の揺れ(引いた長さの 4 分の 1 より小さく、
//     14px に届かない動き。指は弧を描くので 24px = 帯の幅)では始めない。表の端まで来たら(画面の端で、それより先へ動かせない)揺れとは見なしません。
//   一度始めた向きは、そのドラッグの間は帯に入るだけで始めます。
const AUTO_SCROLL_SURE_DISTANCE = 14;
const TOUCH_AUTO_SCROLL_SURE_DISTANCE = AUTO_SCROLL_EDGE_THRESHOLD;
const AUTO_SCROLL_DRIFT_RATIO = 0.25;
const AUTO_SCROLL_EDGE_REACH = 2;
// 指で引くときの速さ: 始めはゆっくり、1.2 秒かけて今までの速さへ(指は行の高さほどの太さがあり、始めから速いと離す所を選べない)。
const TOUCH_AUTO_SCROLL_START_STEP = 5;
const TOUCH_AUTO_SCROLL_RAMP_MS = 1200;

// 帯を測る範囲(コンテンツ領域の始端 / 終端)。流さない軸は null。
export type AutoScrollAxisRange = { start: number; end: number };

export type AutoScrollGate = {
  // 今の指の位置で流す向き。毎フレーム呼びます(揺れを見るため、帯の外にいるときも)。
  resolve: (
    pointer: { x: number; y: number },
    ranges: { x: AutoScrollAxisRange | null; y: AutoScrollAxisRange | null },
  ) => { x: AutoScrollAxisDirection; y: AutoScrollAxisDirection };
  // 1 フレームに流す量(直前の resolve の結果が続いている時間で決まる)。
  step: () => number;
};

export const createAutoScrollGate = (
  origin: { x: number; y: number },
  { isTouch = false }: { isTouch?: boolean } = {},
): AutoScrollGate => {
  const low = { ...origin };
  const high = { ...origin };
  const started = new Set<string>();
  let scrollingSince: number | null = null;
  const sureDistance = isTouch ? TOUCH_AUTO_SCROLL_SURE_DISTANCE : AUTO_SCROLL_SURE_DISTANCE;

  const resolveAxis = (
    axis: 'x' | 'y',
    pointer: { x: number; y: number },
    range: AutoScrollAxisRange | null,
    across: number,
  ): AutoScrollAxisDirection => {
    const position = pointer[axis];
    low[axis] = Math.min(low[axis], position);
    high[axis] = Math.max(high[axis], position);
    if (range === null) {
      return 0;
    }
    const direction = resolveAutoScrollAxisDirection(position, range.start, range.end, AUTO_SCROLL_EDGE_THRESHOLD);
    if (direction === 0) {
      return 0;
    }
    const key = `${axis}${direction}`;
    if (started.has(key)) {
      return direction;
    }
    const toward = direction === 1 ? position - low[axis] : high[axis] - position;
    const isAtEdge =
      direction === 1 ? position >= range.end - AUTO_SCROLL_EDGE_REACH : position <= range.start + AUTO_SCROLL_EDGE_REACH;
    if (
      toward < AUTO_SCROLL_ACTIVATION_DISTANCE ||
      (toward < sureDistance && toward < across * AUTO_SCROLL_DRIFT_RATIO && !isAtEdge)
    ) {
      return 0;
    }
    started.add(key);
    return direction;
  };

  return {
    resolve: (pointer, ranges) => {
      // もう片方の軸が流れない動き(行だけ・列だけの選択、行や列の並べ替え)では、そちらへ動いた長さは見ません。
      const x = resolveAxis('x', pointer, ranges.x, ranges.y === null ? 0 : Math.abs(pointer.y - origin.y));
      const y = resolveAxis('y', pointer, ranges.y, ranges.x === null ? 0 : Math.abs(pointer.x - origin.x));
      if (x === 0 && y === 0) {
        scrollingSince = null;
      } else if (isTouch && scrollingSince === null) {
        scrollingSince = performance.now();
      }
      return { x, y };
    },
    step: () => {
      if (!isTouch || scrollingSince === null) {
        return AUTO_SCROLL_STEP;
      }
      const progress = Math.min(1, (performance.now() - scrollingSince) / TOUCH_AUTO_SCROLL_RAMP_MS);
      return TOUCH_AUTO_SCROLL_START_STEP + (AUTO_SCROLL_STEP - TOUCH_AUTO_SCROLL_START_STEP) * progress;
    },
  };
};