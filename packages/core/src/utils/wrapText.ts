// 追加(1.20.0 / 文字を折り返す列 wrapText): 折り返したセルに入る行数を決めるための寸法です(React 非依存)。
//   セルの文字(.ssg-cell-value)は行の高さに入る行数で切り、入らない分は末尾を「…」にします(CSS の -webkit-line-clamp =
//   --ssg-wrap-lines)。行の高さは行ごとに違う(getRowHeight)ので、1 行の高さと上下の余白を 1 回測り、行数は行の高さから
//   数えます。測れない所(jsdom・サーバー・隠れた表)では null = 行数で切らない(折り返してセルの枠で隠れるだけ)。

export type WrapTextMetrics = {
  // 1 行の高さ(px)。
  lineHeight: number;
  // セルの上下の余白と下の罫線の合計(px)。
  paddingBlock: number;
};

const toPx = (value: string, fontSize: number): number | null => {
  const number = Number.parseFloat(value);
  if (!Number.isFinite(number)) {
    return null;
  }
  // 数だけの line-height(1.4)を返すブラウザもあります。
  return value.endsWith('px') ? number : number * fontSize;
};

// 表の本体の中に折り返しのセルと同じ形の要素を置き、1 行の高さと上下の余白を読みます。
export const measureWrapTextMetrics = (container: HTMLElement | null): WrapTextMetrics | null => {
  if (container === null || typeof getComputedStyle !== 'function') {
    return null;
  }
  const probe = container.ownerDocument.createElement('div');
  probe.className = 'ssg-body-cell ssg-body-cell--wrap';
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = 'visibility:hidden;pointer-events:none;height:auto;left:0;top:0';
  probe.textContent = 'A';
  container.appendChild(probe);
  try {
    const style = getComputedStyle(probe);
    const fontSize = Number.parseFloat(style.fontSize);
    const lineHeight = toPx(style.lineHeight, Number.isFinite(fontSize) ? fontSize : 0);
    const paddingTop = Number.parseFloat(style.paddingTop);
    const paddingBottom = Number.parseFloat(style.paddingBottom);
    const borderBottom = Number.parseFloat(style.borderBottomWidth);
    if (lineHeight === null || !(lineHeight > 0)) {
      return null;
    }
    return {
      lineHeight,
      paddingBlock:
        (Number.isFinite(paddingTop) ? paddingTop : 0) +
        (Number.isFinite(paddingBottom) ? paddingBottom : 0) +
        (Number.isFinite(borderBottom) ? borderBottom : 0),
    };
  } finally {
    probe.remove();
  }
};

// 高さ height(px)のセルに入る行数(1 以上)。半 px までの足りなさは入るとみなします(拡大縮小の丸め)。
export const resolveWrapTextLines = (height: number, metrics: WrapTextMetrics): number =>
  Math.max(1, Math.floor((height - metrics.paddingBlock + 0.5) / metrics.lineHeight));

export const isSameWrapTextMetrics = (a: WrapTextMetrics | null, b: WrapTextMetrics | null): boolean =>
  a === b || (a !== null && b !== null && a.lineHeight === b.lineHeight && a.paddingBlock === b.paddingBlock);

// 測った寸法を持つ小さなストア(フレームワークの描画から購読する。同じ寸法なら知らせない)。
export type WrapTextMetricsStore = {
  getSnapshot: () => WrapTextMetrics | null;
  subscribe: (listener: () => void) => () => void;
  // container の中で測り直します(折り返しの列が無いときは呼ばない)。
  measure: (container: HTMLElement | null) => void;
};

export const createWrapTextMetricsStore = (): WrapTextMetricsStore => {
  let metrics: WrapTextMetrics | null = null;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => metrics,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    measure: (container) => {
      const next = measureWrapTextMetrics(container);
      if (isSameWrapTextMetrics(metrics, next)) {
        return;
      }
      metrics = next;
      for (const listener of [...listeners]) {
        listener();
      }
    },
  };
};