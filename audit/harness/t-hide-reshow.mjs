// 追加(2026-12-18 / DF-1): 横にスクロールした直後に表を隠し(display: none。タブの切り替えや <dialog> を閉じたときの形)、
//   また出したとき、中央の列が今の横の位置に描かれている(空の所が無い)ことを確かめます。
//   列の仮想化は「スクロールが止まった」の判定(150ms 後)で位置を読み直すので、隠れている間にその判定が走ると隠した要素の
//   位置 0 を覚え、出し直したとき(ブラウザは位置を戻すが scroll イベントは出ない)に左端の範囲を描いていました
//   (@tanstack/virtual-core を使っていた頃から。core controllers/axisVirtualizer で直した)。
//   ブラウザの時間の扱いに左右されないよう、スクロール → 隠す → 出す はページの中で 1 回の evaluate で行います。
//   Solid 版は SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/。
import { open, check, summary, waitIdle, unexpectedPageErrors } from './pw.mjs';

const { page, close, pageErrors } = await open('basic', { query: 'wide=60' });
await waitIdle(page, 400);

// 隠す前の待ち(hideAfter: スクロールのイベントから隠すまで)と隠している時間(hiddenFor)を変えて試します。
//   止まった判定(150ms)より前に隠す形が不具合の形で、後に隠す形は前から正しかった形(比べるため)。
const runCase = (left, hideAfter, hiddenFor) =>
  page.evaluate(
    async ({ left, hideAfter, hiddenFor }) => {
      const root = document.querySelector('.ssg-root');
      const host = root.parentElement;
      const sc = root.querySelector('.ssg-scroll-container');
      const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const scrolled = () =>
        new Promise((resolve) => {
          sc.addEventListener('scroll', () => resolve(), { once: true });
          setTimeout(resolve, 300);
        });
      // 左端へ戻して止まるまで待つ。
      if (sc.scrollLeft !== 0) {
        const done = scrolled();
        sc.scrollLeft = 0;
        await done;
      }
      await wait(300);
      await frame();
      const done = scrolled();
      sc.scrollLeft = left;
      await done;
      await frame();
      if (hideAfter > 0) await wait(hideAfter);
      host.style.display = 'none';
      await wait(hiddenFor);
      host.style.display = '';
      await frame();
      await frame();
      await wait(80);
      await frame();
      // 中央のペインの見えている幅のうち、列見出しで覆われていない所(0.5px より広い所)。
      const inner = root.querySelector('.ssg-inner-row');
      const center = root.querySelector('.ssg-center-pane');
      const scRect = sc.getBoundingClientRect();
      let L = scRect.left;
      let R = scRect.left + sc.clientWidth;
      if (inner && center) {
        const kids = [...inner.children];
        const index = kids.indexOf(center);
        if (index > 0) L = Math.max(L, kids[index - 1].getBoundingClientRect().right);
        if (index >= 0 && index < kids.length - 1) R = Math.min(R, kids[index + 1].getBoundingClientRect().left);
        const cr = center.getBoundingClientRect();
        R = Math.min(R, cr.right);
        L = Math.max(L, cr.left);
      }
      const headerRow = root.querySelector('.ssg-header-row[data-pane=center]');
      const spans = [...(headerRow?.querySelectorAll('[role=columnheader][data-ssg-col-key]') ?? [])]
        .map((c) => {
          const b = c.getBoundingClientRect();
          return [Math.max(b.left, L), Math.min(b.right, R)];
        })
        .filter(([a, b]) => b > a)
        .sort((x, y) => x[0] - y[0]);
      const gaps = [];
      let cur = L;
      for (const [a, b] of spans) {
        if (a > cur + 0.5) gaps.push([Math.round(cur - L), Math.round(a - L)]);
        cur = Math.max(cur, b);
      }
      if (R > cur + 0.5) gaps.push([Math.round(cur - L), Math.round(R - L)]);
      // 本体の行の中央のセルも見る(1 行目)。
      const firstRow = root.querySelector('.ssg-body-row[data-pane=center], [data-pane=center] .ssg-body-row');
      const bodyCells = firstRow ? firstRow.querySelectorAll('[data-ssg-col-key]').length : -1;
      return { scrollLeft: Math.round(sc.scrollLeft), width: Math.round(R - L), gaps, bodyCells };
    },
    { left, hideAfter, hiddenFor },
  );

const cases = [
  // [名前, スクロールする位置, 隠すまで, 隠している時間]
  ['スクロールの直後に隠し、止まった判定の後に出す', 3000, 0, 400],
  ['スクロールの 60ms 後に隠し、止まった判定の後に出す', 2400, 60, 400],
  ['スクロールの直後に隠し、止まった判定の前に出す', 1800, 0, 40],
  ['止まった後に隠して出す(前から正しかった形)', 3600, 300, 400],
];
for (const [name, left, hideAfter, hiddenFor] of cases) {
  const results = [];
  for (let attempt = 0; attempt < 3; attempt += 1) {
    results.push(await runCase(left, hideAfter, hiddenFor));
  }
  const ok = results.every((r) => r.gaps.length === 0 && r.scrollLeft > 0 && r.width > 0);
  check(`隠して出し直す: ${name}(3 回)→ 中央の列が今の位置に描かれる`, ok, results);
}

// 出した後に少しスクロールしても、空の所が無い(覚えた位置と要素の位置がそろっている)。
{
  const after = await page.evaluate(async () => {
    const root = document.querySelector('.ssg-root');
    const sc = root.querySelector('.ssg-scroll-container');
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
    sc.scrollLeft += 168;
    await new Promise((resolve) => setTimeout(resolve, 300));
    await frame();
    const headerRow = root.querySelector('.ssg-header-row[data-pane=center]');
    const keys = [...(headerRow?.querySelectorAll('[role=columnheader][data-ssg-col-key]') ?? [])].map((c) => c.getAttribute('data-ssg-col-key'));
    return { scrollLeft: Math.round(sc.scrollLeft), count: keys.length, first: keys[0] ?? null };
  });
  check('出し直した後のスクロールでも列が描かれる', after.count > 0 && after.first !== 'name', after);
}

check('想定外のエラーが無い', unexpectedPageErrors(pageErrors).length === 0, unexpectedPageErrors(pageErrors));
await close();
summary();