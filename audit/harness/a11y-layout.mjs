// 追加(2026-12-31 / アクセシビリティ): 画面に出ている押せる所の大きさを測る(WCAG 2.2 の 2.5.8「ターゲットのサイズ(最低限)」)。
//   押せる所は 24×24px 以上か、足りないなら中心に置いた直径 24px の円がほかの押せる所(と、足りないほかの所の円)に重ならないこと。
//   入れ子(セルの中のボタンなど)は、外側の押せる所と重なって当たり前なので、中心から上下左右 11.5px の所を押してもその部品に当たるかを見る
//   (見えない ::after で広げた分も数える)。行番号のセルと左上の角の中のチェックは、セルのどこを押しても同じ働きなので数えない。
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
    // 上に浮いた別の画面(保存の失敗のバーなど)に隠れた分は数えない(その画面を閉じるかスクロールすれば押せる)。
    const holds = (el, outer) => {
      const r = el.getBoundingClientRect();
      const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
      return [[-11.5, 0], [11.5, 0], [0, -11.5], [0, 11.5]].every(([dx, dy]) => {
        const hit = document.elementFromPoint(x + dx, y + dy);
        return hit !== null && (!outer.contains(hit) || el.contains(hit) || hit.closest('label')?.contains(el) === true);
      });
    };
    const probe = (el) => {
      const r = el.getBoundingClientRect();
      const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
      return [['左', -11.5, 0], ['右', 11.5, 0], ['上', 0, -11.5], ['下', 0, 11.5]].map(([label, dx, dy]) => {
        const hit = document.elementFromPoint(x + dx, y + dy);
        return hit !== null && (el.contains(hit) || hit.closest('label')?.contains(el) === true) ? '' : `${label}: ${hit === null ? 'なし' : name(hit)}`;
      }).filter((text) => text !== '').join('、');
    };
    const bad = [];
    for (const t of small) {
      const clash = targets.find((o) => o !== t && !under(t, o) && !o.el.contains(t.el) && !t.el.contains(o.el) && ((near(t.cx, t.cy, o.area) && reachable(t, o)) || (small.includes(o) && Math.hypot(o.cx - t.cx, o.cy - t.cy) < 24 - 0.05)));
      const nested = clash === undefined && t.el.closest('.ssg-row-header-cell, .ssg-corner-cell') === null && targets.some((o) => o !== t && o.el.contains(t.el) && !holds(t.el, o.el));
      const native = t.el.matches('input[type="checkbox"], input[type="radio"]') && getComputedStyle(t.el).appearance !== 'none';
      if (nested) bad.push({ where: name(t.el), size: `${Math.round(t.w * 10) / 10}×${Math.round(t.h * 10) / 10}`, clash: `外側のセル(${probe(t.el)})`, native, label: (t.el.getAttribute('aria-label') ?? t.el.textContent ?? '').slice(0, 20) });
      if (clash !== undefined) bad.push({ where: name(t.el), size: `${Math.round(t.w * 10) / 10}×${Math.round(t.h * 10) / 10}`, clash: name(clash.el), native, label: (t.el.getAttribute('aria-label') ?? t.el.textContent ?? '').slice(0, 20) });
    }
    return { count: targets.length, small: small.length, bad };
  }, TARGETS.join(','));
}

const SURFACES = '.ssg-root, .ssg-popover, .ssg-menu-panel, .ssg-filter-popover, .ssg-select-editor-popover, .ssg-touch-panel, .ssg-touch-bar, .ssg-card-form, .ssg-ask, .ssg-tooltip--visible';
const FLOATING = '.ssg-popover, .ssg-menu-panel, .ssg-filter-popover, .ssg-select-editor-popover, .ssg-dp-panel, .ssg-touch-panel, .ssg-touch-bar, .ssg-card-form, .ssg-find-bar, .ssg-row-edit-strip, .ssg-tooltip--visible';

