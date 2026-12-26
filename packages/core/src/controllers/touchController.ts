// 追加(2.10.0 / タッチ操作 touch): 指で表を使うための DOM の処理です(フレームワーク非依存。後から読むチャンクに入ります)。
//   - 最後に触ったのが指かを覚え、指の間だけグリッドのルートに data-ssg-touch を付けます(マウス / ペンに戻ると外す)。
//   - 選んだ範囲の角に丸いつまみ 2 つと、フィルの四角いつまみを出します(置き場所は logic/touchHandles)。つまみを引くと、範囲は
//     controllers/pointerInteractionsController、フィルは controllers/fillHandleController の続きの処理(端の自動スクロールなど)へ
//     渡します。動かさずに離したら、下にあるもの(セル・見出しのボタン)を押したことにします。フィルは値を書くので、少し押さえてから
//     引いたときだけ始めます(さっと払ったらふつうのスクロール)。
//   - セルの長押しで onLongPress を呼びます。iOS の Safari は長押しで contextmenu を出さないので、指の動きから判定します。
//     Android の Chrome が出す contextmenu は、同じ長押しの合図として使って止めます。
//   つまみの層は .ssg-scroll-container の末尾に素の DOM で足します(描き直しに乗せない)。行と一緒に流れるので、スクロールの間に
//   書くのは「見出しの下に隠れたか」と「端で寄せる量」が変わったときだけです。
import type { CellCoord } from '../model/gridTypes.unbound';
import { isInsideDetailCardOf, isInsideNestedGridOf } from '../logic/detailRow';
import { IME_INPUT_ATTRIBUTE } from '../logic/domGuards';
import type { FillTarget } from '../logic/fillHandle';
import type { RangeRect } from '../logic/multiRangeSelection';
import {
  resolveTouchFillPoint,
  resolveTouchHandleAim,
  resolveTouchHandleLayout,
  resolveTouchHandlePoint,
  type TouchGeometry,
  type TouchHandleName,
  type TouchHandlePoint,
} from '../logic/touchHandles';
import { scrollByFinger } from '../utils/scrollByFinger';
import { createScrollPointMapper } from '../utils/scrollPointMapper';
import { swallowTap } from '../utils/swallowTap';
import type { FillHandlePointerEvent } from './fillHandleController';
import type { SelectionHandleDrag } from './pointerInteractionsController';

type ReadonlyRef<V> = { readonly current: V };

export type TouchPress = { target: Element; clientX: number; clientY: number };

export type TouchControllerArgs<T extends object> = {
  gridRootRef: ReadonlyRef<HTMLElement | null>;
  scrollContainerRef: ReadonlyRef<HTMLElement | null>;
  // つないだ時点で、最後に押したのが指か(utils/touchDevice)。
  isTouching: () => boolean;
  geometry: TouchGeometry<T>;
  // つまみを出す範囲(出さないときは null)。
  range: RangeRect | null;
  // フィルを始める関数(フィルのつまみを出さないときは null)。
  startFill: ((event: FillHandlePointerEvent) => void) | null;
  // フィルを引いている間の、今の指の位置で埋まる範囲(引いていない・元の範囲の中では null)。
  fillTarget: FillTarget | null;
  startHandleDrag: (drag: SelectionHandleDrag) => void;
  cancelPendingTouchTap: () => void;
  // つまみを引き始める前に、アクティブセルになる角を知らせます(activeCellFollows: 'row' の表で、行の控えを移すため)。
  noteFollowMove: (cell: CellCoord) => void;
  // 編集中か。長押しのときに編集中なら finishEditing(マウスで別のセルを押したときと同じ終わらせ方)を呼び、確定で行が動くのを
  //   待ってから onLongPress を呼びます(通らない値などで編集が続いていれば開かない)。
  isEditing: () => boolean;
  finishEditing: () => void;
  // セルか行番号の長押し。何か開いたら true(離したときのタップと、ブラウザの標準のメニューを止めます)。
  onLongPress: (press: TouchPress) => boolean;
  // 開いているバーかシート(controllers/contextMenuController の panelRef)。
  menuRef: ReadonlyRef<HTMLElement | null>;
  closeMenu: () => void;
};

export type TouchController<T extends object> = {
  update: (args: TouchControllerArgs<T>) => void;
  dispose: () => void;
};

