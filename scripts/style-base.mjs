// 追加(見た目なしの CSS。2026-12-21、Headless の案 1): style.css から「表の面の見た目」だけを外した
//   style.base.css を作ります。packages/react/scripts/emit-layer-css.mjs がビルドの後に dist/style.css から作り、
//   vitest(packages/react/src/styleBase.test.ts)が src/styles.css で同じ関数を確かめます。
//
//   宣言を次のように分け、「表の面」のセレクタの「見た目」のプロパティだけを外します。
//   - プロパティ: トークン(--* / color-scheme)/ 骨組み(位置・大きさ・並び・はみ出し・重なり・操作)/ 見た目(それ以外)
//   - セレクタ: ポップアップ(画面に浮かぶ部品。今の見た目のまま)/ 印(選択・アクティブセル・エディタの枠・エラー・
//     フィルハンドル・ドラッグの線・条件付き書式など、表の働きを見せるもの。今の見た目のまま)/
//     細部(面の中の公開しない小さな部品。今の見た目のまま)/
//     面の土台(セルと見出しの不透明な背景・文字色・左右の余白。値はトークン)/ 表の面(それ以外 = 外す)
//   並べ替えずに外すだけなので、残る宣言どうしの勝ち負け(カスケード)は style.css と同じです。
//   1 つの規則に種類の違うセレクタが並ぶときは、同じ場所で種類ごとの規則に分けてから外します。
import postcss from 'postcss';

// 骨組みのプロパティ(外すと表が壊れる・働きが変わるもの)。ここに無いプロパティは見た目として扱う。
//   余白(margin)は並び、opacity / visibility は隠す・使えない印、transition / animation は動き(`motion` で止める)、
//   forced-color-adjust はハイコントラスト、fill / stroke は描いたアイコンを文字色に合わせるため。
//   font-variant-numeric は数字の幅をそろえる(ページ送りの幅をページの番号で変えない = 1.15.0 の決まり。合計行の桁も)。
export const STRUCTURE_PROPERTY = new RegExp(
  '^(' +
    [
      'position|top|left|right|bottom|inset(-.*)?|display|float|clear|order|isolation|z-index',
      'flex(-.*)?|grid(-.*)?|align-.*|justify-.*|place-.*|gap|row-gap|column-gap|columns',
      'width|height|min-width|min-height|max-width|max-height|box-sizing|aspect-ratio',
      '(min-|max-)?(block|inline)-size',
      'margin(-.*)?',
      'overflow(-.*)?|overflow-anchor|overscroll-behavior(-.*)?|scroll-.*|scrollbar-gutter',
      'transform|translate|scale|rotate|transform-origin|will-change',
      'contain(-.*)?|content-visibility|container(-.*)?',
      'pointer-events|visibility|opacity|touch-action|cursor|user-select|-webkit-user-select|resize',
      'white-space|text-overflow|word-break|overflow-wrap|hyphens|tab-size|-webkit-line-clamp|line-clamp|-webkit-box-orient',
      'direction|unicode-bidi|writing-mode|table-layout',
      'content|clip|clip-path',
      'transition(-.*)?|animation(-.*)?',
      'forced-color-adjust|fill|stroke(-.*)?|font-variant-numeric',
    ].join('|') +
    ')$',
);

// この中の宣言はすべて残す at 規則(ハイコントラスト・タッチの的の大きさと iOS の拡大の防ぎ・動きを減らす設定)。
export const KEPT_MEDIA = /forced-colors|prefers-reduced-motion|pointer:\s*coarse/;