// 文字の間隔(WCAG 1.4.12): 行の高さ 1.5 倍・字の間 0.12em・単語の間 0.16em にしても、文字が切れて読めなくならないか。
//   広げる前から切れている文字(列の幅より長い値)と、切れた分をツールチップで出す文字は数えない。
//   候補の行は切れた全文をホバーの title で出し(revealOverflowTitle)、複数選択の欄のチップはすぐ下の一覧に同じ選択がある。
export async function measureSpacing(page) {
  const cuts = () =>
    page.evaluate((surfaces) => {
      window.__a11yIds ??= new WeakMap();
      window.__a11yNext ??= 1;
      const out = [];
      for (const root of document.querySelectorAll(surfaces)) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
          const el = node.parentElement;
          if (el === null || node.data.trim() === '' || el.closest('.ssg-visually-hidden, [aria-hidden="true"], option, style')) continue;
          const style = getComputedStyle(el);
          if (style.visibility === 'hidden' || style.opacity === '0') continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          const r = range.getBoundingClientRect();
          if (r.width === 0) continue;
          let x = 0;
          let y = 0;
          let by = '';
          for (let p = el; p !== null && p !== document.body; p = p.parentElement) {
            const s = getComputedStyle(p);
            // 自分でスクロールできる箱は、送れば読める。
            const c = p.getBoundingClientRect();
            if (/hidden|clip/.test(s.overflowX)) { const d = Math.max(r.right - c.right, c.left - r.left); if (d > x) { x = d; by = p.className; } } else if (/auto|scroll/.test(s.overflowX)) break;
            // 文字の行の箱は字そのものより高いので、行の高さの半分のゆとりを引く。
            const lead = 2;
            if (/hidden|clip/.test(s.overflowY)) { const d = Math.max(r.bottom - c.bottom, c.top - r.top) - lead; if (d > y) { y = d; by = p.className; } } else if (/auto|scroll/.test(s.overflowY)) break;
          }
          if (!window.__a11yIds.has(node)) window.__a11yIds.set(node, window.__a11yNext++);
          const cell = el.closest('.ssg-body-cell, .ssg-header-cell, .ssg-pinned-cell, .ssg-total-cell');
          out.push({ id: window.__a11yIds.get(node), x: Math.round(x), y: Math.round(y), text: node.data.trim().slice(0, 20), where: `${String(el.className).split(' ').filter((c) => c.startsWith('ssg-')).slice(0, 2).join('.') || el.tagName.toLowerCase()}`, by: String(by).split(' ')[0], cell: cell !== null, tip: el.closest('[title], [data-ssg-tooltip], .ssg-select-editor-option, .ssg-multi-select-editor-chips') !== null });
        }
      }
      return out;
    }, SURFACES);
  const before = new Map((await cuts()).map((c) => [c.id, c]));
  const style = await page.addStyleTag({ content: '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }' });
  await page.waitForTimeout(250);
  const after = await cuts();
  if (process.env.SPACING_SHOT) await page.screenshot({ path: `${process.env.SPACING_SHOT}/${Date.now()}.png` });
  await style.evaluate((el) => el.remove());
  await page.waitForTimeout(100);
  const bad = after.filter((c) => {
    const old = before.get(c.id) ?? { x: 0, y: 0 };
    return (c.x > 1 && old.x <= 1 && !(c.cell && c.y <= 1) && !c.tip) || (c.y > 1 && old.y <= 1);
  });
  return { count: after.length, bad: bad.map((c) => ({ where: c.where, size: `横 ${c.x} 縦 ${c.y}`, clash: c.by, label: c.text })) };
}

