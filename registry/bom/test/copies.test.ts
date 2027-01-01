// 写して使う見本の配り方の検査です: 英語版(en)が日本語版(ja)と同じコードか、registry.json が全部のファイルを指しているか。
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import registry from '../../../registry.json';

const sources = import.meta.glob<string>(['../ja/**/*', '../en/**/*'], { query: '?raw', import: 'default', eager: true });
const namesIn = (folder: string) =>
  Object.keys(sources)
    .filter((path) => path.startsWith(`../${folder}/`))
    .map((path) => path.slice(folder.length + 4))
    .sort();
const JAPANESE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/;

/** 英語版だけにある所(表の文言を英語にする指定)と、書き分ける所をそろえます。 */
const alignEnglish = (code: string) =>
  code
    .replace("import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';\n", '')
    .replaceAll(/\n *localeText=\{localeTextEn\}/g, '')
    .replaceAll("'en-US'", "'ja-JP'");
/** 知らせの文(calc/issues.ts)は、言葉の順番で埋め込みの順番も変わるので、中身を比べません(種類の書き忘れは型が、文は issues.test.ts が見ます)。 */
const withoutIssueTexts = (code: string) => code.replace(/const first = [\s\S]*?\n};\n/, '');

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

describe('英語版', () => {
  it('日本語版と同じファイルがある', () => {
    expect(namesIn('ja').length).toBeGreaterThan(20);
    expect(namesIn('en')).toEqual(namesIn('ja'));
  });

  it.each(namesIn('ja'))('%s: 言葉のほかは日本語版と同じで、日本語が残っていない', (name) => {
    const [ja, en] = [sources[`../ja/${name}`], sources[`../en/${name}`]].map(withoutIssueTexts);
    // 長音の「ー」は、全角のハイフンとして書かれた品番をそろえるためのもので、言葉ではありません。
    expect(sources[`../en/${name}`].replaceAll('ー', '')).not.toMatch(JAPANESE);
    if (name.endsWith('.css')) {
      expect(withoutCssComments(en)).toBe(withoutCssComments(ja));
      return;
    }
    const [jaTokens, enTokens] = [tokensOf(ja), tokensOf(alignEnglish(en))];
    expect(enTokens.map((token, index) => (JAPANESE.test(jaTokens[index] ?? '') ? jaTokens[index] : token))).toEqual(jaTokens);
  });
});

it.each([
  ['bom', 'ja', ''],
  ['bom-en', 'en', ''],
  ['bom-calc', 'ja', 'calc/'],
  ['bom-calc-en', 'en', 'calc/'],
])('registry.json の %s は、%s/%s の全部のファイルを src/bom へ写す', (item, folder, from) => {
  const files = registry.items.find(({ name }) => name === item)?.files.map(({ path, target }) => `${path} → ${target}`);
  expect(files?.sort()).toEqual(namesIn(folder).filter((name) => name.startsWith(from)).map((name) => `registry/bom/${folder}/${name} → ~/src/bom/${name}`).sort());
});