// ポップアップと表の上に浮かぶもの。見た目は今のまま残す(色はトークン。中身を描く口は別に足す)。
//   見出しのフィルター欄(.ssg-header-filter-*)は表の中なので、popover / menu を含まないものは外す。
export const POPUP_SELECTOR = new RegExp(
  [
    'popover|menu|tool-?panel|filter-(?!chip)|calendar|\\.ssg-dp-|date-editor|time-list|picker|chooser',
    'select-editor|multi-select-(editor|check|hint)|note-editor|advanced-filter|filter-manage',
    '\\.ssg-sort-|find-bar|tooltip|drag-ghost|token-probe|token-sync|\\.ssg-ask',
    // 表の上に浮かぶ知らせと道具: 印刷の確かめ・セルの近くの案内・自動調整の札・読み込みの失敗・スクロールの位置
    'print-confirm|grid-notice|autosize-pill|ssrm-error|scroll-hint|custom-scrollbar',
    // タッチ操作(touch)のつまみ・長押しのバー・シートと、表をずらす動き
    '\\.ssg-touch-|root--touch',
    // カード表示(view="cards")の編集画面(一覧のカードは下の「prop で入れた機能」)
    '\\.ssg-card-(form|picker|ask|field)',
  ].join('|'),
);

// 印(表の働きを見せるもの)と、prop で入れた機能の見た目。見た目は今のまま残す(色はトークン)。
export const MARK_SELECTOR = new RegExp(
  [
    // 選択・アクティブセル・コピー範囲・範囲の飾り・検索の当たり・フォーカスの枠(`:focus` / `:focus-visible` / `:focus-within`)
    'overlay|copy-range|range-decoration|find-mark|--selecting|header-cell--selected|has-active-cell|:focus',
    // 編集: エディタの枠・入力受け・エラー・メモ・未保存・保存の状態・行単位の編集・入力行
    'cell-editor|ime-input|--invalid|has-note|unsaved|save-(indicator|failed|status)|data-ssg-save|row-edit|body-row--new|row-header-cell--new|new-row-placeholder',
    // 変化と差分・読み込み
    'body-cell--changed|diff-original|body-row--(removed|added|change-target)|row-header-cell--(added|removed)|skeleton|refetch|body-row--enter|jump-flash',
    // ドラッグ・フィルハンドル・列の幅
    '\\.ssg-fill-|--filling|drop-indicator|col-drag|row-dragging|row-drag-handle|header-resize',
    // 並び・絞り込みの印、開閉、チェックボックス、行の選択
    'sort-indicator|header-sort|header-filtered-mark|header-label--filtered|filter-active|\\.ssg-filter-chip(?!-bar)|toggle|checkbox|body-row--checked',
    // 使えない・今のページの状態、ほかの印のための空き(見出しのフィルター欄の × の分)
    ':disabled|aria-current|has\\(>\\s*\\.ssg-header-filter-clear\\)',
    // prop で入れた機能: 行のホバー・十字のホバー・読み取り専用を薄く・木の当たらない親・カード表示の一覧とバー・条件付き書式とチップ・複数選択のチップ
    'row-hovered|hover-cross|dim-readonly|density-|tree-unmatched|cell-span|bar-diff|\\.ssg-card|root--cards|\\.ssg-cf-|--cf-|\\.ssg-chip|multi-select-chip',
    // 小さな道具: 見出しのアイコンボタン・下部バーの印つきの札・寄せ・折り返し
    'icon-btn|bar-chip|align-(center|right)|valign-top|autoheight-content|body-cell--wrap',
  ].join('|'),
);

// 細部(表の面の中の小さな部品のうち公開しないもの: 掴み手・件数・補足の文字・集計の区切り・欄のアイコン・ページ送りの
// 「…」など)。色はトークン(--ssg-glyph ほか)なので今の見た目のまま残し、使う人は公開のクラス(面)だけを書けば済むように
// する。中身を変えたいときはトークンで変える。
export const DETAIL_SELECTOR = new RegExp(
  [
    '-grip\\b|group-count|group-caption|total-caption|label-row-content--default::?before|detail-card-holder',
    'bar-aggregate|bar-input-(icon|clear)|filter-chip-bar-clear-all|header-filter-(chevron|operator-select)|pager-(gap|status)',
  ].join('|'),
);

