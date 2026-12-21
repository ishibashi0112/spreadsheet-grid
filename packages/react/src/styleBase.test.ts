import postcss from 'postcss';
import { describe, expect, it } from 'vitest';
import stylesCss from './styles.css?raw';
import { buildBaseCss, classifyProperty, classifySelector } from '../../../scripts/style-base.mjs';

// 追加(見た目なしの CSS。2026-12-21、Headless の案 1): style.base.css(= ビルドで dist/style.css から作る)が
// 「表の面の見た目だけを外したもの」になっているかを、src/styles.css に同じ関数をかけて見張ります。
//   - トークン(--* / color-scheme)と骨組み(位置・大きさ・並び・はみ出し・操作)の宣言はすべて残る
//   - 印(選択・エディタ・エラー・フィルハンドルなど)・細部(面の中の公開しない小さな部品)・ポップアップの宣言はすべて残る
//   - 面の土台(セルと見出しの不透明な背景・文字色・セルの余白)は残る(重なる所で下が透けないように)
//   - 外れる宣言の一覧は __snapshots__/styleBase.removed.txt と同じ(styles.css を変えて外れる宣言が変わったら
//     `pnpm exec vp test -u src/styleBase` で書き直し、差分を見てから入れる。外れてほしくない宣言なら
//     scripts/style-base.mjs の分け方を直す)
type Decl = { context: string; prop: string; value: string };

/**
 * 宣言を「at 規則の条件 > セレクタ」付きで並べる(順番どおり)。セレクタが並ぶ規則は 1 つずつに開く
 * (style.base.css は種類の違うセレクタの並ぶ規則を分けるので、宣言の数ではなくセレクタごとに比べる)。
 */
function declarations(css: string): Decl[] {
  const out: Decl[] = [];
  postcss.parse(css).walkDecls((decl) => {
    const atRules: string[] = [];
    let selectors = [''];
    for (let node = decl.parent; node && node.type !== 'root'; node = node.parent) {
      if (node.type === 'rule' && selectors.length === 1 && selectors[0] === '') {
        selectors = (node as postcss.Rule).selectors.map((sel) => sel.replace(/\s+/g, ' ').trim());
      } else if (node.type === 'atrule') {
        atRules.unshift(`@${(node as postcss.AtRule).name} ${(node as postcss.AtRule).params} > `);
      }
    }
    for (const selector of selectors) {
      out.push({ context: atRules.join('') + selector, prop: decl.prop, value: decl.value.replace(/\s+/g, ' ') });
    }
  });
  return out;
}

const base = buildBaseCss(stylesCss);
const original = declarations(stylesCss);
const plain = declarations(base.css);