// フォーカスの見え方(2.4.7)と、ほかの物に隠れないこと(2.4.11): いちばん手前の画面の Tab で止まる所へ 1 つずつフォーカスを移し、
//   自分か 2 つ上までの箱の線・影・背景(::before / ::after も)が変わることと、全部は隠れていないことを見る。
export async function measureFocus(page) {
  return page.evaluate(async ({ surfaces, floating }) => {
    const all = [...document.querySelectorAll(surfaces)].filter((el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden');
    const tops = all.filter((el) => !el.matches('.ssg-tooltip--visible'));
    // 列フィルターのカレンダーは、欄の外へ出ると閉じる(2.12.0)ので、開いている間はその欄の中だけを回る。
    const root = document.querySelector('.ssg-dp-panel')?.closest('.ssg-dp-root') ?? tops[tops.length - 1];
    if (root === undefined) return { count: 0, bad: [] };
    const selector = 'button, a[href], input, select, textarea, summary, [tabindex]';
    const stops = [...root.querySelectorAll(selector), ...(root.matches(selector) ? [root] : [])].filter((el) => el.tabIndex >= 0 && !el.matches(':disabled, .ssg-ime-input') && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && el.closest('[inert]') === null);
    const look = (el) => {
      const parts = [];
      for (let p = el, i = 0; p !== null && i < 3; p = p.parentElement, i += 1) {
        for (const pseudo of [undefined, '::before', '::after']) {
          const s = getComputedStyle(p, pseudo);
          if (pseudo !== undefined && s.content === 'none') { parts.push('-'); continue; }
          parts.push([s.outlineStyle === 'none' || s.outlineWidth === '0px' ? 'none' : `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`, s.boxShadow, s.borderTopColor, s.borderTopWidth, s.backgroundColor, s.textDecorationLine].join('|'));
        }
      }
      return parts.join('\n');
    };
    const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
    const kill = document.head.appendChild(document.createElement('style'));
    kill.textContent = '*, *::before, *::after { transition: none !important; animation: none !important; }';
    const last = document.activeElement;
    const bad = [];
    let count = 0;
    const seenKind = new Set();
    for (const el of stops) {
      const kind = `${el.className}|${el.tagName}|${el.closest('[class*="ssg-"]')?.className ?? ''}`;
      if (seenKind.has(kind)) continue;
      seenKind.add(kind);
      if (!el.isConnected) continue;
      if (document.activeElement === el) { el.blur(); await settle(); }
      if (!el.isConnected) continue;
      const before = look(el);
      el.focus({ focusVisible: true });
      await settle();
      if (document.activeElement !== el) continue;
      count += 1;
      const after = look(el);
      const r = el.getBoundingClientRect();
      const points = [[0.5, 0.5], [0.05, 0.1], [0.95, 0.1], [0.05, 0.9], [0.95, 0.9]].map(([x, y]) => [r.left + r.width * x, r.top + r.height * y]);
      const visible = points.some(([x, y]) => {
        const hit = document.elementFromPoint(x, y);
        return hit !== null && (el.contains(hit) || hit.contains(el));
      });
      const where = String(el.className).split(' ').filter((c) => c.startsWith('ssg-')).slice(0, 2).join('.') || `${el.closest('[class*="ssg-"]')?.classList[0]} ${el.tagName.toLowerCase()}`;
      const label = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 20);
      // 表そのものは、アクティブセルの枠がフォーカスの印(アクティブセルが無いときだけ表の内側に枠を出す。マウスで触った直後は出さない)。
      const activeCell = el.matches('.ssg-shell:is([data-ssg-has-active-cell], [data-ssg-pointer])');
      if (before === after && !activeCell) bad.push({ where, size: '枠が変わらない', clash: el.closest(floating)?.className.split(' ')[0] ?? '', label });
      if (!visible) bad.push({ where, size: `隠れている ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}×${Math.round(r.height)}`, clash: document.elementFromPoint(points[0][0], points[0][1])?.className ?? '画面の外', label });
    }
    kill.remove();
    if (last instanceof HTMLElement && last.isConnected) last.focus();
    return { count, bad };
  }, { surfaces: SURFACES, floating: FLOATING });
}

// 幅 320px(1.4.10 リフロー。1280px の画面を 400% に拡大したのと同じ)で、浮いた面が画面に収まり、中の押せる所が切れないか。
//   表そのものは「縦横に送って使うもの」なので対象外。
export async function measureReflow(page) {
  return page.evaluate(({ floating }) => {
    const bad = [];
    const push = (el, size, by = '') => bad.push({ where: String(el.className).split(' ').filter((c) => c.startsWith('ssg-')).slice(0, 2).join('.') || el.tagName.toLowerCase(), size, clash: by, label: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 20) });
    let count = 0;
    const inside = (el) => { const s = getComputedStyle(el); return el.getClientRects().length > 0 && s.visibility !== 'hidden' && s.opacity !== '0'; };
    for (const surface of [...document.querySelectorAll(floating), ...document.querySelectorAll('.ssg-top-bar, .ssg-bottom-bar, .ssg-pager, .ssg-filter-chip-bar, .ssg-ssrm-error-bar, .ssg-ask')]) {
      if (!inside(surface)) continue;
      count += 1;
      const r = surface.getBoundingClientRect();
      if (r.left < -1 || r.right > innerWidth + 1) push(surface, `画面の外へ ${Math.round(r.left)}〜${Math.round(r.right)}`);
      for (const box of [surface, ...surface.querySelectorAll('*')]) {
        const s = getComputedStyle(box);
        if (box.scrollWidth > box.clientWidth + 1 && /auto|scroll/.test(s.overflowX) && box.clientWidth > 0) push(box, `横に送る ${box.clientWidth} < ${box.scrollWidth}`, surface.classList[0]);
      }
      for (const el of surface.querySelectorAll('button, input, select, textarea, [role="menuitem"], [role="option"]')) {
        if (!inside(el) || el.closest('.ssg-visually-hidden') !== null) continue;
        const c = el.getBoundingClientRect();
        let right = innerWidth;
        let left = 0;
        for (let p = el.parentElement; p !== null && surface.contains(p); p = p.parentElement) {
          const s = getComputedStyle(p);
          if (/hidden|clip/.test(s.overflowX)) { const b = p.getBoundingClientRect(); right = Math.min(right, b.right); left = Math.max(left, b.left); }
        }
        if (c.right > right + 1 || c.left < left - 1) push(el, `切れる ${Math.round(c.left)}〜${Math.round(c.right)}`, surface.classList[0]);
      }
    }
    return { count, bad };
  }, { floating: FLOATING });
}