// 印に見えて表の面のもの(そのものだけ)。見出しの操作を出すだけの規則(`:focus-visible` を含むがフォーカスの枠ではない)と、
// ページ送りのボタンのホバーの色(`:disabled` を含むが使えない印ではない)。
export const FACE_SELECTORS = new Set(['.ssg-header-actions:has(:focus-visible)', '.ssg-pager-button:hover:not(:disabled)']);

// 値を置き換えて残す宣言(`true` はそのままの値で残す)。キーはセレクタそのもの(並ぶときは `, ` でつなぐ)。
//   - 見出しの操作の下地は見出しのセルと同じ色に(セルの色を変えたときに細い見出しのホバーで別の色の箱が出ないように)、
//     狭い列の見出しのフィルター欄の × の下地は欄のセルと同じ色にする。
//   - 入力欄・ボタン・select(見出しのフィルター欄・ページ送りの表示件数)は、枠と背景を外すとブラウザの既定の枠と白い
//     背景に戻るので、透明の線と透明の背景にする。線を透明で残すので、条件が掛かっている欄の枠・フォーカス・読めない式の
//     印(枠の色)はそのまま見える。見出しのフィルター欄はフォーカスの印(内側の影)を残すので、ブラウザのフォーカスの枠を
//     消す `outline: none` も残す(二重の枠にしない)。欄の中の余白は文字をセルの文字にそろえるため残す。
//   - 見出しのフィルター欄の文字の大きさ(12px)も残す。欄の段の高さと狭い列の条件のボタンはこの大きさで収まるように作って
//     あり、外すとページの文字の大きさを継いで、英語の「Contains」などが 160px の列で切れる(2026-12-21 のハーネス)。
const CONTROL_RESET = { border: '1px solid transparent', 'background-color': 'transparent' };
export const REWRITES = new Map([
  ['.ssg-header-actions', { 'background-color': 'inherit' }],
  ['.ssg-header-filter-clear', { 'background-color': 'inherit' }],
  ['.ssg-header-filter-input, .ssg-header-filter-summary, .ssg-header-filter-operator', { ...CONTROL_RESET, outline: true, 'font-size': true }],
  ['.ssg-header-filter-input', { padding: true }],
  ['.ssg-header-filter-summary', { padding: true }],
  ['.ssg-header-filter-operator', { padding: true }],
  ['.ssg-pager-size-select', CONTROL_RESET],
  // 全体の絞り込みの欄も枠を透明の線と中の余白で残し、フォーカスの印(枠の色)を見せる。中の入力欄はブラウザの枠を出さない。
  ['.ssg-bar-input-group', { border: '1px solid transparent', padding: true }],
  ['.ssg-bar-input', { outline: true }],
]);

// 面の土台のセレクタ(そのものだけ)と、残すプロパティ。重なって動く所(固定の見出し・行番号・合計行・固定行・
// 固定したラベル行・見出しのアイコンの下地)を不透明にし、文字どうしがくっつかない左右の余白を残す。
// 値はどれもトークン(--ssg-cell-bg / --ssg-header-bg / --ssg-cell-pad-x ほか)。
//   box-shadow は「すき間を埋めるだけの影」(0 ±2px 0 var(--ssg-*-bg))の分だけを残す。
export const SURFACE_SELECTORS = new Set([
  '.ssg-root',
  '.ssg-shell',
  '.ssg-header-row',
  '.ssg-header-cell',
  '.ssg-corner-cell',
  '.ssg-row-header-cell',
  '.ssg-body-cell',
  '.ssg-col-group-block',
  '.ssg-col-group-cell',
  '.ssg-header-filter-row',
  '.ssg-header-filter-cell',
  '.ssg-header-actions',
  '.ssg-total-row',
  '.ssg-total-cell',
  '.ssg-total-row-header',
  '.ssg-pinned-cell',
  '.ssg-pinned-row-header',
  '.ssg-pinned-rows--bottom',
  '.ssg-label-row',
  '.ssg-label-row-content',
  '.ssg-row-header-cell--label',
  '.ssg-group-cell',
  '.ssg-detail-band',
  '.ssg-detail-card',
]);
export const SURFACE_PROPERTY = /^(background|background-color|color|padding(-.*)?)$/;
const GAP_COVER_SHADOW = /^0 -?2px 0 var\(--ssg-[a-z-]+-bg\)$/;

