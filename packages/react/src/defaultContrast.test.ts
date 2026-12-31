import { describe, expect, it } from 'vitest';
import stylesCss from './styles.css?raw';

// 追加(アクセシビリティ): 既定の色トークン(ライト / ダーク)の組み合わせが WCAG 2.2 の AA の濃さに届いているかを見張ります。
//   - 文字 4.5:1(1.4.3)、操作に要る印と枠 3:1(1.4.11)
//   - 色の値を変えたときに、実ブラウザのハーネス(audit/harness/t-contrast.mjs。117 の画面を実測)を回す前に気づくためのもの。
//     重なった面(選択範囲 + 差分など)はここでは見ません。
type Rgba = [number, number, number, number];

const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const tokensOf = (selectorStart: string) => {
  const css = stripComments(stylesCss);
  const start = css.indexOf(selectorStart);
  if (start < 0) throw new Error(`トークン定義が見つかりません: ${selectorStart}`);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  return new Map([...body.matchAll(/(--ssg-[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()] as const));
};
const light = tokensOf(':where(.ssg-root, .ssg-popover');
const dark = new Map([...light, ...tokensOf(':where(.ssg-theme-dark')]);

const parse = (value: string): Rgba => {
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)).concat(1) as Rgba;
  const rgba = /^rgba?\(([^)]+)\)$/.exec(value);
  if (rgba) {
    const [r, g, b, a = 1] = rgba[1].split(',').map(Number);
    return [r, g, b, a];
  }
  throw new Error(`色として読めません: ${value}`);
};
const colorOf = (tokens: Map<string, string>, name: string): Rgba => {
  const value = tokens.get(name);
  if (value === undefined) throw new Error(`トークンがありません: ${name}`);
  const ref = /^var\((--ssg-[\w-]+)\)$/.exec(value);
  return ref ? colorOf(tokens, ref[1]) : parse(value);
};
const over = (top: Rgba, base: Rgba): Rgba => [0, 1, 2].map((i) => top[i] * top[3] + base[i] * (1 - top[3])).concat(1) as Rgba;
const luminance = (color: Rgba) => {
  const [r, g, b] = color.slice(0, 3).map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Rgba, b: Rgba) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const CELL_FACES = ['cell-bg', 'row-hover-bg', 'readonly-bg', 'readonly-hover-bg', 'select-bg', 'row-selected-bg'];
const BAND_FACES = ['header-bg', 'group-row-bg', 'group-row-hover-bg', 'total-row-bg', 'pinned-row-bg'];
const PANEL_FACES = ['panel-bg', 'panel-hover-bg', 'panel-hover-bg-subtle'];

// 文字(4.5:1): [文字のトークン, 下の面のトークン]
const TEXT: [string, string[]][] = [
  ['cell-text', CELL_FACES],
  ['readonly-text', CELL_FACES],
  ['header-text', ['header-bg', 'header-hover-bg', 'select-bg', 'select-bg-hover']],
  ['label-row-text', ['label-row-bg']],
  ['glyph', ['cell-bg', ...BAND_FACES]],
  ['accent-strong', ['cell-bg', 'header-bg', 'icon-active-bg', 'icon-active-bg-hover', 'panel-accent-bg']],
  ['panel-text-strong', PANEL_FACES],
  ['panel-text', PANEL_FACES],
  ['panel-text-sub', [...PANEL_FACES, 'panel-accent-bg']],
  ['panel-text-muted', [...PANEL_FACES, 'panel-accent-bg', 'seg-track-bg']],
  ['panel-text-faint', PANEL_FACES],
  ['panel-accent-contrast', ['panel-accent']],
  ['danger', ['panel-bg', 'panel-hover-bg', 'danger-bg']],
  ['invalid', ['cell-bg']],
  ['invalid-contrast', ['invalid']],
  ['save-ok-contrast', ['save-ok']],
  ['tooltip-text', ['tooltip-bg']],
  ['ghost-text', ['ghost-bg']],
  ['cell-text', ['find-mark-bg', 'find-mark-current-bg']],
  ...(['neutral', 'info', 'good', 'warning', 'critical'].map((tone) => [`cf-${tone}`, [`cf-${tone}-bg`]]) as [string, string[]][]),
];
// 操作に要る印と枠(3:1)
const MARK: [string, string[]][] = [
  ['accent', [...CELL_FACES, 'header-bg']],
  ['panel-accent', PANEL_FACES],
  ['checkbox-border', CELL_FACES],
  ['checkbox-checked-mark', ['checkbox-checked-bg']],
  ['input-border', ['cell-bg', 'header-bg', 'panel-bg', 'panel-hover-bg']],
  ['glyph-faint', ['cell-bg', 'header-bg', 'row-hover-bg']],
  ['note-indicator', CELL_FACES],
  ['unsaved-indicator', CELL_FACES],
];

describe.each([
  ['ライト', light],
  ['ダーク', dark],
] as const)('既定の色の濃さ(%s)', (_name, tokens) => {
  const base = colorOf(tokens, '--ssg-cell-bg');
  const check = (pairs: [string, string[]][], required: number) =>
    pairs.flatMap(([fg, faces]) =>
      faces.flatMap((face) => {
        const below = over(colorOf(tokens, `--ssg-${face}`), base);
        const ratio = contrast(over(colorOf(tokens, `--ssg-${fg}`), below), below);
        return ratio >= required ? [] : [`${fg} / ${face} = ${ratio.toFixed(2)}`];
      }),
    );
  it('文字は 4.5:1 以上', () => {
    expect(check(TEXT, 4.5)).toEqual([]);
  });
  it('操作に要る印と枠は 3:1 以上', () => {
    expect(check(MARK, 3)).toEqual([]);
  });
});