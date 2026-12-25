import { describe, expect, it } from 'vitest';
import skill from '../skills/spreadsheet-grid/SKILL.md?raw';
import reference from '../API_REFERENCE.md?raw';
import packageJsonText from '../package.json?raw';
import { checkSkillTable, headingNames, parseHeadings, parseSkillTable } from '../../../scripts/skill-headings.mjs';
import { standardFeatures } from './features/standard';

// 追加(AI の入口): npm に同梱する Skill(skills/spreadsheet-grid/SKILL.md)が、公開 API とずれていないかを見張ります。
//   Skill は AI コーディングツールが読む手順書で、名前を 1 つ間違えると AI がそのまま無い prop を書きます。
//   - frontmatter が Agent Skills の仕様(name はディレクトリ名と同じ英小文字 + ハイフン、description は 1024 字まで)に沿う
//   - 本文の `名前` が API_REFERENCE.md に単語として出てくる(prop / メソッド / 型の改名を検出する)
//   - 本文に並べた standardFeatures の機能が、実際のプリセットの機能と同じ
//   - 「見出し」が API_REFERENCE.md の見出しにある(AI はこの名前で節を探す)
//   - 逆に、API_REFERENCE.md の見出しが早見表か載せない一覧(scripts/skill-headings.mjs)にある(機能の載せ忘れを検出する)
//   - パッケージのパスが exports か同梱ファイルにある
//   失敗したら Skill を直す(API_REFERENCE.md の見出しや名前を変えたときは Skill も合わせる)。
const SKILL_DIR = 'spreadsheet-grid';
const PACKAGE_NAME = '@ishibashi0112/spreadsheet-grid';

const packageJson = JSON.parse(packageJsonText) as { files: string[]; exports: Record<string, unknown> };

const frontmatterMatch = /^---\n([\s\S]*?)\n---\n/.exec(skill);
const frontmatter = frontmatterMatch?.[1] ?? '';
const body = frontmatterMatch ? skill.slice(frontmatterMatch[0].length) : skill;
const field = (name: string) => new RegExp(`^${name}: (.*)$`, 'm').exec(frontmatter)?.[1] ?? '';

// 本文の `…` のうち、API の名前に見えるもの(コードブロックの外)。
const proseWithoutCodeBlocks = body.replace(/```[\s\S]*?```/g, '');
const inlineCode = [...proseWithoutCodeBlocks.matchAll(/`([^`\n]+)`/g)].map((m) => m[1] ?? '');
const identifiers = [...new Set(inlineCode.filter((code) => /^[A-Za-z][A-Za-z0-9]*(<T>)?(\(\))?$/.test(code)))];

// API_REFERENCE.md に出てこないが Skill に書いてよい名前(React / ツールの名前)。
const NOT_IN_REFERENCE = new Set(['forwardRef', 'map', 'tsc']);

// 部分一致だと `ref` が `refreshServerSide` に当たるなどで改名を見逃すため、前後が英数字でない所に出てくるかで見ます。
const appearsAsWord = (text: string, name: string): boolean =>
  new RegExp(`(?<![A-Za-z0-9_])${name}(?![A-Za-z0-9_])`).test(text);

describe('同梱の Skill(skills/spreadsheet-grid/SKILL.md)', () => {
  it('frontmatter が Agent Skills の仕様に沿う', () => {
    expect(frontmatterMatch).not.toBeNull();
    const name = field('name');
    expect(name).toBe(SKILL_DIR);
    expect(name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(name.length).toBeLessThanOrEqual(64);
    const description = field('description');
    expect(description.length).toBeGreaterThan(0);
    expect(description.length).toBeLessThanOrEqual(1024);
    expect(description).toContain(PACKAGE_NAME);
  });

  it('本文は 500 行未満(AI が一度に読み込む)', () => {
    expect(body.split('\n').length).toBeLessThan(500);
  });

  it('npm に同梱される(package.json の files)', () => {
    expect(packageJson.files).toContain('skills');
    expect(packageJson.files).toContain('API_REFERENCE.md');
  });

  it('本文の API の名前が API_REFERENCE.md に出てくる', () => {
    expect(identifiers.length).toBeGreaterThan(20);
    const missing = identifiers
      .map((code) => code.replace(/<T>$/, '').replace(/\(\)$/, ''))
      .filter((name) => !NOT_IN_REFERENCE.has(name) && !appearsAsWord(reference, name));
    expect(missing).toEqual([]);
  });

  it('standardFeatures の中身が実際のプリセットと同じ', () => {
    const line = body.split('\n').find((text) => text.includes('`standardFeatures` は '));
    expect(line).toBeDefined();
    const listed = (line ?? '').slice((line ?? '').indexOf('`standardFeatures` は ') + '`standardFeatures` は '.length).split('。')[0] ?? '';
    const names = [...listed.matchAll(/`([^`]+)`/g)].map((m) => m[1] ?? '');
    expect([...names].sort()).toEqual(Object.keys(standardFeatures).sort());
  });

  it('早見表の「見出し」が API_REFERENCE.md の見出しにある', () => {
    expect(parseSkillTable(skill).length).toBeGreaterThan(15);
    expect(checkSkillTable(skill, reference).unknown).toEqual([]);
  });

  // 失敗したら: 出た見出しを早見表に足す。載せるまでもない見出しなら、理由を付けて scripts/skill-headings.mjs の一覧へ。
  it('API_REFERENCE.md の見出しが、早見表か載せない一覧にある', () => {
    expect(parseHeadings(reference).length).toBeGreaterThan(50);
    expect(checkSkillTable(skill, reference).missing).toEqual([]);
  });

  it('載せない一覧の見出しが API_REFERENCE.md にあり、早見表には無い', () => {
    const { stale, both } = checkSkillTable(skill, reference);
    expect(stale).toEqual([]);
    expect(both).toEqual([]);
  });

  it('見出しの名前は部分一致では比べない', () => {
    const table = (name: string) => `\n## 5. 表\n| a | b |\n| x | 「${name}」 |\n## 6. 次`;
    const text = '## 列のグループ(多段)(`columnGroups`)\n### 列\n```sh\n## コードの中\n```\n### 列のグループの幅';
    expect(headingNames('印刷(`print()` / `printShortcut`)')).toEqual(['印刷(`print()` / `printShortcut`)', '印刷']);
    expect(checkSkillTable(table('列のグループ'), text).missing).toEqual(['列', '列のグループの幅']);
    expect(checkSkillTable(table('列のグル'), text).unknown).toEqual(['列のグル']);
  });

  it('パッケージのパスが exports か同梱ファイルにある', () => {
    const paths = [...skill.matchAll(/(node_modules\/)?@ishibashi0112\/spreadsheet-grid(?![-\w])(\/[\w./-]*[\w])?/g)];
    expect(paths.length).toBeGreaterThan(5);
    for (const [, nodeModules, subpath] of paths) {
      if (nodeModules) {
        // node_modules 越しに読むファイルは files に入っていること。
        const file = (subpath ?? '').slice(1);
        expect(packageJson.files.some((entry) => file === entry || file.startsWith(`${entry}/`))).toBe(true);
      } else {
        expect(Object.keys(packageJson.exports)).toContain(subpath ? `.${subpath}` : '.');
      }
    }
  });
});