// 打ち消しの値(ブラウザの既定の飾りを消す宣言)。見た目を足すのではなく消すので、表の面でも残す。
//   outline は残さない(フォーカスの印を消すことになるため。表の面のフォーカスの見た目を外すと、ブラウザの既定の枠が出る)。
// 透明は minify 後の `#0000` / `#0000`(4 桁)と `background: none` の `0 0` も同じに扱います(dist を作るときと
// テストで src を読むときの結果をそろえるため)。
const TRANSPARENT = 'transparent|#0000|#00000000';
const RESET_VALUE = new RegExp(`^(none|0|0px|0 0|${TRANSPARENT}|inherit|initial|unset|normal|(0|1px) solid (${TRANSPARENT}))$`, 'i');
// 余白がトークンだけで決まる宣言(下部バー・チップのバー・ページ送りの帯の `var(--ssg-bar-pad-y) var(--ssg-bar-pad-x)`)は、
// 表の面でも残す(変えるときはトークンで変える。外すとバーの文字が枠に貼り付く)。
const TOKEN_SPACING = /^((0|var\(--ssg-[a-z0-9-]+\))\s*){1,4}$/;
// 文字の色がトークンだけで決まる宣言(見出しの文字・全体の絞り込みの欄の文字とカーソル・欄の placeholder ほか)は、
// 表の面でも残す(色はトークンで変える約束。入力欄と select はブラウザの既定では親の色を継がず、Tailwind の
// preflight の下では親の色を継ぐので、外すとダークで打った文字が背景に溶ける。2026-12-21 の実アプリの点検)。
const TEXT_COLOR_PROPERTY = /^(color|caret-color|-webkit-text-fill-color)$/;
const TOKEN_COLOR = /^var\(--ssg-[a-z0-9-]+\)$/;
const RESET_PROPERTY = /^(border(-(top|right|bottom|left|width|style|color))?|background(-color|-image)?|padding(-.*)?|box-shadow|text-decoration|font|font-(family|size|weight|style)|line-height|color|appearance|-webkit-appearance|border-radius)$/;

/** @param {string} selector */
export function classifySelector(selector) {
  const sel = selector.trim();
  if (POPUP_SELECTOR.test(sel) && !(/header-filter/.test(sel) && !/popover|menu/.test(sel))) return 'popup';
  if (FACE_SELECTORS.has(sel)) return 'face';
  if (MARK_SELECTOR.test(sel)) return 'mark';
  if (DETAIL_SELECTOR.test(sel)) return 'detail';
  if (SURFACE_SELECTORS.has(sel)) return 'surface';
  return 'face';
}

/** @param {string} property */
export function classifyProperty(property) {
  const prop = property.toLowerCase();
  if (prop.startsWith('--') || prop === 'color-scheme') return 'token';
  return STRUCTURE_PROPERTY.test(prop) ? 'structure' : 'look';
}

/** 宣言を残すか。 */
function keeps(selectorKind, prop, value) {
  const propKind = classifyProperty(prop);
  if (propKind !== 'look') return true;
  if (selectorKind === 'popup' || selectorKind === 'mark' || selectorKind === 'detail') return true;
  const p = prop.toLowerCase();
  if (RESET_PROPERTY.test(p) && RESET_VALUE.test(value.trim())) return true;
  if (/^padding(-.*)?$/.test(p) && TOKEN_SPACING.test(value.trim())) return true;
  if (TEXT_COLOR_PROPERTY.test(p) && TOKEN_COLOR.test(value.trim())) return true;
  if (selectorKind === 'surface') return SURFACE_PROPERTY.test(p);
  return false;
}

