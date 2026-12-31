// 追加(2026-12-31 / アクセシビリティ): 画面に出ている押せる所の大きさを測る(WCAG 2.2 の 2.5.8「ターゲットのサイズ(最低限)」)。
//   押せる所は 24×24px 以上か、足りないなら中心に置いた直径 24px の円がほかの押せる所(と、足りないほかの所の円)に重ならないこと。
//   入れ子(セルの中のボタンなど)は、外側の大きな押せる所とは重なって当たり前なので、外側は数えずに隣どうしだけを見る。
//   t-contrast.mjs の画面をそのまま使う(LAYOUT=1)。
const TARGETS = [
  'button', 'a[href]', 'input', 'select', 'textarea', 'summary', '[tabindex="0"]',
  '[role="button"]', '[role="menuitem"]', '[role="menuitemradio"]', '[role="menuitemcheckbox"]', '[role="option"]', '[role="tab"]',
  '[role="checkbox"]', '[role="radio"]', '[role="switch"]', '[role="combobox"]', '[role="gridcell"]', '[role="rowheader"]', '[role="columnheader"]',
  '.ssg-header-resize-handle', '.ssg-row-drag-handle', '.ssg-sort-handle', '.ssg-fill-handle', '[draggable="true"]',
];

export async function measureTargets(page) {
  return page.evaluate((selector) => {
    const MIN = 24;
    const clip = (el) => {
      let { left, top, right, bottom } = el.getBoundingClientRect();
      for (let p = el.parentElement; p !== null && p !== document.body; p = p.parentElement) {
        const style = getComputedStyle(p);
        if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
        const r = p.getBoundingClientRect();
        left = Math.max(left, r.left); top = Math.max(top, r.top); right = Math.min(right, r.right); bottom = Math.min(bottom, r.bottom);
      }
      left = Math.max(left, 0); top = Math.max(top, 0); right = Math.min(right, innerWidth); bottom = Math.min(bottom, innerHeight);
      return { left, top, right, bottom, width: right - left, height: bottom - top };
    };
    // 固定の段(列見出し・固定行・合計行)の下に半分もぐった行も、スクロールすれば全部出る。
    const covered = (holder, x) => {
      const r = holder.getBoundingClientRect();
      return [r.top + 2, r.bottom - 2].some((y) => {
        const top = document.elementFromPoint(x, y);
        return top !== null && !holder.contains(top) && top.closest('.ssg-header-cell, .ssg-pinned-cell, .ssg-total-cell, [class*="ssg-label-sticky"]') !== null;
      });
    };
    const targets = [];
    for (const el of document.querySelectorAll(selector)) {
      if (el.matches(':disabled, [aria-disabled="true"], [aria-hidden="true"], .ssg-ime-input') || el.closest('[aria-hidden="true"], [inert], [hidden]')) continue;
      if (el.closest('.ssg-root, .ssg-popover, .ssg-menu-panel, .ssg-filter-popover, .ssg-select-editor-popover, .ssg-touch-panel, .ssg-card-form, .ssg-ask') === null) continue;
      if (el.matches('.ssg-root, .ssg-shell, [role="grid"], [role="dialog"], .ssg-total-cell, .ssg-pinned-cell')) continue; // 合計行と固定行のセルは押しても何も起きない
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.pointerEvents === 'none' || style.opacity === '0') continue;
      const full = el.getBoundingClientRect();
      const box = clip(el);
      if (box.width < 2 || box.height < 2) continue;
      // スクロールで切れている所は、出せば全部見えるので元の大きさで見る。
      const x = (box.left + box.right) / 2;
      const y = (box.top + box.bottom) / 2;
      const hit = document.elementFromPoint(x, y);
      if (hit === null || !(el.contains(hit) || hit.closest('label')?.contains(el))) continue;
      // label に入った入力欄は label 全体を押せる。
      const label = el.matches('input') ? el.closest('label') : null;
      const area = label === null ? full : label.getBoundingClientRect();
      // 半分隠れた所(スクロールの途中)は、出せば全部押せるので大きさの検査から外す(相手としては見えている分だけを数える)。
      const partly = (b, r) => Math.abs(b.width - r.width) > 1 || Math.abs(b.height - r.height) > 1;
      const holder = el.closest('.ssg-body-cell, .ssg-row-header-cell');
      const cut = partly(box, full) || (holder !== null && (partly(clip(holder), holder.getBoundingClientRect()) || covered(holder, x)));
      targets.push({ el, cut, w: area.width, h: area.height, cx: area.left + area.width / 2, cy: area.top + area.height / 2, area: label === null ? box : area });
    }
    const near = (cx, cy, r) => Math.hypot(Math.max(r.left - cx, 0, cx - r.right), Math.max(r.top - cy, 0, cy - r.bottom)) < 12 - 0.05;
    const name = (el) => {
      const cls = [...el.classList].filter((c) => c.startsWith('ssg-')).slice(0, 2).join('.');
      return cls === '' ? `${el.closest('[class*="ssg-"]')?.classList[0] ?? ''} ${el.tagName.toLowerCase()}` : `.${cls}`;
    };
    const small = targets.filter((t) => !t.cut && (t.w < MIN - 0.05 || t.h < MIN - 0.05));
    // 表の上に浮いた面(ポップアップ・保存の失敗のバーなど)の下に回った所は数えない(閉じるかスクロールすれば離れる)。浮いた面の側は数える。
    const floating = (el) => el.closest('.ssg-popover, .ssg-menu-panel, .ssg-filter-popover, .ssg-select-editor-popover, .ssg-touch-panel, .ssg-touch-bar, .ssg-ssrm-error-bar, .ssg-find-bar, .ssg-tool-panel, .ssg-card-form');
    const under = (t, o) => floating(t.el) === null && floating(o.el) !== null;
    // 相手のいちばん近い所が、固定の段の下に隠れていないか(隠れた所は押せないので、押し間違えない)。
    const reachable = (t, o) => {
      const x = Math.min(Math.max(t.cx, o.area.left + 1), o.area.right - 1);
      const y = Math.min(Math.max(t.cy, o.area.top + 1), o.area.bottom - 1);
      const hit = document.elementFromPoint(x, y);
      return hit !== null && (o.el.contains(hit) || hit.closest('label')?.contains(o.el) === true);
    };
    const bad = [];
    for (const t of small) {
      const clash = targets.find((o) => o !== t && !under(t, o) && !o.el.contains(t.el) && !t.el.contains(o.el) && ((near(t.cx, t.cy, o.area) && reachable(t, o)) || (small.includes(o) && Math.hypot(o.cx - t.cx, o.cy - t.cy) < 24 - 0.05)));
      const native = t.el.matches('input[type="checkbox"], input[type="radio"]') && getComputedStyle(t.el).appearance !== 'none';
      if (clash !== undefined) bad.push({ where: name(t.el), size: `${Math.round(t.w * 10) / 10}×${Math.round(t.h * 10) / 10}`, clash: name(clash.el), native, label: (t.el.getAttribute('aria-label') ?? t.el.textContent ?? '').slice(0, 20) });
    }
    return { count: targets.length, small: small.length, bad };
  }, TARGETS.join(','));
}