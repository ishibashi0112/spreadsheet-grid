// 追加(2026-12-31 / アクセシビリティ): 画面に出ている文字と印(SVG)・チェックボックスや入力欄の枠の濃さを実測する。
//   色の表(CSS の変数)どうしの計算では、選択範囲・行ホバー・重なった面など「実際に下にある色」が分からないので、
//   画面の画像から下の色を読む:
//     A = そのままの画面 / B = 文字と SVG を透明にした画面。
//     A と B が同じ所の文字は、隠れている(切れている・ほかの物の下)ので数えない。
//     下の色 = B のその場所でいちばん多い色、文字の色 = computed の color(透け具合 = opacity と色の透明度を下の色に混ぜる)。
//   画像を読むので Playwright の Chromium だけ(WebDriver では使わない)。
//   基準(WCAG 2.2): 文字 4.5:1(大きな文字 = 24px 以上か 18.66px 以上の太字は 3:1。1.4.3)、印と部品の枠 3:1(1.4.11)。
//   押せない部品(disabled / aria-disabled)は基準の対象外なので、結果に印だけ付ける。
const HIDE_INK = `
  *, *::before, *::after, *::placeholder { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; caret-color: transparent !important; }
  svg, svg * { visibility: hidden !important; }
`;
// 動いている途中の色を測らないように、アニメーションと transition を終わりまで進める。
const settle = (page) =>
  page.evaluate(async () => {
    for (const animation of document.getAnimations()) {
      try {
        if (animation.effect?.getComputedTiming().iterations !== Infinity) animation.finish();
      } catch {
        // 終わりの無い動きはそのまま。
      }
    }
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });

export async function measureContrast(page, { root = 'body' } = {}) {
  await settle(page);
  // 測り終わるまで transition を止める(透明にした後の戻りの途中の色を読まないように)。重なりを調べるため、下に通す面(pointer-events: none)
  // も当たるようにする。
  const still = await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; pointer-events: auto !important; }' });
  const shot = async () => (await page.screenshot({ animations: 'allow', caret: 'initial' })).toString('base64');
  const a = await shot();
  const hide = await page.addStyleTag({ content: HIDE_INK });
  const b = await shot();
  await hide.evaluate((node) => node.remove());
  const items = await page.evaluate(collect, { a, b, rootSelector: root });
  await still.evaluate((node) => node.remove());
  return items;
}

