// 写して使うテンプレートの配り方の検査です: 英語版(react-en)が日本語版(react)と同じコードか、registry.json が全部のファイルを指しているか。
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import registry from '../../../registry.json';

const sources = import.meta.glob<string>(['./react/*', './react-en/*'], { query: '?raw', import: 'default', eager: true });
const namesIn = (folder: string) =>
  Object.keys(sources)
    .filter((path) => path.startsWith(`./${folder}/`))
    .map((path) => path.slice(folder.length + 3))
    .sort();
const JAPANESE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/;

/** 英語版だけにある所(表の文言を英語にする指定)と、書き分ける所をそろえます。 */
const alignEnglish = (code: string) =>
  code
    .replace("import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';\n", '')
    .replaceAll(/\n *localeText=\{localeTextEn\}/g, '')
    .replaceAll("'en-US'", "'ja-JP'");

/** 画面の言葉とコメントを除いた、コードの並び。日本語を含む文字列と、埋め込みのある文字列・JSX の文は、中身を比べません。 */
const tokensOf = (code: string): string[] => {
  const tokens: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node)) {
      return;
    }
    if (ts.isStringLiteralLike(node)) {
      tokens.push(node.text);
    } else if (ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node)) {
      tokens.push('`…`');
    } else if (node.getChildCount(source) === 0) {
      tokens.push(node.getText(source));
    }
    node.getChildren(source).filter((child) => !ts.isJSDoc(child)).forEach(visit);
  };
  const source = ts.createSourceFile('a.tsx', code, ts.ScriptTarget.ESNext, true, ts.ScriptKind.TSX);
  visit(source);
  return tokens;
};
const withoutCssComments = (code: string) => code.replaceAll(/\/\*.*?\*\//gs, '');

describe('テンプレートの英語版', () => {
  it('日本語版と同じファイルがある', () => {
    expect(namesIn('react').length).toBeGreaterThan(3);
    expect(namesIn('react-en')).toEqual(namesIn('react'));
  });

  it.each(namesIn('react'))('%s: 言葉のほかは日本語版と同じで、日本語が残っていない', (name) => {
    const [ja, en] = [sources[`./react/${name}`], sources[`./react-en/${name}`]];
    expect(en).not.toMatch(JAPANESE);
    if (name.endsWith('.css')) {
      expect(withoutCssComments(en)).toBe(withoutCssComments(ja));
      return;
    }
    const [jaTokens, enTokens] = [tokensOf(ja), tokensOf(alignEnglish(en))];
    expect(enTokens.map((token, index) => (JAPANESE.test(jaTokens[index] ?? '') ? jaTokens[index] : token))).toEqual(jaTokens);
  });
});

it.each([
  ['bom-screens', 'react'],
  ['bom-screens-en', 'react-en'],
])('registry.json の %s は、%s の全部のファイルを src/bom へ写す', (item, folder) => {
  const files = registry.items.find(({ name }) => name === item)?.files.map(({ path, target }) => `${path} → ${target}`);
  expect(files?.sort()).toEqual(namesIn(folder).map((name) => `packages/bom/templates/${folder}/${name} → ~/src/bom/${name}`));
});