describe('style.base.css(見た目なしの CSS)', () => {
  it('トークンの宣言は同じ数・同じ値で残る', () => {
    const tokens = (list: Decl[]) =>
      list
        .filter((d) => classifyProperty(d.prop) === 'token')
        .map((d) => `${d.prop}: ${d.value}`)
        .sort();
    expect(tokens(plain)).toEqual(tokens(original));
    expect(tokens(original).length).toBeGreaterThan(200);
  });

  it('骨組みの宣言はすべて残る', () => {
    const structure = (list: Decl[]) =>
      list
        .filter((d) => classifyProperty(d.prop) === 'structure')
        .map((d) => `${d.prop}: ${d.value}`)
        .sort();
    expect(structure(plain)).toEqual(structure(original));
  });

  it('外れるのは表の面のセレクタの見た目のプロパティだけ', () => {
    for (const decl of base.removed) {
      expect(classifyProperty(decl.prop), `${decl.selector} { ${decl.prop} }`).toBe('look');
      for (const selector of postcss.rule({ selector: decl.selector }).selectors) {
        expect(classifySelector(selector), selector).not.toMatch(/^(popup|mark|detail)$/);
      }
    }
  });

  it('外れた宣言と残った宣言を足すと元の数になる(足した宣言は無い)', () => {
    // セレクタごとに数える。影と置き換えた宣言は値を書き換えて残すので、外れた一覧にも残った数にも入る。
    const count = (decls: readonly { selector: string; keptPart?: string | undefined }[], rewrittenOnly = false) =>
      decls
        .filter((d) => !rewrittenOnly || d.keptPart !== undefined)
        .reduce((sum, d) => sum + postcss.rule({ selector: d.selector }).selectors.length, 0);
    expect(plain.length + count(base.removed) - count(base.removed, true)).toBe(original.length);
  });

  it('面の土台(不透明な背景・文字色・セルの余白)は残る', () => {
    const has = (selector: string, prop: string, value: string) =>
      plain.some((d) => d.context === selector && d.prop === prop && d.value === value);
    expect(has('.ssg-root', 'background-color', 'var(--ssg-cell-bg)')).toBe(true);
    expect(has('.ssg-header-cell', 'background-color', 'var(--ssg-header-bg)')).toBe(true);
    expect(has('.ssg-header-cell', 'color', 'var(--ssg-header-text)')).toBe(true);
    expect(has('.ssg-body-cell', 'background-color', 'var(--ssg-cell-bg)')).toBe(true);
    expect(has('.ssg-body-cell', 'padding', '0 var(--ssg-cell-pad-x)')).toBe(true);
    expect(has('.ssg-total-cell', 'background-color', 'var(--ssg-total-row-bg)')).toBe(true);
    expect(has('.ssg-pinned-cell', 'background-color', 'var(--ssg-pinned-row-bg)')).toBe(true);
    // 固定の段のすき間を埋める影(線ではない)は残す
    expect(has('.ssg-header-row', 'box-shadow', '0 -2px 0 var(--ssg-header-bg)')).toBe(true);
    expect(has('.ssg-total-row', 'box-shadow', '0 2px 0 var(--ssg-total-row-bg)')).toBe(true);
    // 細い見出しのホバーで重ねる操作の下地は見出しのセルの色を受け継ぐ(フォーカスで出したときも別の色にしない)
    expect(has('.ssg-header-actions', 'background-color', 'inherit')).toBe(true);
    expect(plain.some((d) => d.context === '.ssg-header-actions:has(:focus-visible)' && d.prop === 'background-color')).toBe(false);
  });

  it('セレクタの分け方(代表)', () => {
    expect(classifySelector('.ssg-header-cell')).toBe('surface');
    expect(classifySelector('.ssg-bar-input-group')).toBe('face');
    expect(classifySelector('.ssg-header-filter-input')).toBe('face');
    expect(classifySelector('.ssg-selection-overlay')).toBe('mark');
    expect(classifySelector('.ssg-active-cell-overlay')).toBe('mark');
    expect(classifySelector('.ssg-body-cell--invalid')).toBe('mark');
    expect(classifySelector('.ssg-cell-editor')).toBe('mark');
    expect(classifySelector('.ssg-fill-handle')).toBe('mark');
    expect(classifySelector('.ssg-menu-panel')).toBe('popup');
    expect(classifySelector('.ssg-tooltip')).toBe('popup');
    expect(classifySelector('.ssg-filter-popover')).toBe('popup');
    expect(classifySelector('.ssg-select-editor-popover')).toBe('popup');
    expect(classifySelector('.ssg-header-grip')).toBe('detail');
    expect(classifySelector('.ssg-group-count')).toBe('detail');
    expect(classifySelector('.ssg-header-actions:has(:focus-visible)')).toBe('face');
  });

  it('外れる宣言の一覧が記録と同じ', async () => {
    const list = base.removed
      .map((d) => `${d.selector.replace(/\s+/g, ' ')} | ${d.prop}: ${d.value.replace(/\s+/g, ' ')}${d.keptPart ? ` (残す: ${d.keptPart})` : ''}`)
      .join('\n');
    await expect(list).toMatchFileSnapshot('./__snapshots__/styleBase.removed.txt');
  });
});