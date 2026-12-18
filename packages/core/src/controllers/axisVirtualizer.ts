// 追加(2026-12-18 / 依存ゼロ): 1 本の軸(横か縦)の仮想化です。描く範囲(どの番号からどの番号までを描くか)を決めます。
//   React 非依存(React 版 hooks/useVirtualizerCore と Solid 版 primitives/columnVirtualizer が薄くつなぐ)。
//   使い道は 2 つだけです: 本体グリッドの中央ペインの列(横。幅は列の幅の表で決まっていて測らない)と、
//   列フィルターの画面の候補の一覧 2 つ(縦。1 行の高さは決まっている)。縦の行の仮想化は logic/verticalGeometry(自前)。
//
//   それまで使っていた @tanstack/virtual-core 3.20.0 の Virtualizer のうち、上の使い方で通る道だけを同じ式で写しました
//   (ユーザー判断 2026-12-17「替える」。実行時の依存を 0 にし、初期 JS を約 11KB 減らす)。同じ入力で同じ範囲・同じ通知に
//   なることは axisVirtualizer.parity.test.ts が virtual-core 本体と並べて確かめます(virtual-core はテストだけの依存)。
//   写していないもの(使っていない): 要素を測る(measureElement / resizeItem)・スクロールの命令(scrollToIndex など)・
//   レーン・gap・右から左・window のスクロール・後ろへのアンカー・iOS の慣性スクロールの扱い(書き込みはつないだときの 1 回だけ)。
//
//   写した決まり(virtual-core と同じ):
//   - 各項目の位置は scrollMargin から大きさを足していき、大きさは作り直したときの estimateSize(i)。作り直すのは件数・
//     scrollMargin が変わったときと measure() のときだけ(estimateSize を変えただけでは作り直さない)。
//   - 範囲は「スクロール位置以下で最後に始まる項目」から「見える幅の終わりまで」。見える大きさが 0 か件数が 0 なら範囲なし。
//     スクロール位置は「一覧の終わり + 後ろの余白 - 見える大きさ」で頭打ち。そこへ前後に overscan(既定 1)を足して描く。
//   - 見える大きさは要素の clientWidth / clientHeight(四捨五入)。つないだときと ResizeObserver の通知のたびに読む。
//     幅 0(隠れている間)は読まない(BR-1。隠れている間の描き直しで範囲が空になり、出した最初のフレームの列が欠けたため)。
//   - スクロールは scroll イベントで読み、止まってから isScrollingResetDelay(既定 150ms)で「止まった」と知らせる。
//     前と同じ位置の scroll イベント(Safari / Firefox が描いた後に出すことがある)は読み飛ばす(描き直しの繰り返しを防ぐ)。
//
//   virtual-core と変えた所(DF-1。2026-12-18。virtual-core 3.20.0〜3.22.1 も同じ不具合):
//   - 「止まった」の判定のときに要素が隠れていれば(外れた・幅 0)、スクロール位置を読み直さず覚えた位置のままにする。
//     隠した要素(display: none)の scrollLeft は 0 と読めるため、横にスクロールした直後にタブや <dialog> で表を隠すと
//     0 を覚え、出し直したとき(ブラウザは位置を戻すが scroll イベントは出ない)に左端の列の範囲を描いて中央の列が空になった。
//   - 隠れていた要素がまた見えたら(ResizeObserver で幅 0 → 幅あり)、要素のスクロール位置を読み直して合わせる
//     (ブラウザが位置を戻さなかったときも、描く範囲を要素の本当の位置にそろえる)。
//   - 知らせ(onChange)は [スクロール中か, 範囲の始め, 範囲の終わり] が前に知らせた・描いた時の値と違うときだけ。
//     sync はスクロール中か。measure() はいつも知らせる。
//   - 要素をつないだときは覚えているスクロール位置(最初は 0)を要素へ書く(要素を付け替えても横の位置を保つ)。
//   - 外したとき(mount の戻り値)・要素を付け替えたときは監視と止まった判定のタイマーを片付け、後ろの余白を 0 に戻す。
//     スクロール位置と大きさは覚えたまま。

