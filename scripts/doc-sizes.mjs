// 追加(2026-12-29): 文書(サイト・README・API リファレンス・Skill)に書いた大きさ(KB)を、測った値に合わせておきます。
//   大きさは機能を足すたびに変わるのに、同じ数字が 30 以上のファイルにあり、直し忘れても誰も気づけなかった(/lite の表の
//   「フィルター +17.3KB」は実際には +20.1KB、Solid 版の npm に同梱する文書は 1.9.0 の頃の数字のままだった)。
//   - 正本は website/lib/grid-sizes.json(サイトの部品と packages/solid/scripts/emit-docs.mjs も読む)。
//   - `pnpm run size:check` が 2 つを見ます: (1) 正本の値と、今の dist を測った値のずれ(TOLERANCE)、(2) 文書の大きさの数字が、
//     正本の値か、下の OTHER_SIZES(ほかの表・バンドラーごとの値など、ここでは測れないもの)にあること。
//   - ずれたら `pnpm run size:docs`(= measure-size.mjs --update-docs → docs:api)が、正本と文書の数字をまとめて書き直します。
//   測り方は measure-size.mjs の measure()(esbuild)で、呼ぶ側から渡します。
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const DOC_SIZES_PATH = 'website/lib/grid-sizes.json';
const REACT = './packages/react/dist/';
const SOLID = './packages/solid/dist/';

// 正本の値と測った値のずれを、ここまでは許します(KB)。小さな修正のたびに文書を直さなくて済むように、約を付けた数字として
//   困らない幅にします。機能ごとの値は、大きい方(1KB か 1 割)です。
const TOLERANCE = { total: 2, feature: 1, featureRatio: 0.1 };

// 機能ごとの大きさ(API リファレンスの /lite の表)で、上に載せて測る前提の機能。
const FEATURE_NEEDS = {
  headerFilters: ['filtering'],
  standardContextMenu: ['contextMenu'],
  findReplace: ['find'],
  diffView: ['changeTracking'],
  advancedFilter: ['filtering', 'toolPanel'],
  touch: ['contextMenu', 'standardContextMenu'],
};
const FEATURE_TABLE = 'packages/react/API_REFERENCE.md';
const FEATURE_TABLES = [FEATURE_TABLE, 'packages/react/API_REFERENCE.en.md'];
// | `filtering` | `filteringFeature` | 中身 | +20.1KB(+ 遅延 11.4KB) |
const FEATURE_ROW = /^\| `(\w+)` \| `(\w+Feature)` \|.*\| (\+[^|]*) \|$/;

// 大きさの数字を見る文書(サイトの API リファレンスは生成物、migrate-2 は前の版の話なので見ない)。
const DOC_PATHSPECS = [
  'README.md',
  'packages/*/README.md',
  ...FEATURE_TABLES,
  'packages/*/skills/**/*.md',
  'website/content/docs/**/*.mdx',
  ':!website/content/docs/api/**',
  ':!website/content/docs/migrate-2*',
];

// ここでは測れない大きさ。書き直すときは手で直します(値を変えたら、この一覧も直す)。
const OTHER_SIZES = [
  {
    what: 'バンドラーごとの値(Vite 8 / webpack 5 / Next.js 16 の Turbopack。2027-01-01 に手で計測。順に 全部入り → /lazy、裏で読む分も含めた合計)',
    files: /guides\/(?:lazy|lite)\.|API_REFERENCE/,
    values: [309, 153, 234, 317, 155, 243, 333, 162, 256],
  },
  {
    what: 'ほかの表(docs/audits/2026-12-27-size-compare/measure.mjs。pick-features.tsx の OTHERS と同じ値)',
    files: /guides\/lite\./,
    values: [240, 135, 339, 301, 377, 235, 693, 249, 822, 29],
  },
  { what: 'BudouX と hucre(紹介しているライブラリの大きさ)', files: /API_REFERENCE/, values: [15, 14] },
  { what: '保存する状態の大きさ(JS ではない)', files: /guides\/tree-data\./, values: [80] },
];