// 指の間だけグリッドのルートに付ける印(styles.css が、8px の四角いフィルハンドルを隠すのにも使う)。
export const TOUCH_ATTRIBUTE = 'data-ssg-touch';

export const LONG_PRESS_MS = 450;
export const LONG_PRESS_SLOP_PX = 9;
const HANDLE_DRAG_SLOP_PX = 4;
// フィルのつまみは、これだけ押さえてから引いたときだけフィルにします(引けるようになったら、印を大きくして知らせる)。押さえている間に指が
//   少し(LONG_PRESS_SLOP_PX まで)動くのは構いません。それより早く払ったときは、表をスクロールさせます。
export const FILL_HOLD_MS = 120;
// 引けるようになったフィルのつまみの印に付けます(見た目は styles.css)。
const FILL_READY_ATTRIBUTE = 'data-ssg-ready';
// つまみの丸の近くを押したときは、押したまま待ってから引く人のために長押しにしません(箱の残りの所は、下のセルの長押し)。
const HANDLE_GRIP_RADIUS_PX = 16;
// 長押しで開いた後に遅れて来る contextmenu(Android)を止める時間と、離した指の click を止める時間。
const CONTEXT_MENU_GUARD_MS = 1000;
const CLICK_GUARD_MS = 100;

const HANDLE_NAMES: readonly TouchHandleName[] = ['start', 'end', 'fill'];

// 長押しの対象にしないもの(押せるものとブラウザの標準のメニューが要るもの、行の掴み手)。チェックボックスの列の印は除きます(その列の
//   セルでもコピーや行の削除を選べるように。長押しで開いた後の click は止めるので、値は切り替わらない)。
const PRESS_CONTROL_SELECTOR =
  'button, input, select, textarea, a[href], label, summary, audio, video, ' +
  '[contenteditable]:not([contenteditable="false"]), [role="button"], [role="checkbox"]:not(.ssg-cell-checkbox), [role="switch"], [role="link"], ' +
  '[role="textbox"], [role="combobox"], [role="slider"], .ssg-row-drag-handle';
const FOCUSABLE_FIELD_SELECTOR = 'input, select, textarea, [contenteditable]:not([contenteditable="false"])';

type HandleElements = { row: HTMLElement; anchor: HTMLElement; box: HTMLElement; mark: HTMLElement };

// x / y は押した点(isSwipe になってからは最後の点)。at はイベントの時刻(処理が遅れても、指が触れてから動くまでの時間が分かる)。
//   isGrip は見えている印の上を押したとき(離れた所の長押しは、下のセルの長押し)、isSwipe はフィルのつまみをすぐに払ったとき(引かずに
//   スクロールする)。
type HandlePress = {
  name: TouchHandleName;
  pointerId: number;
  x: number;
  y: number;
  at: number;
  isGrip: boolean;
  isSwipe: boolean;
};
type PendingPress = TouchPress & { pointerId: number; rowKey: string | null; timer: number };

const createDiv = (owner: Document, className: string): HTMLElement => {
  const element = owner.createElement('div');
  element.className = className;
  return element;
};

const px = (value: number): string => `${Math.round(value * 100) / 100}px`;