// 名前と見えている文字(2.5.3 名前(name)のラベル)・名前の無い部品(4.1.2)・選んだ状態が色だけの部品(1.4.1)。
//   見えている文字は、記号だけのもの(⋮ × ▸ など)と、キーの表示(Ctrl+C など。aria-keyshortcuts で伝える)を除いて、名前にそのまま入っていること。
export async function measureNames(page) {
  return page.evaluate(({ surfaces }) => {
    const bad = [];
    let count = 0;
    const plain = (text) => (text ?? '').replace(/\s+/g, '').toLowerCase();
    const readable = (text) => /[\p{L}\p{N}]/u.test(text);
    const shown = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    const seenEl = new Set();
    for (const surface of document.querySelectorAll(surfaces)) {
      for (const el of surface.querySelectorAll('button, a[href], input, select, textarea, [role="button"], [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="option"], [role="tab"], [role="checkbox"], [role="radio"], [role="switch"], [role="combobox"], [role="separator"][tabindex]')) {
        if (seenEl.has(el) || !shown(el) || el.closest('[aria-hidden="true"]') !== null) continue;
        seenEl.add(el);
        count += 1;
        const where = String(el.className).split(' ').filter((c) => c.startsWith('ssg-')).slice(0, 2).join('.') || `${el.closest('[class*="ssg-"]')?.classList[0]} ${el.tagName.toLowerCase()}`;
        const field = el.matches('input, select, textarea');
        const byId = (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean).map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
        const labels = field ? [...(el.labels ?? [])].map((l) => l.textContent).join(' ') : '';
        const name = byId || el.getAttribute('aria-label') || labels || (field ? el.getAttribute('title') ?? '' : el.textContent) || '';
        const push = (size, label) => bad.push({ where, size, clash: surface.classList[0], label: String(label).trim().slice(0, 40) });
        if (!readable(name)) push(field && el.placeholder ? '名前が案内の文字だけ' : '名前が無い', el.outerHTML.slice(0, 80));
        if (!field) {
          const copy = [];
          const walk = (node) => {
            for (const child of node.childNodes) {
              if (child.nodeType === 3) copy.push(child.textContent);
              else if (child.nodeType === 1 && shown(child) && !child.matches('.ssg-visually-hidden, .ssg-menu-item-shortcut, kbd')) walk(child);
            }
          };
          walk(el);
          for (const piece of copy.map((t) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N})%]+$/gu, ''))) {
            if (!el.matches('[role="combobox"]') && readable(piece) && !plain(name).includes(plain(piece))) push(`見えている「${piece}」が名前「${name.trim().slice(0, 30)}」に無い`, piece);
          }
        }
        const state = [...el.classList].find((c) => /--(active|selected|current|checked|on|open)$/.test(c));
        if (state !== undefined && !['aria-pressed', 'aria-selected', 'aria-checked', 'aria-current', 'aria-expanded'].some((a) => el.hasAttribute(a))) push(`状態が見た目だけ ${state}`, name);
      }
    }
    return { count, bad };
  }, { surfaces: SURFACES });
}