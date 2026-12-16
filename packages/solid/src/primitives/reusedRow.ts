// 追加(1.5.0 / 速さの案 B): 別の行に使い回した行の要素(primitives/rowSlots)へ、次の次のフレームまで属性を付けます。
//   styles.css がこの属性の付いた行とその中の transition を止めます(行の位置の transform・データバーの幅・カラースケールの
//   背景色・利用側がセルに付けた transition などが、前の行の値から新しい行の値へ動いて見えないように。React 版は新しい
//   要素なので動かない)。スクロール中は ssg-scroll-container--scrolling でも止まりますが、スクロール以外で描く範囲が
//   変わったときのためにも付けます。
//   外すのは 2 つ先の requestAnimationFrame(1 つ目は同じフレームの描画の前に呼ばれるので、そこで外すと transition が始まる)。
// 変更(2.0.1 / 縦スクロールのスタイルの計算): スクロールの間は外さず、スクロールが止まってから(表のスクロールの印
//   ssg-scroll-container--scrolling が外れてから)まとめて外します。属性を付け外しするたびに、ブラウザはその行の中の要素の
//   スタイルをすべて計算し直します(styles.css の規則が行の中のすべての要素を選ぶため)。スクロールの間はフレームごとに
//   別の行を使い回すので、2 フレーム後に外すと、付けたフレームとは別のフレームでもう一度計算し直していました(遠くへ縦に
//   飛ぶと描いている行のすべて = 本番のビルドで縦の 120 回の移動のスタイルの計算が約 4 秒。止まってから外すと約 0.2 秒)。
//   外すときは transition の値が変わるだけで、ほかの値は変わらないので、transition は始まりません。

import {
  SCROLLING_CLASS_NAME,
  SCROLLING_IDLE_MS,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/scrollSyncController';

export const REUSED_ROW_ATTRIBUTE = 'data-ssg-reused';

// 表のスクロールの器(スクロールの間だけ core の scrollSyncController が SCROLLING_CLASS_NAME を付け、止まってから
//   SCROLLING_IDLE_MS で外す)。
const SCROLL_CONTAINER_SELECTOR = '.ssg-scroll-container';

const marked = new Set<HTMLElement>();
let frame: number | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;

const isScrolling = (element: HTMLElement): boolean =>
  element.closest(SCROLL_CONTAINER_SELECTOR)?.classList.contains(SCROLLING_CLASS_NAME) === true;

const scheduleRelease = () => {
  if (frame !== null || typeof requestAnimationFrame !== 'function') {
    return;
  }
  frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(release);
  });
};

const release = () => {
  frame = null;
  let waiting = false;
  for (const element of marked) {
    // スクロール中の表の行は残し、印が外れてから(下のタイマーの後の次の次のフレームで)外します。
    if (element.isConnected && isScrolling(element)) {
      waiting = true;
      continue;
    }
    element.removeAttribute(REUSED_ROW_ATTRIBUTE);
    marked.delete(element);
  }
  if (waiting && idleTimer === null) {
    idleTimer = setTimeout(() => {
      idleTimer = null;
      scheduleRelease();
    }, SCROLLING_IDLE_MS);
  }
};

export const markReusedRow = (element: HTMLElement): void => {
  // 付いたままの行は付け直さない(スクロールの間に同じ行をまた使い回したとき)。
  if (!marked.has(element)) {
    element.setAttribute(REUSED_ROW_ATTRIBUTE, '');
    marked.add(element);
  }
  scheduleRelease();
};