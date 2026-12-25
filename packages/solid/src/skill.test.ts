// 追加(1.3.0 の段 2-10 / R4-5): npm に同梱する Skill(skills/spreadsheet-grid-solid/SKILL.md)と API_REFERENCE.md が、公開 API と
//   ずれていないかを見張ります(React 版の skill.test.ts と同じ検査)。API_REFERENCE.md は React 版のものを build:lib で写す
//   (scripts/emit-docs.mjs)ので、ここでは React 版の正本と比べます。
//   - frontmatter が Agent Skills の仕様(name はディレクトリ名と同じ英小文字 + ハイフン、description は 1024 字まで)に沿う
//   - 本文の `名前` が API_REFERENCE.md に単語として出てくる(prop / メソッド / 型の改名を検出する)
//   - 「見出し」が API_REFERENCE.md の見出しにある(AI はこの名前で節を探す)
//   - 逆に、API_REFERENCE.md の見出しが早見表か載せない一覧(scripts/skill-headings.mjs)にある(機能の載せ忘れを検出する)
//   - パッケージのパスが exports か同梱ファイルにある / 同梱の設定(files と build:lib)
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkSkillTable, parseHeadings, parseSkillTable } from '../../../scripts/skill-headings.mjs';
import * as entry from './index';
// 追加(後から読む入口 段 8): `/lazy` の preloadGridFeatures も Skill に書くので、その入口も見ます。
import * as lazyEntry from './lazy';

const PACKAGE_DIR = resolve(import.meta.dirname, '..');
const SKILL_DIR = 'spreadsheet-grid-solid';
const PACKAGE_NAME = '@ishibashi0112/spreadsheet-grid-solid';

const skill = readFileSync(resolve(PACKAGE_DIR, `skills/${SKILL_DIR}/SKILL.md`), 'utf8');
const reference = readFileSync(resolve(PACKAGE_DIR, '../react/API_REFERENCE.md'), 'utf8');
const packageJson = JSON.parse(readFileSync(resolve(PACKAGE_DIR, 'package.json'), 'utf8')) as {
  files: string[];
  exports: Record<string, unknown>;
  scripts: Record<string, string>;
};

const frontmatterMatch = /^---\n([\s\S]*?)\n---\n/.exec(skill);
const frontmatter = frontmatterMatch?.[1] ?? '';
const body = frontmatterMatch ? skill.slice(frontmatterMatch[0].length) : skill;
const field = (name: string) => new RegExp(`^${name}: (.*)$`, 'm').exec(frontmatter)?.[1] ?? '';

const proseWithoutCodeBlocks = body.replace(/```[\s\S]*?```/g, '');
const inlineCode = [...proseWithoutCodeBlocks.matchAll(/`([^`\n]+)`/g)].map((m) => m[1] ?? '');
const identifiers = [...new Set(inlineCode.filter((code) => /^[A-Za-z][A-Za-z0-9]*(<T>)?(\(\))?$/.test(code)))];

// API_REFERENCE.md に出てこないが Skill に書いてよい名前(Solid / ツールの名前)。
// createGridAsk は Solid 版の /ai の名前(React 版の useGridAsk。段 3-1)。
const NOT_IN_REFERENCE = new Set(['useState', 'useRef', 'createStore', 'createSignal', 'untrack', 'map', 'tsc', 'current', 'renderToString', 'hydrate', 'createGridAsk']);

const appearsAsWord = (text: string, name: string): boolean =>
  new RegExp(`(?<![A-Za-z0-9_])${name}(?![A-Za-z0-9_])`).test(text);

describe('同梱の Skill(skills/spreadsheet-grid-solid/SKILL.md)', () => {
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

  it('npm に同梱される(files と、API_REFERENCE.md を作る build:lib)', () => {
    expect(packageJson.files).toContain('skills');
    expect(packageJson.files).toContain('API_REFERENCE.md');
    expect(packageJson.scripts['build:lib']).toContain('node scripts/emit-docs.mjs');
  });

  it('本文の API の名前が API_REFERENCE.md に出てくる', () => {
    expect(identifiers.length).toBeGreaterThan(20);
    const missing = identifiers
      .map((code) => code.replace(/<T>$/, '').replace(/\(\)$/, ''))
      .filter((name) => !NOT_IN_REFERENCE.has(name) && !appearsAsWord(reference, name));
    expect(missing).toEqual([]);
  });

  it('本文の部品の名前(〜Feature / standardFeatures / createSpreadsheetGrid)が Solid 版の入口にある', () => {
    const words = inlineCode.flatMap((code) => [...code.matchAll(/(?<![A-Za-z0-9_])([a-z][A-Za-z]*Features?|createSpreadsheetGrid)(?![A-Za-z0-9_])/g)].map((m) => m[1] ?? ''));
    const names = [...new Set(words)];
    expect(names).toEqual(expect.arrayContaining(['createSpreadsheetGrid', 'standardFeatures', 'serverSideFeature']));
    expect(names.filter((name) => !(name in entry) && !(name in lazyEntry))).toEqual([]);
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

  // 追加(1.3.0 の別視点のレビュー): Skill が名前を出す README の見出し / 項目が README にある(README の見出しの改名を検出する)。
  it('Skill が名前を出す README の見出しと項目が README にある', () => {
    const readme = readFileSync(resolve(PACKAGE_DIR, 'README.md'), 'utf8');
    const named = [...body.matchAll(/README(?:\.md)?`? ?の((?:「[^」]+」)+)/g)].flatMap((m) => [...(m[1] ?? '').matchAll(/「([^」]+)」/g)].map((n) => n[1] ?? ''));
    expect(named).toEqual(expect.arrayContaining(['Differences from the React version', 'Solid-specific notes', 'SSR']));
    const headings = readme.split('\n').filter((line) => /^#{2,3} /.test(line)).map((line) => line.replace(/^#+ /, ''));
    const items = [...readme.matchAll(/^- \*\*([^*]+?)[.。]\*\*/gm)].map((m) => m[1] ?? '');
    expect(named.filter((name) => !headings.includes(name) && !items.includes(name))).toEqual([]);
    for (const name of ['React 版との違い', 'Solid で気をつけること']) {
      expect(headings).toContain(name);
    }
  });

  it('パッケージのパスが exports か同梱ファイルにある', () => {
    const paths = [...skill.matchAll(/(node_modules\/)?@ishibashi0112\/spreadsheet-grid-solid(?![-\w])(\/[\w./-]*[\w])?/g)];
    expect(paths.length).toBeGreaterThan(5);
    for (const [, nodeModules, subpath] of paths) {
      if (nodeModules) {
        const file = (subpath ?? '').slice(1);
        // README.md は npm がいつも同梱する。
        expect(file === 'README.md' || packageJson.files.some((entry) => file === entry || file.startsWith(`${entry}/`))).toBe(true);
      } else {
        expect(Object.keys(packageJson.exports)).toContain(subpath ? `.${subpath}` : '.');
      }
    }
  });
});