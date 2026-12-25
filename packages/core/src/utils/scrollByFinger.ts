// 追加(2.10.0 / タッチ操作 touch): 指の動きのぶんだけスクロールします(ブラウザの指のスクロールを止めている所で払ったとき)。
//   表が動かせない向き(端にいる・はみ出していない)は、外側のスクロールする要素とページへ順に渡します。

type Axis = 'x' | 'y';

const parentOf = (element: Element): Element | null => {
  if (element.parentElement !== null) {
    return element.parentElement;
  }
  const tree = element.getRootNode();
  return tree instanceof ShadowRoot ? tree.host : null;
};

// overflow: hidden の要素も scrollTop では動いてしまうので、指でスクロールできるものだけにします。
const isScrollable = (element: Element, axis: Axis): boolean => {
  if (element === element.ownerDocument.scrollingElement) {
    return true;
  }
  const style = getComputedStyle(element);
  return /auto|scroll/.test(axis === 'x' ? style.overflowX : style.overflowY);
};

const scrollAxis = (from: Element, axis: Axis, delta: number): void => {
  const key = axis === 'x' ? 'scrollLeft' : 'scrollTop';
  for (let element: Element | null = delta === 0 ? null : from; element !== null; element = parentOf(element)) {
    if (isScrollable(element, axis)) {
      const before = element[key];
      element[key] = before + delta;
      if (element[key] !== before) {
        return;
      }
    }
  }
};

// dx / dy は指が動いた向きと長さ(中身は指に付いてくるので、スクロールの位置は逆へ動く)。
export const scrollByFinger = (from: Element, dx: number, dy: number): void => {
  scrollAxis(from, 'x', -dx);
  scrollAxis(from, 'y', -dy);
};