const read = (path) => readFileSync(`${ROOT}${path}`, 'utf8');
const readDocSizes = () => JSON.parse(read(DOC_SIZES_PATH));
const round1 = (value) => Math.round(value * 10) / 10;
const listDocs = () =>
  execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '--', ...DOC_PATHSPECS], { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    .filter((path) => path !== '');

const readFeatureRows = (path) =>
  read(path)
    .split('\n')
    .flatMap((line, index) => {
      const match = FEATURE_ROW.exec(line);
      return match ? [{ line: index + 1, key: match[1], part: match[2], cell: match[3] }] : [];
    });

const liteCode = (entry, parts, standard = false) => {
  const names = [...(standard ? ['standardFeatures'] : []), ...parts.map((part) => `${part}Feature`)];
  const features = [...(standard ? ['...standardFeatures'] : []), ...parts.map((part) => `${part}: ${part}Feature`)];
  return `import { ${['createSpreadsheetGrid', ...names].join(', ')} } from '${entry}'; export const Grid = createSpreadsheetGrid({ features: { ${features.join(', ')} } });`;
};

// 文書に書く値をすべて測ります。rows は measure-size.mjs が測り終えた構成(name → 大きさ)です。
export async function measureDocSizes(measure, rows) {
  const initialOf = (name) => rows.find(({ config }) => config.name === name).size.initialGzipKB;
  const run = (name, code, extra = {}) => measure({ name: `doc-${name}`, source: 'dist', code, ...extra });
  // 書かなくても効く機能(/lazy が、表を出した後に裏で読むもの)。列の並べ替えは onColumnsChange を渡した表だけなので、渡した形で数える。
  const { resolveNeededLazyFeatures } = await import(new URL('../packages/core/dist/logic/lazyFeatures.js', import.meta.url));
  const defaultFeatures = resolveNeededLazyFeatures({ columns: [], onColumnsChange: () => {} });
  const lazyWithDefaults = (entry) => ({ alsoLoad: defaultFeatures, code: `export { SpreadsheetGrid } from '${entry}lazy.js';` });

  const keys = readFeatureRows(FEATURE_TABLE).map((row) => row.key);
  const entry = `${REACT}lite.js`;
  const featurePairs = keys.map(async (key) => {
    const needs = FEATURE_NEEDS[key] ?? [];
    const [base, added] = await Promise.all([
      run(`${key}-base`, liteCode(entry, needs)),
      run(key, liteCode(entry, [...needs, key])),
    ]);
    const later = added.lazyGzipKB - base.lazyGzipKB;
    return [key, { initial: added.initialGzipKB - base.initialGzipKB, ...(later > 0.1 ? { later } : {}) }];
  });
  const [standardServerSide, mixed, aiBoth, reactLazyAll, solidLazyAll, solidLater, printBase, printShared, features] = await Promise.all([
    run('standard-server-side', liteCode(entry, ['serverSide'], true)),
    run('mixed', `export { SpreadsheetGrid } from '${REACT}index.js'; ${liteCode(entry, [], true)}`),
    run('ai-both', `export { GridAskBar, useGridAgentTools, registerGridAgentTools } from '${REACT}ai.js';`),
    run('lazy-all', lazyWithDefaults(REACT).code, lazyWithDefaults(REACT)),
    run('solid-lazy-all', lazyWithDefaults(SOLID).code, lazyWithDefaults(SOLID)),
    run('solid-later', liteCode(`${SOLID}index.js`, ['dateTimeEditors', 'advancedFilter'], true)),
    run('print-base', liteCode(entry, ['export', 'richCopy'])),
    run('print-shared', liteCode(entry, ['export', 'richCopy', 'print'])),
    Promise.all(featurePairs).then(Object.fromEntries),
  ]);
  features.print.withExportAndRichCopy = printShared.initialGzipKB - printBase.initialGzipKB;
  return {
    react: {
      full: initialOf('full'),
      lite: initialOf('lite'),
      standard: initialOf('standard'),
      standardServerSide: standardServerSide.initialGzipKB,
      mixed: mixed.initialGzipKB,
      lazy: initialOf('lazy'),
      lazyAll: reactLazyAll.initialGzipKB,
      lazyLater: reactLazyAll.initialGzipKB - initialOf('lazy'),
      ai: initialOf('ai'),
      aiAgent: initialOf('ai-agent'),
      aiBoth: aiBoth.initialGzipKB,
      cardForm: features.cardView.later,
      touchLayer: features.touch.later,
      css: measure.gzipKB(readFileSync(`${ROOT}packages/react/dist/style.css`)),
    },
    solid: {
      full: initialOf('solid-full'),
      lite: initialOf('solid-lite'),
      standard: initialOf('solid-standard'),
      lazy: initialOf('solid-lazy'),
      lazyAll: solidLazyAll.initialGzipKB,
      later: solidLater.lazyGzipKB,
      ai: initialOf('solid-ai'),
    },
    features,
  };
}

// 「約 320KB」「320 → 約 169KB」「約 219〜242KB」「about 301 → about 158KB」。+ の付くもの(「約 +4KB」)は機能ごとの値として見る。
const JOIN = String.raw`\s?(?:→|〜|–|-|to)\s?`;
const ABOUT = String.raw`(?:約\s?|~|[Aa]bout\s|[Aa]round\s)?`;
const SIZE_TEXT = new RegExp(String.raw`(?<![\d.,A-Za-z-])\+?\d+(?:\.\d+)?(?:${JOIN}${ABOUT}\d+(?:\.\d+)?)*\s?KB(?![A-Za-z])`, 'g');
const NUMBER = /\d+(?:\.\d+)?/g;

// その行に書いてよい正本の値([どの値か, KB])。Solid 版の文書は Solid 版の値、ほかは React 版の値で、行に相手の名前があれば両方。
const namesFor = (path, line) => {
  const isSolid = /packages\/solid\/|docs\/solid\//.test(path);
  const own = isSolid ? 'solid' : 'react';
  const other = isSolid ? /React/ : /Solid|createSpreadsheetGrid/;
  return other.test(line) ? [own, own === 'solid' ? 'react' : 'solid'] : [own];
};
const isOtherSize = (path, value) => OTHER_SIZES.some(({ files, values }) => files.test(path) && values.includes(value));

// 文書の中の大きさの数字を順に渡し、返した文字で置き換えます(undefined ならそのまま)。機能の表の行は別に扱う。
const replaceSizes = (path, text, visit) =>
  text
    .split('\n')
    .map((line, index) => {
      if (FEATURE_ROW.test(line)) return line;
      return line.replace(SIZE_TEXT, (found) =>
        found.replace(NUMBER, (number) => visit({ path, line, lineNumber: index + 1, found, value: Number(number) }) ?? number),
      );
    })
    .join('\n');

// 機能の表の右端の数字(初期 → 遅延 → ほかの機能があるとき、の順)。
const featureNumbers = (feature) => Object.values(feature).map((value) => value.toFixed(1));
const allFeatureSizes = (sizes) => Object.values(sizes.features).map((feature) => Math.round(feature.initial));

const flatten = (sizes) => [
  ...['react', 'solid'].flatMap((group) => Object.entries(sizes[group]).map(([key, value]) => ({ id: `${group}.${key}`, value }))),
  ...Object.entries(sizes.features).flatMap(([key, feature]) =>
    Object.entries(feature).map(([field, value]) => ({ id: `features.${key}.${field}`, value, isFeature: true })),
  ),
];

// 測った値と正本、正本と文書を比べ、見つけた問題を返します。
export function checkDocSizes(measured) {
  const sizes = readDocSizes();
  const problems = [];
  const measuredById = new Map(flatten(measured).map(({ id, value }) => [id, value]));
  for (const { id, value, isFeature } of flatten(sizes)) {
    const actual = measuredById.get(id);
    measuredById.delete(id);
    if (actual === undefined) {
      problems.push(`${DOC_SIZES_PATH} の ${id} は、もう測っていない値です`);
      continue;
    }
    const limit = isFeature ? Math.max(TOLERANCE.feature, value * TOLERANCE.featureRatio) : TOLERANCE.total;
    if (Math.abs(actual - value) > limit) {
      problems.push(`文書の ${id} は ${value}KB ですが、今は ${actual.toFixed(1)}KB です`);
    }
  }
  for (const id of measuredById.keys()) {
    problems.push(`${DOC_SIZES_PATH} に ${id} がありません`);
  }
  for (const path of FEATURE_TABLES) {
    for (const { line, key, cell } of readFeatureRows(path)) {
      const expected = sizes.features[key] && featureNumbers(sizes.features[key]);
      if (expected && (cell.match(NUMBER) ?? []).join() !== expected.join()) {
        problems.push(`${path}:${line} の ${key} は「${cell}」ですが、${DOC_SIZES_PATH} では ${expected.join(' / ')} です`);
      }
    }
  }
  for (const path of listDocs()) {
    replaceSizes(path, read(path), ({ line, lineNumber, found, value }) => {
      const known = found.startsWith('+')
        ? allFeatureSizes(sizes).includes(value) || value === sizes.react.mixed - sizes.react.full
        : namesFor(path, line).some((group) => Object.values(sizes[group]).includes(value)) || isOtherSize(path, value);
      if (!known) {
        problems.push(`${path}:${lineNumber} の「${found}」の ${value} は、${DOC_SIZES_PATH} にも scripts/doc-sizes.mjs の OTHER_SIZES にもありません`);
      }
      return undefined;
    });
  }
  return problems;
}

// 正本を測った値に書き直し、文書の古い数字を新しい数字へ替えます。どの値の数字か決められない所は、直さずに返します。
export function updateDocSizes(measured) {
  const before = readDocSizes();
  const roundAll = (group, round) => Object.fromEntries(Object.entries(group).map(([key, value]) => [key, round(value)]));
  const today = new Date().toISOString().slice(0, 10);
  const after = {
    ...before,
    measuredOn: today,
    react: roundAll(measured.react, Math.round),
    solid: roundAll(measured.solid, Math.round),
    features: Object.fromEntries(Object.entries(measured.features).map(([key, feature]) => [key, roundAll(feature, round1)])),
  };
  writeFileSync(`${ROOT}${DOC_SIZES_PATH}`, JSON.stringify(after, null, 2));

  const unsure = [];
  let changedFiles = 0;
  for (const path of new Set([...listDocs(), ...FEATURE_TABLES])) {
    const text = read(path);
    let next = replaceSizes(path, text, ({ line, lineNumber, found, value }) => {
      if (found.startsWith('+')) return undefined;
      const candidates = namesFor(path, line).flatMap((group) =>
        Object.keys(before[group])
          .filter((key) => before[group][key] === value)
          .map((key) => after[group][key]),
      );
      const targets = [...new Set(candidates)];
      if (targets.length === 0 || (targets.length === 1 && targets[0] === value)) return undefined;
      if (targets.length > 1 || isOtherSize(path, value)) {
        unsure.push(`${path}:${lineNumber} の「${found}」の ${value}(候補: ${targets.join(' / ')})`);
        return undefined;
      }
      return String(targets[0]);
    });
    if (FEATURE_TABLES.includes(path)) {
      next = next
        .split('\n')
        .map((line) => {
          const match = FEATURE_ROW.exec(line);
          if (!match || !after.features[match[1]]) return line;
          const numbers = featureNumbers(after.features[match[1]]);
          const cellStart = line.length - ' |'.length - match[3].length;
          return line.slice(0, cellStart) + match[3].replace(NUMBER, () => numbers.shift() ?? '?') + ' |';
        })
        .join('\n')
        .replaceAll(`${before.measuredOn} の dist`, `${today} の dist`)
        .replaceAll(`the ${before.measuredOn} dist`, `the ${today} dist`);
    }
    if (next !== text) {
      writeFileSync(`${ROOT}${path}`, next);
      changedFiles += 1;
    }
  }
  return { changedFiles, unsure, other: OTHER_SIZES.slice(0, 2).map(({ what }) => what) };
}