export const createTouchController = <T extends object,>(): TouchController<T> => {
  let args: TouchControllerArgs<T> | null = null;
  let root: HTMLElement | null = null;
  let scroller: HTMLElement | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let layer: HTMLElement | null = null;
  let handles: Record<TouchHandleName, HandleElements> | null = null;
  // 最後に触ったのが指か。
  let touching = false;
  // 今の描画でのつまみの角(出さないつまみは null)。
  let points: Partial<Record<TouchHandleName, TouchHandlePoint | null>> = {};
  let handlePress: HandlePress | null = null;
  // フィルのつまみを押している指と、引けるようになるのを待っているタイマー(印の見た目だけに使う)。
  let fillPointerId: number | null = null;
  let fillTimer: number | undefined;

  // 長押し: 押している指と、待っているタイマー。
  let press: PendingPress | null = null;
  // 編集を終えるのを待って開く長押し(requestAnimationFrame の番号)。
  let openFrame: number | null = null;
  // 長押しが効いた指を、まだ離していない(スクロールと click を止める)。
  let holding = false;
  let openedAt = Number.NEGATIVE_INFINITY;
  let heldUpAt = Number.NEGATIVE_INFINITY;
  // つまみの下の要素へタップを渡している間(作った pointerdown を自分で拾わない)。
  let passing = false;
  // つまみに触れた指の click を、ブラウザの代わりに自分で作るか(handleHandleTouchStart)と、その指を離したタップの点。
  let ownsClick = false;
  let tapPoint: { clientX: number; clientY: number } | null = null;

  // ── つまみ ──

  const buildLayer = () => {
    if (scroller === null || layer !== null) {
      return;
    }
    const owner = scroller.ownerDocument;
    layer = createDiv(owner, 'ssg-touch-layer');
    layer.setAttribute('aria-hidden', 'true');
    const build = (name: TouchHandleName): HandleElements => {
      const row = createDiv(owner, 'ssg-touch-handle-row');
      const anchor = createDiv(owner, 'ssg-touch-handle-anchor');
      const box = createDiv(owner, `ssg-touch-handle ssg-touch-handle--${name}`);
      box.dataset.ssgTouchHandle = name;
      box.addEventListener('touchstart', handleHandleTouchStart, { passive: false });
      box.addEventListener('touchend', handleHandleTouchEnd);
      // 印は箱の外に置きます(箱は clip-path で角のセルの側を外すので、中に置くと印まで切れる)。
      const mark = createDiv(owner, `ssg-touch-handle-mark ssg-touch-handle-mark--${name}`);
      anchor.append(box, mark);
      row.append(anchor);
      row.style.visibility = 'hidden';
      layer?.append(row);
      return { row, anchor, box, mark };
    };
    handles = { start: build('start'), end: build('end'), fill: build('fill') };
    scroller.append(layer);
  };

  const removeLayer = () => {
    layer?.remove();
    layer = null;
    handles = null;
  };

  // スクロールのたびに呼びます(値が同じならブラウザは描き直さない)。
  const placeHandles = () => {
    if (args === null || handles === null || scroller === null) {
      return;
    }
    const { geometry } = args;
    // 隠れている間(display: none)はスクロールの位置を読めない(いつも 0)ので、また見えたとき(resizeObserver)に置き直します。
    if (scroller.clientWidth === 0 && geometry.viewportWidth > 0) {
      return;
    }
    const scroll = { left: scroller.scrollLeft, top: scroller.scrollTop };
    for (const name of HANDLE_NAMES) {
      const point = points[name] ?? null;
      const layout = point === null ? null : resolveTouchHandleLayout(name, point, geometry, scroll);
      const { row, box, mark } = handles[name];
      // 隠すのは visibility(引いている途中の要素を外すと、iOS はその指のイベントを届けなくなる)。
      const visibility = layout === null ? 'hidden' : '';
      if (row.style.visibility !== visibility) {
        row.style.visibility = visibility;
      }
      if (layout === null) {
        continue;
      }
      const boxTransform = `translate(${px(layout.boxX)}, ${px(layout.boxY)})`;
      const markTransform = `translate(${px(layout.dotX)}, ${px(layout.dotY)})`;
      if (box.style.transform !== boxTransform) {
        box.style.transform = boxTransform;
      }
      if (mark.style.transform !== markTransform) {
        mark.style.transform = markTransform;
      }
    }
  };

  const syncHandles = () => {
    if (args === null) {
      return;
    }
    const { geometry, range, startFill, fillTarget } = args;
    const shown = touching && range !== null;
    if (!shown) {
      points = {};
      placeHandles();
      return;
    }
    buildLayer();
    if (layer === null || handles === null) {
      return;
    }
    layer.style.width = px(geometry.totalScrollWidth);
    layer.style.height = px(geometry.contentHeight);
    for (const name of HANDLE_NAMES) {
      const point =
        name === 'fill' && fillTarget !== null
          ? resolveTouchFillPoint(fillTarget, geometry)
          : name === 'fill' && startFill === null
            ? null
            : resolveTouchHandlePoint(range, name, geometry);
      points[name] = point;
      if (point !== null) {
        const { row, anchor } = handles[name];
        row.style.top = px(point.y);
        // 固定した列の角は横に留めます(sticky)。
        anchor.style.position = point.pane === 'center' ? 'absolute' : 'sticky';
        anchor.style.left = px(point.x);
      }
    }
    placeHandles();
  };

  const setTouching = (next: boolean) => {
    if (root === null || touching === next) {
      return;
    }
    touching = next;
    root.toggleAttribute(TOUCH_ATTRIBUTE, next);
    // IME の入力受け(imeDirectInput)は入力欄なので、指で選ぶたびに画面のキーボードが出ます。指の間は出さない印を付けます
    //   (ダブルタップで開いた編集の入力欄は別の要素なので、キーボードが出る)。
    const imeInput = root.querySelector(`[${IME_INPUT_ATTRIBUTE}]`);
    if (next) {
      imeInput?.setAttribute('inputmode', 'none');
    } else {
      imeInput?.removeAttribute('inputmode');
    }
    syncHandles();
  };

  // つまみの下にある要素(つまみの層を除いた一番上)。
  const elementUnderHandle = (clientX: number, clientY: number): Element | null => {
    if (root === null) {
      return null;
    }
    const tree = root.getRootNode() as Partial<DocumentOrShadowRoot>;
    const stack = tree.elementsFromPoint?.(clientX, clientY) ?? [];
    return stack.find((element) => root?.contains(element) === true && layer?.contains(element) !== true) ?? null;
  };

  const setFillReady = (isReady: boolean) => {
    clearTimeout(fillTimer);
    handles?.fill.mark.toggleAttribute(FILL_READY_ATTRIBUTE, isReady);
  };

  const endFillPointer = () => {
    fillPointerId = null;
    setFillReady(false);
  };

  const startHandleDrag = (current: HandlePress, event: PointerEvent) => {
    if (args === null || args.range === null || scroller === null) {
      return;
    }
    const { range, geometry } = args;
    // 引く角のセルと、反対の角のセル。
    const corner = {
      row: current.name === 'start' ? range.r0 : range.r1,
      col: current.name === 'end' ? range.c1 : range.c0,
    };
    const point = points[current.name] ?? null;
    if (point === null) {
      return;
    }
    const aim = resolveTouchHandleAim(current.name, corner, geometry);
    const layout = resolveTouchHandleLayout(current.name, point, geometry, {
      left: scroller.scrollLeft,
      top: scroller.scrollTop,
    });
    // 押した点から「つまみが指している点(角のセルの内側)」までのずれ。当たり判定だけこのずれを引くので、指の下に隠れたセルでは
    //   なく、つまみが指しているセルまで選びます。
    const toClient = createScrollPointMapper(scroller);
    const target = toClient(
      (point.pane === 'center' ? point.x - scroller.scrollLeft : point.x) + (layout?.shiftX ?? 0) + aim.x,
      point.y - scroller.scrollTop + (layout?.shiftY ?? 0) + aim.y,
    );
    const offsetX = current.x - target.x;
    const offsetY = current.y - target.y;
    root?.focus({ preventScroll: true });
    if (current.name === 'fill') {
      setFillReady(true);
      args.startFill?.({
        button: 0,
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        ctrlKey: false,
        metaKey: false,
        timeStamp: event.timeStamp,
        touchOffset: { x: offsetX, y: offsetY },
        preventDefault: () => undefined,
      });
      return;
    }
    const anchor =
      current.name === 'start' ? { row: range.r1, col: range.c1 } : { row: range.r0, col: range.c0 };
    args.noteFollowMove(anchor);
    args.startHandleDrag({
      pointerId: event.pointerId,
      anchor,
      focus: corner,
      clientX: event.clientX,
      clientY: event.clientY,
      offsetX,
      offsetY,
    });
  };

  // 動かさずに離したつまみのタップを、下の要素へ渡します。pointerdown はここで作り、pointerup は今のイベントがそのまま届きます。
  const passPointerDown = (event: PointerEvent) => {
    const under = elementUnderHandle(event.clientX, event.clientY);
    if (under === null) {
      return;
    }
    passing = true;
    try {
      under.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          cancelable: true,
          composed: true,
          pointerId: event.pointerId,
          pointerType: event.pointerType,
          isPrimary: event.isPrimary,
          button: 0,
          buttons: 1,
          clientX: event.clientX,
          clientY: event.clientY,
        }),
      );
    } finally {
      passing = false;
    }
  };

  // つまみのタップの click を、下の要素へ渡します(見出しの並べ替えのボタン・セルの onCellClick など)。
  const passClick = ({ clientX, clientY }: { clientX: number; clientY: number }) => {
    const under = elementUnderHandle(clientX, clientY);
    if (under === null) {
      return;
    }
    if (under instanceof HTMLElement && under.matches(FOCUSABLE_FIELD_SELECTOR)) {
      under.focus();
    }
    under.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, detail: 1, clientX, clientY }),
    );
  };

  // iOS はつまみを押さえている指を文字の長押しと見て、近くの文字を選んで「コピー」などの吹き出しを出します。styles.css の user-select: none
  //   だけでは、タップしてすぐ押さえたときに止まらない版がある(WebKit の bug 296492)ので、触れた時点でブラウザの処理を止めます。
  //   止めるとブラウザの click も来なくなるので、動かさずに離したタップの click は touchend(pointerup の後)で作ります。
  const handleHandleTouchStart = (event: TouchEvent) => {
    event.preventDefault();
    ownsClick = event.defaultPrevented;
  };

  const handleHandleTouchEnd = () => {
    const point = tapPoint;
    tapPoint = null;
    if (ownsClick && point !== null) {
      passClick(point);
    }
  };

  // ── 長押し ──

  const endPress = () => {
    if (press !== null) {
      clearTimeout(press.timer);
      press = null;
    }
  };

  const cancelOpenFrame = () => {
    if (openFrame !== null) {
      cancelAnimationFrame(openFrame);
      openFrame = null;
    }
  };

  const readRowKey = (target: Element): string | null =>
    target.closest('[data-row-key]')?.getAttribute('data-row-key') ?? null;

  // 押した行で開きます。待っている間に要素が外れたら(行の差し替えなど)同じ所の今の要素で見直し、別の行になっていたら開きません。
  const openPress = ({ target, clientX, clientY, rowKey }: PendingPress): boolean => {
    const current = target.isConnected ? target : resolvePressTarget(elementUnderHandle(clientX, clientY));
    return (
      args !== null &&
      current !== null &&
      readRowKey(current) === rowKey &&
      args.onLongPress({ target: current, clientX, clientY })
    );
  };

  const firePress = (): boolean => {
    if (press === null || args === null) {
      return false;
    }
    const fired = press;
    endPress();
    if (args.isEditing()) {
      // 確定の後処理(選択を戻す)と描き直しが済むまで 2 フレーム待ちます。並べ替え中の表では、確定した行が動くため。
      args.finishEditing();
      openFrame = requestAnimationFrame(() => {
        openFrame = requestAnimationFrame(() => {
          openFrame = null;
          if (args?.isEditing() === false && openPress(fired)) {
            openedAt = performance.now();
          }
        });
      });
    } else if (!openPress(fired)) {
      return false;
    }
    args.cancelPendingTouchTap();
    handlePress = null;
    endFillPointer();
    holding = true;
    openedAt = performance.now();
    return true;
  };

  // 長押しの対象(本体のセルか行番号の中の、押せるものではない所)。
  const resolvePressTarget = (target: Element | null): Element | null => {
    if (root === null || target === null || isInsideDetailCardOf(root, target)) {
      return null;
    }
    const cell = target.closest('.ssg-body-cell, .ssg-row-header-cell');
    if (cell === null || !root.contains(cell)) {
      return null;
    }
    const control = target.closest(PRESS_CONTROL_SELECTOR);
    return control !== null && cell.contains(control) ? null : target;
  };

  // ── イベント ──

  const isHandle = (target: EventTarget | null): target is HTMLElement =>
    target instanceof HTMLElement && layer?.contains(target) === true;

  const isOnGrip = (name: TouchHandleName, event: PointerEvent): boolean => {
    const rect = handles?.[name].mark.getBoundingClientRect();
    return (
      rect !== undefined &&
      Math.hypot(event.clientX - (rect.left + rect.right) / 2, event.clientY - (rect.top + rect.bottom) / 2) <=
        HANDLE_GRIP_RADIUS_PX
    );
  };

  const handlePointerOver = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') {
      setTouching(false);
    }
  };

  const handlePointerDown = (event: PointerEvent) => {
    if (passing || root === null || args === null || isInsideNestedGridOf(root, event.target)) {
      return;
    }
    holding = false;
    cancelOpenFrame();
    if (event.pointerType !== 'touch') {
      endPress();
      // 長押しの後にマウスへ持ち替えたときの右クリックは止めません。
      openedAt = Number.NEGATIVE_INFINITY;
      setTouching(false);
      return;
    }
    // 2 本目の指(拡大など)は長押しでもつまみのドラッグでもありません。
    if (!event.isPrimary) {
      endPress();
      handlePress = null;
      return;
    }
    setTouching(true);
    endPress();
    const name = isHandle(event.target)
      ? (event.target.dataset.ssgTouchHandle as TouchHandleName | undefined)
      : undefined;
    handlePress = null;
    ownsClick = false;
    tapPoint = null;
    endFillPointer();
    const isGrip = name !== undefined && isOnGrip(name, event);
    if (name !== undefined) {
      if (name === 'fill') {
        fillPointerId = event.pointerId;
        fillTimer = window.setTimeout(setFillReady, FILL_HOLD_MS, true);
      }
      event.preventDefault();
      handlePress = {
        name,
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        at: event.timeStamp,
        isGrip,
        isSwipe: false,
      };
    }
    if (isGrip) {
      return;
    }
    const target = resolvePressTarget(
      name !== undefined
        ? elementUnderHandle(event.clientX, event.clientY)
        : event.target instanceof Element
          ? event.target
          : null,
    );
    if (target !== null) {
      press = {
        target,
        clientX: event.clientX,
        clientY: event.clientY,
        pointerId: event.pointerId,
        rowKey: readRowKey(target),
        timer: window.setTimeout(firePress, LONG_PRESS_MS),
      };
    }
  };

  const handlePointerMove = (event: PointerEvent) => {
    if (
      press !== null &&
      event.pointerId === press.pointerId &&
      Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY) > LONG_PRESS_SLOP_PX
    ) {
      endPress();
    }
    const current = handlePress;
    if (current === null || event.pointerId !== current.pointerId) {
      return;
    }
    const dx = event.clientX - current.x;
    const dy = event.clientY - current.y;
    const distance = Math.hypot(dx, dy);
    const isWaiting = current.name === 'fill' && event.timeStamp - current.at < FILL_HOLD_MS;
    if (current.isSwipe || (isWaiting && distance > LONG_PRESS_SLOP_PX)) {
      if (!current.isSwipe) {
        endPress();
        endFillPointer();
      }
      handlePress = { ...current, x: event.clientX, y: event.clientY, isSwipe: true };
      if (scroller !== null) {
        scrollByFinger(scroller, dx, dy);
      }
      return;
    }
    if (!isWaiting && distance >= HANDLE_DRAG_SLOP_PX) {
      endPress();
      handlePress = null;
      startHandleDrag(current, event);
    }
  };

  // window の捕捉で受けます(範囲とタップの処理 = window の bubble より先に、つまみの下へ pointerdown を渡すため)。
  const handlePointerUp = (event: PointerEvent) => {
    if (holding) {
      heldUpAt = performance.now();
    }
    if (event.pointerId === fillPointerId) {
      endFillPointer();
    }
    if (press !== null && event.pointerId === press.pointerId) {
      endPress();
    }
    if (handlePress !== null && event.pointerId === handlePress.pointerId) {
      const { isSwipe, isGrip, at } = handlePress;
      handlePress = null;
      // スクロールしたときと、つまみをしばらく押さえてから引かずにやめたときは、離してもタップにしません(選んだ範囲を残す)。
      if (!isSwipe && !(isGrip && event.timeStamp - at >= LONG_PRESS_MS)) {
        passPointerDown(event);
        tapPoint = { clientX: event.clientX, clientY: event.clientY };
      }
    }
  };

  const handlePointerCancel = (event: PointerEvent) => {
    if (event.pointerId === fillPointerId) {
      endFillPointer();
    }
    if (press !== null && event.pointerId === press.pointerId) {
      endPress();
    }
    if (handlePress !== null && event.pointerId === handlePress.pointerId) {
      handlePress = null;
    }
  };

  // ほかの画面へ移ったときなど、指を離した合図が届かないことがあるので、押している途中のものを捨てます。
  const handleBlur = () => {
    endPress();
    handlePress = null;
    endFillPointer();
  };

  // 長押しが効いた後に指が少し動いても、表をスクロールさせません(スクロールするとメニューが閉じる)。つまみの上は touch-action で止めています。
  const handleTouchMove = (event: TouchEvent) => {
    if (holding && event.cancelable) {
      event.preventDefault();
    }
  };

  // 長押しの後に離しても click にしません(touchend の無い環境の click は handleClick が止める)。
  const handleTouchEnd = (event: TouchEvent) => {
    if (holding && event.cancelable) {
      event.preventDefault();
    }
    if (event.touches.length === 0) {
      holding = false;
    }
  };

  // つまみに来た click(touchstart の無い環境)は、下の要素の click にします。
  const handleClick = (event: MouseEvent) => {
    if (performance.now() - heldUpAt < CLICK_GUARD_MS) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (!isHandle(event.target)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (!ownsClick) {
      passClick(event);
    }
  };

  const handleContextMenu = (event: MouseEvent) => {
    if (root === null || isInsideNestedGridOf(root, event.target)) {
      return;
    }
    // ブラウザの長押しのほうが早かったら、それを合図にします。
    const opened = firePress() || holding || performance.now() - openedAt < CONTEXT_MENU_GUARD_MS;
    if (opened || isHandle(event.target)) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const handleScroll = () => {
    endPress();
    placeHandles();
  };

  // シートを開いている間に外側へ触ったタップは、シートを閉じるだけにします(controllers/contextMenuController の「外側を押したら閉じる」
  //   へも届かないので、ここで閉じる)。シートの間はよく見ずに外側を押すので、下のチェックボックスの値や、
  //   アプリのボタン・ダイアログの外側を押したことにしません。小さなバーのときは、続けて別のセルを選べるようにそのまま届けます。
  const handleWindowPointerDown = (event: PointerEvent) => {
    const menu = args?.menuRef.current ?? null;
    if (
      args !== null &&
      event.pointerType === 'touch' &&
      menu !== null &&
      menu.classList.contains('ssg-touch-sheet') &&
      !event.composedPath().includes(menu)
    ) {
      swallowTap(event);
      args.closeMenu();
    }
  };

  // ── 接続 ──

  const detach = () => {
    handleBlur();
    cancelOpenFrame();
    holding = false;
    removeLayer();
    if (root !== null) {
      root.removeEventListener('pointerover', handlePointerOver, true);
      root.removeEventListener('pointerdown', handlePointerDown, true);
      root.removeEventListener('touchmove', handleTouchMove);
      root.removeEventListener('touchend', handleTouchEnd);
      root.removeEventListener('touchcancel', handleTouchEnd);
      root.removeEventListener('click', handleClick, true);
      root.removeEventListener('contextmenu', handleContextMenu, true);
      window.removeEventListener('pointerdown', handleWindowPointerDown, true);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp, true);
      window.removeEventListener('pointercancel', handlePointerCancel);
      window.removeEventListener('blur', handleBlur);
      setTouching(false);
    }
    scroller?.removeEventListener('scroll', handleScroll);
    resizeObserver?.disconnect();
    resizeObserver = null;
    root = null;
    scroller = null;
  };

  const attach = (nextRoot: HTMLElement, nextScroller: HTMLElement) => {
    root = nextRoot;
    scroller = nextScroller;
    root.addEventListener('pointerover', handlePointerOver, true);
    root.addEventListener('pointerdown', handlePointerDown, true);
    root.addEventListener('touchmove', handleTouchMove, { passive: false });
    root.addEventListener('touchend', handleTouchEnd, { passive: false });
    root.addEventListener('touchcancel', handleTouchEnd);
    root.addEventListener('click', handleClick, true);
    root.addEventListener('contextmenu', handleContextMenu, true);
    window.addEventListener('pointerdown', handleWindowPointerDown, true);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp, true);
    window.addEventListener('pointercancel', handlePointerCancel);
    window.addEventListener('blur', handleBlur);
    scroller.addEventListener('scroll', handleScroll, { passive: true });
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(placeHandles);
      resizeObserver.observe(scroller);
    }
  };

  return {
    update: (next) => {
      args = next;
      const nextRoot = next.gridRootRef.current;
      const nextScroller = next.scrollContainerRef.current;
      if (nextRoot !== root || nextScroller !== scroller) {
        detach();
        if (nextRoot !== null && nextScroller !== null) {
          attach(nextRoot, nextScroller);
          setTouching(next.isTouching());
        }
      }
      syncHandles();
    },
    dispose: () => {
      detach();
      args = null;
    },
  };
};