// ページの中で動く(引数は写しだけ)。
async function collect({ a, b, rootSelector }) {
  const load = async (base64) => {
    const blob = await (await fetch(`data:image/png;base64,${base64}`)).blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(bitmap, 0, 0);
    return context.getImageData(0, 0, bitmap.width, bitmap.height);
  };
  const imageA = await load(a);
  const imageB = await load(b);
  const ratio = imageA.width / window.innerWidth;

  // CSS の色(color-mix や oklch も)を RGBA に。canvas に塗って読む。
  const probe = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
  const colorCache = new Map();
  const parse = (color) => {
    let value = colorCache.get(color);
    if (value === undefined) {
      probe.clearRect(0, 0, 1, 1);
      probe.fillStyle = 'rgba(0, 0, 0, 0)';
      probe.fillStyle = color;
      probe.fillRect(0, 0, 1, 1);
      const [r, g, bl, al] = probe.getImageData(0, 0, 1, 1).data;
      value = [r, g, bl, al / 255];
      colorCache.set(color, value);
    }
    return value;
  };
  const mix = (fg, alpha, bg) => fg.slice(0, 3).map((c, i) => c * alpha + bg[i] * (1 - alpha));
  const luminance = (rgb) => {
    const [r, g, bl] = rgb.map((c) => {
      const v = c / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const contrast = (x, y) => {
    const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p);
    return (hi + 0.05) / (lo + 0.05);
  };
  const hex = (rgb) => `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;

  const opacityOf = (element) => {
    let value = 1;
    for (let node = element; node; node = node.parentElement ?? node.getRootNode().host ?? null) value *= Number(getComputedStyle(node).opacity);
    return value;
  };
  // 見えていない(透け具合が 0 に近い)要素。ホバーで出す掴み手など。
  const isInvisible = (element) => opacityOf(element) < 0.05;
  // スクロールの枠などで切れた残りの、見えている所。
  const visibleRect = (element, rect) => {
    let { left, top, right, bottom } = rect;
    for (let node = element; node; node = node.parentElement ?? node.getRootNode().host ?? null) {
      if (getComputedStyle(node).overflow === 'visible') continue;
      const clip = node.getBoundingClientRect();
      left = Math.max(left, clip.left);
      top = Math.max(top, clip.top);
      right = Math.min(right, clip.right);
      bottom = Math.min(bottom, clip.bottom);
    }
    return right - left < 2 || bottom - top < 2 ? null : { left, top, right, bottom };
  };
  // その点で、不透明に近いほかの物(固定行・ポップアップ・吹き出し)の下に隠れているか。選択範囲のような透ける面は数えない。
  const isCovered = (element, x, y) => {
    const root = element.getRootNode();
    const stack = (root.elementsFromPoint ? root : document).elementsFromPoint(x, y);
    for (const above of stack) {
      if (above === element || element.contains(above) || above.contains(element)) return false;
      if (parse(getComputedStyle(above).backgroundColor)[3] * opacityOf(above) > 0.5) return true;
    }
    return false;
  };
  const isCoveredAnywhere = (element, rect) => {
    const middle = (rect.top + rect.bottom) / 2;
    for (const y of rect.bottom - rect.top > 8 ? [rect.top + 2, middle, rect.bottom - 2] : [middle]) for (let x = rect.left + 1; x < rect.right; x += Math.max(6, (rect.right - rect.left) / 24)) if (isCovered(element, x, y)) return true;
    return isCovered(element, rect.right - 1, middle);
  };
  const isDisabled = (element) => element.closest(':disabled, [aria-disabled="true"], [class*="--disabled"]') !== null;
  const nameOf = (element) => {
    for (let node = element; node; node = node.parentElement) {
      const own = [...node.classList].filter((name) => name.startsWith('ssg-'));
      if (own.length > 0) return `.${own.join('.')}`;
    }
    return element.tagName.toLowerCase();
  };
  // 矩形の中の画素。changed = A と B で違う画素の数、bg = B でいちばん多い色。
  const sample = (rect) => {
    const x0 = Math.max(0, Math.floor(rect.left * ratio));
    const y0 = Math.max(0, Math.floor(rect.top * ratio));
    const x1 = Math.min(imageA.width, Math.ceil(rect.right * ratio));
    const y1 = Math.min(imageA.height, Math.ceil(rect.bottom * ratio));
    if (x1 <= x0 || y1 <= y0) return null;
    const counts = new Map();
    let changed = 0;
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        const i = (y * imageA.width + x) * 4;
        const bd = imageB.data;
        const ad = imageA.data;
        if (Math.abs(ad[i] - bd[i]) + Math.abs(ad[i + 1] - bd[i + 1]) + Math.abs(ad[i + 2] - bd[i + 2]) > 12) {
          changed += 1;
          const key = (bd[i] << 16) | (bd[i + 1] << 8) | bd[i + 2];
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
      }
    }
    if (changed < 3) return null;
    const [key] = [...counts.entries()].sort((p, q) => q[1] - p[1])[0];
    return { bg: [(key >> 16) & 255, (key >> 8) & 255, key & 255], changed };
  };
  const pixel = (x, y) => {
    const px = Math.round(x * ratio);
    const py = Math.round(y * ratio);
    if (px < 0 || py < 0 || px >= imageB.width || py >= imageB.height) return null;
    const i = (py * imageB.width + px) * 4;
    return [imageB.data[i], imageB.data[i + 1], imageB.data[i + 2]];
  };

  const found = [];
  const push = (kind, element, text, color, bg, required, extra = {}) => {
    const fg = mix(color, color[3] * opacityOf(element), bg);
    found.push({ kind, where: nameOf(element), text: text.trim().replace(/\s+/g, ' ').slice(0, 30), fg: hex(fg), bg: hex(bg), ratio: Math.round(contrast(fg, bg) * 100) / 100, required, disabled: isDisabled(element), ...extra });
  };

  const root = document.querySelector(rootSelector) ?? document.body;
  const visit = (scope) => {
    // 文字
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? '';
      const parent = node.parentElement;
      if (text.trim() === '' || !parent || parent.closest('script, style, option, svg')) continue;
      const style = getComputedStyle(parent);
      if (style.visibility === 'hidden' || isInvisible(parent)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) {
        const shown = visibleRect(parent, rect);
        if (!shown || isCoveredAnywhere(parent, shown)) continue;
        const result = sample(shown);
        if (!result) continue;
        const size = parseFloat(style.fontSize);
        const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
        // 1 文字だけの記号(× ✓ ▾ ↑ など)は言葉ではなく印なので 3:1(1.4.11)。
        const symbol = /^[^\p{L}\p{N}]$/u.test(text.trim());
        push(symbol ? 'icon' : 'text', parent, text, parse(style.color), result.bg, large || symbol ? 3 : 4.5);
        break;
      }
    }
    for (const element of scope.querySelectorAll('*')) {
      if (element.shadowRoot) visit(element.shadowRoot);
      const style = getComputedStyle(element);
      if (style.visibility === 'hidden' || style.display === 'none' || isInvisible(element)) continue;
      // 入力欄の値とプレースホルダー、select の文字
      if (element.matches('input:not([type=checkbox]):not([type=radio]), textarea, select')) {
        const shown = visibleRect(element, element.getBoundingClientRect());
        const result = shown && !isCoveredAnywhere(element, shown) ? sample(shown) : null;
        const empty = 'value' in element && element.value === '' && element.tagName !== 'SELECT';
        const text = empty ? (element.getAttribute('placeholder') ?? '') : String(element.selectedOptions?.[0]?.textContent ?? element.value);
        if (result && text !== '') push(empty ? 'placeholder' : 'text', element, text, parse(empty ? getComputedStyle(element, '::placeholder').color : style.color), result.bg, 4.5);
      }
      // 疑似要素の文字(▸ などの印も)
      for (const pseudo of ['::before', '::after']) {
        const content = getComputedStyle(element, pseudo).content;
        if (!/^".*[^\s"].*"$/.test(content)) continue;
        const shown = visibleRect(element, element.getBoundingClientRect());
        const result = shown && !isCoveredAnywhere(element, shown) ? sample(shown) : null;
        if (result) push('pseudo', element, content, parse(getComputedStyle(element, pseudo).color), result.bg, 3);
      }
      // SVG の印
      if (element.tagName.toLowerCase() === 'svg') {
        const shown = visibleRect(element, element.getBoundingClientRect());
        const result = shown && !isCoveredAnywhere(element, shown) ? sample(shown) : null;
        if (!result) continue;
        let best = null;
        for (const shape of element.querySelectorAll('path, circle, rect, line, polyline, polygon, ellipse')) {
          const s = getComputedStyle(shape);
          for (const paint of [s.stroke, s.fill]) {
            if (paint === 'none') continue;
            const color = parse(paint);
            if (color[3] === 0) continue;
            const value = contrast(mix(color, color[3] * opacityOf(shape), result.bg), result.bg);
            if (best === null || value > best.value) best = { value, color, shape };
          }
        }
        if (best) push('icon', best.shape.closest('svg').parentElement ?? element, element.parentElement?.getAttribute('aria-label') ?? '', best.color, result.bg, 3);
      }
      // 部品の枠(チェックボックス・入力欄)。枠の外側の色と比べる。
      if (element.matches('input, textarea, select, [role=checkbox], .ssg-checkbox, .ssg-checkbox-box')) {
        // 枠を外側の箱が描く入力欄(検索の欄など)は、その箱の枠を見る。枠がどこにも無い欄は、セルの中のエディタなので見ない。
        const hasEdge = (node) => parseFloat(getComputedStyle(node).borderTopWidth) > 0 && parse(getComputedStyle(node).borderTopColor)[3] > 0;
        let box = element;
        // ブラウザがそのまま描くチェックボックス(枠を CSS で決めていない)は対象外。
        const native = element.matches('input[type=checkbox], input[type=radio]') && getComputedStyle(element).appearance !== 'none';
        for (let depth = 0; depth < 2 && !native && !hasEdge(box) && box.parentElement; depth += 1) box = box.parentElement;
        const rect = box.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        if (!hasEdge(box) || rect.width < 6 || rect.height < 6 || !visibleRect(box.parentElement ?? box, rect) || isCovered(box, x, rect.top + 1.5)) continue;
        const shown = visibleRect(box, rect);
        if (!shown || shown.top > rect.top + 0.5) continue;
        const outside = pixel(x, rect.top - 3);
        if (!outside) continue;
        // 枠の線か、中の地の色のどちらかが外側と 3:1 あれば見分けられる。
        let line = outside;
        for (let y = rect.top - 1; y <= rect.top + 3; y += 1) {
          const color = pixel(x, y);
          if (color && contrast(color, outside) > contrast(line, outside)) line = color;
        }
        // 端数の位置にある枠は 2 画素ににじんで薄く見えるので、線が見えていれば、決めてある枠の色で比べ直す。
        const own = parse(getComputedStyle(box).borderTopColor);
        const drawn = mix(own, own[3] * opacityOf(box), outside);
        if (contrast(line, outside) > 1.15 && contrast(drawn, outside) > contrast(line, outside)) line = drawn;
        // 線は外側か内側のどちらかと 3:1 あれば形が見える(選んだ行の色の上の、地の色で塗ったチェックボックスなど)。
        const inside = pixel(x, rect.top + Math.max(4, parseFloat(getComputedStyle(box).borderTopWidth) + 2)) ?? outside;
        const value = Math.max(contrast(line, outside), contrast(line, inside));
        found.push({ kind: 'edge', where: nameOf(element), text: element.getAttribute('aria-label') ?? '', fg: hex(line), bg: hex(outside), ratio: Math.round(value * 100) / 100, required: 3, disabled: isDisabled(element) });
      }
    }
  };
  visit(root);
  return found;
}

// 基準に届かないもの(押せない部品は除く)を、場所と色でまとめる。
export function failuresOf(items) {
  const grouped = new Map();
  for (const item of items) {
    if (item.disabled || item.ratio >= item.required) continue;
    const key = `${item.kind} ${item.where} ${item.fg} ${item.bg}`;
    const entry = grouped.get(key);
    if (entry) entry.count += 1;
    else grouped.set(key, { ...item, count: 1 });
  }
  return [...grouped.values()].sort((x, y) => x.ratio - y.ratio);
}