// 描く 1 項目です(virtual-core の VirtualItem と同じ形)。
export type AxisVirtualItem = {
  key: number;
  index: number;
  start: number;
  end: number;
  size: number;
  lane: number;
};

export type AxisVirtualizerOptions = {
  count: number;
  getScrollElement: () => HTMLElement | null;
  estimateSize: (index: number) => number;
  // 横(scrollLeft / clientWidth)か縦(scrollTop / clientHeight)か。既定 false。
  horizontal?: boolean | undefined;
  // 範囲の前後に足して描く数。既定 1。
  overscan?: number | undefined;
  // 一覧がスクロールする要素の中で始まる位置(本体グリッドでは左固定ペインの幅)。既定 0。
  scrollMargin?: number | undefined;
  // スクロールが止まったと見なすまでの待ち(ms)。既定 150。
  isScrollingResetDelay?: number | undefined;
  // 範囲かスクロール中かが変わったとき。sync はスクロール中か(React 版の候補の一覧は flushSync で描く)。
  onChange?: ((virtualizer: AxisVirtualizer, sync: boolean) => void) | undefined;
};

export type AxisVirtualizer = {
  // 描くたびに最新の値を渡します(件数・大きさの関数・scrollMargin)。
  setOptions: (options: AxisVirtualizerOptions) => void;
  getVirtualItems: () => AxisVirtualItem[];
  getTotalSize: () => number;
  // 大きさを作り直して知らせます(列の幅が変わったとき)。
  measure: () => void;
  // つないだ印です。戻り値で外します(監視を片付ける)。
  mount: () => () => void;
  // スクロールする要素を読み直し、変わっていればつなぎ替えます(描いた後に毎回呼ぶ)。
  syncElement: () => void;
  // テスト用の読み口。
  readonly scrollElement: HTMLElement | null;
  readonly scrollRect: { width: number; height: number } | null;
};

const DEFAULT_OVERSCAN = 1;
const DEFAULT_SCROLLING_RESET_DELAY = 150;
const PASSIVE = { passive: true } as const;

// 「スクロール位置以下で最後に始まる項目」を二分探索で探します(virtual-core の findNearestBinarySearch)。
const findNearestStart = (flat: Float64Array, high: number, value: number): number => {
  let low = 0;
  while (low <= high) {
    const middle = ((low + high) / 2) | 0;
    const current = flat[middle * 2];
    if (current < value) {
      low = middle + 1;
    } else if (current > value) {
      high = middle - 1;
    } else {
      return middle;
    }
  }
  return low > 0 ? low - 1 : 0;
};