/** box-shadow の値をトップレベルのカンマで分ける。 */
function splitShadows(value) {
  const parts = [];
  let depth = 0;
  let cur = '';
  for (const ch of value) {
    if (ch === '(') depth += 1;
    else if (ch === ')') depth -= 1;
    if (ch === ',' && depth === 0) {
      parts.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts.map((p) => p.replace(/\s+/g, ' '));
}

const inAtRule = (node, test) => {
  for (let p = node.parent; p; p = p.parent) {
    if (p.type === 'atrule' && test(p)) return true;
  }
  return false;
};
const inKeyframes = (node) => inAtRule(node, (a) => /keyframes$/i.test(a.name));
const inKeptMedia = (node) => inAtRule(node, (a) => a.name.toLowerCase() === 'media' && KEPT_MEDIA.test(a.params));

/**
 * style.css から style.base.css を作る。
 * @param {string} css
 * @returns {{ css: string, removed: { selector: string, prop: string, value: string, keptPart?: string }[], kept: number }}
 */
export function buildBaseCss(css) {
  const root = postcss.parse(css);
  // 1) 種類の違うセレクタが並ぶ規則を、同じ場所で種類ごとに分ける(順番は保つ)
  /** @type {WeakMap<import('postcss').Rule, string>} */
  const kindOf = new WeakMap();
  root.walkRules((rule) => {
    if (inKeyframes(rule)) return;
    const groups = new Map();
    for (const s of rule.selectors) {
      const k = classifySelector(s);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(s);
    }
    if (groups.size <= 1) {
      kindOf.set(rule, [...groups.keys()][0] ?? 'face');
      return;
    }
    let prev = rule;
    for (const [k, sels] of groups) {
      const r = rule.clone({ selectors: sels });
      kindOf.set(r, k);
      prev.after(r);
      prev = r;
    }
    rule.remove();
  });
  // 2) 表の面の見た目の宣言を外す
  const removed = [];
  let kept = 0;
  root.walkDecls((decl) => {
    const parent = decl.parent;
    if (!parent || parent.type !== 'rule' || inKeyframes(parent) || inKeptMedia(parent)) {
      kept += 1;
      return;
    }
    const kind = kindOf.get(/** @type {import('postcss').Rule} */ (parent)) ?? 'face';
    // 置き換える宣言(同じ値と打ち消しの値はそのまま残す)
    const rewrite = REWRITES.get(parent.selectors.join(', '))?.[decl.prop.toLowerCase()];
    if (rewrite !== undefined) {
      const value = decl.value.trim();
      if (rewrite !== true && value !== rewrite && !RESET_VALUE.test(value)) {
        removed.push({ selector: parent.selector, prop: decl.prop, value: decl.value, keptPart: rewrite });
        decl.value = rewrite;
      }
      kept += 1;
      return;
    }
    if (keeps(kind, decl.prop, decl.value)) {
      kept += 1;
      return;
    }
    // 面の土台の影は、すき間を埋める分だけを残す(線の分は外す)
    if (kind === 'surface' && decl.prop.toLowerCase() === 'box-shadow') {
      const parts = splitShadows(decl.value);
      const covers = parts.filter((v) => GAP_COVER_SHADOW.test(v));
      if (covers.length === parts.length) {
        kept += 1;
        return;
      }
      if (covers.length > 0) {
        removed.push({ selector: parent.selector, prop: decl.prop, value: decl.value, keptPart: covers.join(', ') });
        decl.value = covers.join(', ');
        kept += 1;
        return;
      }
    }
    removed.push({ selector: parent.selector, prop: decl.prop, value: decl.value });
    decl.remove();
  });
  // 3) 空になった規則・at 規則を片付ける
  let changed = true;
  while (changed) {
    changed = false;
    root.walk((node) => {
      if ((node.type === 'rule' || node.type === 'atrule') && node.nodes && node.nodes.every((n) => n.type === 'comment')) {
        node.remove();
        changed = true;
      }
    });
  }
  return { css: root.toString(), removed, kept };
}