export function createAxisVirtualizer(initialOptions: AxisVirtualizerOptions): AxisVirtualizer {
  let options = initialOptions;
  const horizontal = () => options.horizontal === true;
  const scrollMargin = () => options.scrollMargin ?? 0;

  // ── スクロールする要素と、そこから読んだ値 ──
  let element: HTMLElement | null = null;
  let unsubscribes: Array<() => void> = [];
  // 覚えているスクロール位置(最初に読まれるまで null、読まれたら 0 から)。
  let scrollOffset: number | null = null;
  let isScrolling = false;
  let rect: { width: number; height: number } | null = null;
  // 一覧の後ろに続く余白(本体グリッドでは使わない。要素の大きさから求める)。
  let trailing = 0;
  // 最後に getTotalSize() で描いた一覧の終わり(呼ばれていなければ無限 = 余白 0)。
  let drawnListEnd = Infinity;
  // 自分で書いたスクロール位置(scroll イベントで読み戻すまで)。
  let pendingWrite: number | null = null;

  const getScrollOffset = (): number => {
    if (scrollOffset === null) {
      scrollOffset = 0;
    }
    return scrollOffset;
  };
  const getSize = (): number => (rect === null ? 0 : horizontal() ? rect.width : rect.height);

  // ── 大きさ(件数・scrollMargin・measure() で作り直す) ──
  let sizeVersion = 0;
  let builtCount = -1;
  let builtMargin = Number.NaN;
  let builtVersion = -1;
  // start, size の組を詰めた配列と、読まれた番号だけ作る項目。
  let flat = new Float64Array(0);
  let items: Array<AxisVirtualItem | undefined> = [];
  // 作り直すたびに変わる印(範囲と項目の作り直しの判定に使う)。
  let measurementsId = 0;

  const ensureMeasurements = (): number => {
    const count = options.count;
    const margin = scrollMargin();
    if (count === builtCount && margin === builtMargin && sizeVersion === builtVersion) {
      return measurementsId;
    }
    builtCount = count;
    builtMargin = margin;
    builtVersion = sizeVersion;
    const need = count * 2;
    if (flat.length < need) {
      flat = new Float64Array(need);
    }
    items = new Array<AxisVirtualItem | undefined>(count);
    let running = margin;
    for (let index = 0; index < count; index += 1) {
      const size = options.estimateSize(index);
      flat[index * 2] = running;
      flat[index * 2 + 1] = size;
      running += size;
    }
    measurementsId += 1;
    return measurementsId;
  };

  const itemAt = (index: number): AxisVirtualItem => {
    let item = items[index];
    if (item === undefined) {
      const start = flat[index * 2];
      const size = flat[index * 2 + 1];
      item = { index, key: index, start, size, end: start + size, lane: 0 };
      items[index] = item;
    }
    return item;
  };

  // 一覧の終わり(scrollMargin を引いた長さ)。
  const getLayoutTotalSize = (): number => {
    ensureMeasurements();
    const count = builtCount;
    const end = count === 0 ? scrollMargin() : flat[(count - 1) * 2] + flat[(count - 1) * 2 + 1];
    return Math.max(end - scrollMargin(), 0);
  };

  // ── 範囲(作り直しの判定は virtual-core の calculateRange と同じ値で) ──
  type Range = { startIndex: number; endIndex: number } | null;
  let range: Range = null;
  let rangeDeps: [number, number, number, number, number] | null = null;
  const calculateRange = (): Range => {
    const id = ensureMeasurements();
    const size = getSize();
    const offset = getScrollOffset();
    const listEnd = getLayoutTotalSize() + scrollMargin();
    if (
      rangeDeps !== null &&
      rangeDeps[0] === id &&
      rangeDeps[1] === size &&
      rangeDeps[2] === offset &&
      rangeDeps[3] === listEnd &&
      rangeDeps[4] === trailing
    ) {
      return range;
    }
    rangeDeps = [id, size, offset, listEnd, trailing];
    const count = builtCount;
    if (count === 0 || size === 0) {
      range = null;
      return range;
    }
    const lastIndex = count - 1;
    if (count <= 1) {
      range = { startIndex: 0, endIndex: lastIndex };
      return range;
    }
    // 一覧が縮んだ直後などでスクロール位置が最後の項目より先にあるとき、最後の 1 つだけの範囲にしない。
    const clampedOffset = Math.min(offset, Math.max(listEnd + trailing - size, 0));
    const startIndex = findNearestStart(flat, lastIndex, clampedOffset);
    let endIndex = startIndex;
    const limit = clampedOffset + size;
    while (endIndex < lastIndex && flat[endIndex * 2] + flat[endIndex * 2 + 1] < limit) {
      endIndex += 1;
    }
    range = { startIndex, endIndex };
    return range;
  };

  // ── 知らせ(前に知らせた・描いた時の [スクロール中か, 始め, 終わり] と違うときだけ) ──
  let notifiedDeps: [boolean, number | null, number | null] = [false, null, null];
  const notify = (sync: boolean) => {
    options.onChange?.(api, sync);
  };
  const maybeNotify = () => {
    const current = calculateRange();
    const next: [boolean, number | null, number | null] = [
      isScrolling,
      current ? current.startIndex : null,
      current ? current.endIndex : null,
    ];
    if (next[0] === notifiedDeps[0] && next[1] === notifiedDeps[1] && next[2] === notifiedDeps[2]) {
      return;
    }
    notifiedDeps = next;
    notify(isScrolling);
  };

  // ── 描く番号と項目(同じなら同じ配列を返す) ──
  let indexes: number[] = [];
  let indexesDeps: [number, number, number | null, number | null] | null = null;
  const getVirtualIndexes = (): number[] => {
    const current = calculateRange();
    const startIndex = current ? current.startIndex : null;
    const endIndex = current ? current.endIndex : null;
    // 描いた範囲は知らせなくてよい(知らせの基準を今の値にする)。
    notifiedDeps = [isScrolling, startIndex, endIndex];
    const overscan = options.overscan ?? DEFAULT_OVERSCAN;
    const count = options.count;
    if (
      indexesDeps !== null &&
      indexesDeps[0] === overscan &&
      indexesDeps[1] === count &&
      indexesDeps[2] === startIndex &&
      indexesDeps[3] === endIndex
    ) {
      return indexes;
    }
    indexesDeps = [overscan, count, startIndex, endIndex];
    if (startIndex === null || endIndex === null) {
      indexes = [];
      return indexes;
    }
    const first = Math.max(startIndex - overscan, 0);
    const last = Math.min(endIndex + overscan, count - 1);
    const length = last - first + 1;
    indexes = new Array<number>(length);
    for (let k = 0; k < length; k += 1) {
      indexes[k] = first + k;
    }
    return indexes;
  };

  let virtualItems: AxisVirtualItem[] = [];
  let itemsDepIndexes: number[] | null = null;
  let itemsDepMeasurements = -1;
  const getVirtualItems = (): AxisVirtualItem[] => {
    const currentIndexes = getVirtualIndexes();
    const id = ensureMeasurements();
    if (currentIndexes === itemsDepIndexes && id === itemsDepMeasurements) {
      return virtualItems;
    }
    itemsDepIndexes = currentIndexes;
    itemsDepMeasurements = id;
    const next: AxisVirtualItem[] = [];
    for (let k = 0; k < currentIndexes.length; k += 1) {
      next.push(itemAt(currentIndexes[k]));
    }
    virtualItems = next;
    return virtualItems;
  };

  const getTotalSize = (): number => {
    const total = getLayoutTotalSize();
    drawnListEnd = total + scrollMargin();
    return total;
  };

  // ── 要素の監視 ──
  // 要素が隠れているか(外れた・幅 0)。隠れている要素のスクロール位置は 0 と読めるので読まない(DF-1)。
  const isHidden = (target: HTMLElement): boolean => !target.isConnected || !Math.round(target.clientWidth);
  const readOffset = (target: HTMLElement): number => (horizontal() ? target.scrollLeft : target.scrollTop);
  // 最後に読んだ大きさが幅 0(隠れていた)か。次に見えたときにスクロール位置を読み直す(DF-1)。
  let hiddenSinceRead = false;

  const readRect = (target: HTMLElement) => {
    const width = Math.round(target.clientWidth);
    const height = Math.round(target.clientHeight);
    // 幅 0(隠れている間)は読まない(BR-1)。
    if (!width) {
      hiddenSinceRead = true;
      return;
    }
    rect = { width, height };
    if (hiddenSinceRead) {
      hiddenSinceRead = false;
      // また見えた: 隠れている間に scroll イベントは出ないので、要素の位置を読み直して合わせる(DF-1)。
      //   自分の書き込みの読み戻し待ち(丸めの差 1.5px 未満)と、同じ位置なら何もしない(virtual-core と同じ知らせのまま)。
      const offset = readOffset(target);
      const waitingWrite = pendingWrite !== null && Math.abs(offset - pendingWrite) < 1.5;
      if (!waitingWrite && offset !== getScrollOffset()) {
        onOffset(target, offset, false);
        return;
      }
    }
    maybeNotify();
  };

  const readElementMax = (target: HTMLElement): number =>
    horizontal() ? target.scrollWidth - target.clientWidth : target.scrollHeight - target.clientHeight;

  const readTrailing = (elementMax: number | null) => {
    if (elementMax === null) {
      return;
    }
    const next = elementMax + getSize() - drawnListEnd;
    trailing = next > 0 ? next : 0;
  };

  const onOffset = (target: HTMLElement, reported: number, scrolling: boolean) => {
    readTrailing(scrolling ? readElementMax(target) : null);
    let offset = reported;
    // 前と同じ位置のスクロール中の知らせは読み飛ばす(自分の書き込みの読み戻しは除く)。
    if (scrolling && pendingWrite === null && offset === scrollOffset) {
      return;
    }
    // 自分の書き込みの読み戻しは、ブラウザの丸めの前の値を使う。
    if (pendingWrite !== null && Math.abs(offset - pendingWrite) < 1.5) {
      offset = pendingWrite;
    }
    pendingWrite = null;
    scrollOffset = offset;
    isScrolling = scrolling;
    maybeNotify();
  };

  const observe = (target: HTMLElement) => {
    const win = target.ownerDocument.defaultView;
    if (!win) {
      return;
    }
    // 大きさ: つないだときに 1 回と、ResizeObserver の通知のたび(通知の中身ではなく要素を読む)。
    readRect(target);
    if (win.ResizeObserver) {
      const observer = new win.ResizeObserver(() => readRect(target));
      observer.observe(target, { box: 'content-box' });
      unsubscribes.push(() => observer.unobserve(target));
    }
    // スクロール位置: scroll イベントで読み、止まってから「止まった」と知らせる。
    //   止まったときに隠れていれば(タブや <dialog> で隠した)位置は読み直さず、覚えた位置のまま止まった印だけ付ける(DF-1)。
    const delay = options.isScrollingResetDelay ?? DEFAULT_SCROLLING_RESET_DELAY;
    let resetTimer: number | undefined;
    const onScrollEnd = () => {
      onOffset(target, isHidden(target) ? getScrollOffset() : readOffset(target), false);
    };
    const onScroll = () => {
      const offset = readOffset(target);
      win.clearTimeout(resetTimer);
      resetTimer = win.setTimeout(onScrollEnd, delay);
      onOffset(target, offset, true);
    };
    target.addEventListener('scroll', onScroll, PASSIVE);
    unsubscribes.push(() => {
      target.removeEventListener('scroll', onScroll);
      // 外した後に止まった判定のタイマーから知らせない。
      win.clearTimeout(resetTimer);
    });
  };

  const cleanup = () => {
    for (const unsubscribe of unsubscribes) {
      unsubscribe();
    }
    unsubscribes = [];
    isScrolling = false;
    trailing = 0;
    pendingWrite = null;
    hiddenSinceRead = false;
    element = null;
  };

  const syncElement = () => {
    const next = options.getScrollElement();
    if (element === next) {
      return;
    }
    cleanup();
    if (!next) {
      maybeNotify();
      return;
    }
    element = next;
    observe(next);
    // 覚えているスクロール位置を要素へ書く(最初は 0)。
    const offset = getScrollOffset();
    pendingWrite = offset;
    next.scrollTo?.(horizontal() ? { left: offset } : { top: offset });
    readTrailing(readElementMax(next));
    maybeNotify();
  };

  const api: AxisVirtualizer = {
    setOptions: (next) => {
      options = next;
    },
    getVirtualItems,
    getTotalSize,
    measure: () => {
      sizeVersion += 1;
      notify(false);
    },
    mount: () => cleanup,
    syncElement,
    get scrollElement() {
      return element;
    },
    get scrollRect() {
      return rect;
    },
  };
  return api;
}