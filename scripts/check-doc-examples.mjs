// 追加(2.9.0 / 2.8.0 の総点検「より良くできる所」9): 文書のコードの例を型の検査にかけます(総点検で型エラーになる例が見つかったため)。
//   対象は website のガイド(日英)・API リファレンス(日英)・README・Skill の tsx / ts / jsx のコードブロック。
//   - 例は断片なので、そのままで読めなければ「props の並び」「列の定義の並び」「関数の中身」「JSX の並び」「オブジェクトの中身」の
//     どれかで包みます。どれでも読めない例(「…」で省いた形など)は数だけ出します(--list で場所を出す)。
//   - 例の中で宣言していない名前は、このライブラリの入口が公開していればそこから、React / Solid の関数ならそこから読み込み、
//     rows / columns などのよく使う名前は決まった型、ほかは any で宣言します。このため「説明を省いた名前」では落ちません。
//   - ほかのパッケージ(TanStack Query・AI の SDK など)は any として扱います。
//   - 型は src を直接読むので、build:lib の前でも回せます。ファイルは作りません(TypeScript へメモリの中の名前で渡す)。
//   使い方: node scripts/check-doc-examples.mjs(--list = 読めなかった例の場所も出す)
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const ts = createRequire(import.meta.url)('typescript');
const showSkipped = process.argv.includes('--list');

const listDocs = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    // api/ は API_REFERENCE から作るので見ません(同じ例)。
    return entry.isDirectory() ? (entry.name === 'api' ? [] : listDocs(path)) : entry.name.endsWith('.mdx') ? [path] : [];
  });
const DOCS = [
  ...listDocs(join(root, 'website/content/docs')),
  ...[
    'README.md',
    'README.ja.md',
    'packages/core/README.md',
    'packages/react/README.md',
    'packages/react/API_REFERENCE.md',
    'packages/react/API_REFERENCE.en.md',
    'packages/react/skills/spreadsheet-grid/SKILL.md',
    'packages/solid/README.md',
    'packages/solid/skills/spreadsheet-grid-solid/SKILL.md',
  ].map((file) => join(root, file)),
].filter((file) => existsSync(file));

const REACT = '@ishibashi0112/spreadsheet-grid';
const SOLID = '@ishibashi0112/spreadsheet-grid-solid';
const CORE = '@ishibashi0112/spreadsheet-grid-core';
const FRAMEWORKS = {
  React: {
    packageName: REACT,
    base: join(root, 'packages/react'),
    entries: { '': 'src/index.ts', '/ai': 'src/ai.ts', '/lite': 'src/lite.ts', '/lazy': 'src/lazy.ts', '/testing': 'src/testing/index.ts', '/locales/en': 'src/locales/en.ts' },
    jsx: { jsx: ts.JsxEmit.ReactJSX },
    names: { react: ['useState', 'useMemo', 'useRef', 'useCallback', 'useEffect', 'useId', 'startTransition', 'useTransition', 'useOptimistic', 'Suspense', 'use'] },
    declare: (handle) => ({
      rows: 'declare const rows: any[];',
      setRows: 'declare const setRows: import("react").Dispatch<import("react").SetStateAction<any[]>>;',
      gridRef: `declare const gridRef: import("react").RefObject<${handle} | null>;`,
      // grid はハンドルそのものとしても ref としても例に出ます。
      grid: `declare const grid: ${handle} & { current: ${handle} | null };`,
    }),
  },
  Solid: {
    packageName: SOLID,
    base: join(root, 'packages/solid'),
    entries: { '': 'src/index.ts', '/ai': 'src/ai.ts', '/lazy': 'src/lazy.ts', '/testing': 'src/testing/index.ts', '/locales/en': 'src/locales/en.ts' },
    jsx: { jsx: ts.JsxEmit.Preserve, jsxImportSource: '@solidjs/web' },
    names: {
      'solid-js': [
        'createSignal', 'createStore', 'createMemo', 'createEffect', 'createOptimistic', 'createOptimisticStore', 'For', 'Show', 'Loading', 'Errored',
        'onSettled', 'onCleanup', 'action', 'latest', 'reconcile', 'refresh', 'isPending', 'untrack', 'snapshot', 'flush', 'lazy', 'merge', 'omit',
      ],
    },
    declare: (handle) => ({
      rows: 'declare const rows: import("solid-js").Accessor<any[]>;',
      setRows: 'declare const setRows: import("solid-js").Setter<any[]>;',
      grid: `declare let grid: ${handle};`,
    }),
  },
};

const parses = (code) => ts.createSourceFile('a.tsx', code, ts.ScriptTarget.ESNext, false, ts.ScriptKind.TSX).parseDiagnostics.length === 0;

// 1 つの断片を、読める形に包みます(読めなければ null)。
const wrap = (body, framework) => {
  const rows = framework === 'Solid' ? 'rows()' : 'rows';
  const grid = `const __grid = <SpreadsheetGrid rows={${rows}} columns={columns}`;
  let count = 0;
  const forms = {
    module: body,
    body: `async function __body() {\n${body}\n}`,
    props: `${grid}\n${body}\n/>;`,
    columns: `const __columns: GridColumn<any>[] = [\n${body}\n];`,
    column: `const __columns: GridColumn<any>[] = [{ key: '_', title: '_', width: 1,\n${body}\n}];`,
    jsx: `const __jsx = <>\n${body}\n</>;`,
    object: `const __object = {\n${body}\n};`,
    items: `const __items: GridContextMenuItem[] = [\n${body}\n];`,
    // 文・JSX・列の定義が混ざって並ぶ例。行頭の JSX と `{ key: … }` を 1 つずつの文にします(行の数は変えない)。
    mixed: body
      .replace(/^(\{ *key:.*\}|\}),(\s*(?:\/\/.*)?)$/gm, '$1;$2')
      .replace(/^(?=<\w)/gm, ';')
      .replace(/^\{(?=\s*(?:\/\/.*\n\s*)*key:)/gm, () => `;const __column${(count += 1)}: GridColumn<any> = {`),
    // 宣言の後に props だけを並べた例(列の定義と detailRow など)。
    mixedProps: body.replace(/^(?=\w+=\{)/m, `${grid} `).concat(' />;'),
  };
  const head = body.replace(/^(\s*\/\/.*\n|\s*\/\*[\s\S]*?\*\/\s*|\s+)*/, '');
  const first = /^\w+(=\{|="|\s*\n\s*\w+(=\{|="))/.test(head) || /^\{\.\.\./.test(head) ? 'props' : /^\{\s*(\/\/.*\s*)*(key|\.\.\.)/.test(head) ? 'columns' : /^\{\s*label:/.test(head) ? 'items' : /^\w+:/.test(head) ? 'column' : /^return\b/m.test(body) ? 'body' : 'module';
  const order = [first, ...Object.keys(forms).filter((key) => key !== first)];
  const kind = order.find((key) => parses(forms[key]));
  return kind === undefined ? null : { kind, code: forms[kind] };
};

const OLD_VERSION = /^\s*\/\/ (1\.x では通った|passed in 1\.x)/m;

const readExamples = (framework) => {
  const examples = [];
  for (const file of DOCS) {
    const isSolidFile = /docs\/solid\/|packages\/solid\//.test(file);
    if (isSolidFile !== (framework === 'Solid') && /docs\/(solid|react)\/|packages\/solid\//.test(file)) {
      continue;
    }
    const lines = readFileSync(file, 'utf8').split('\n');
    for (let index = 0; index < lines.length; index += 1) {
      const open = /^(\s*)```(\w+)(.*)$/.exec(lines[index]);
      if (open === null) {
        continue;
      }
      const start = index + 1;
      const body = [];
      for (index += 1; index < lines.length && !/^\s*```\s*$/.test(lines[index]); index += 1) {
        body.push(lines[index].startsWith(open[1]) ? lines[index].slice(open[1].length) : lines[index]);
      }
      const tab = /tab="([^"]+)"/.exec(open[3])?.[1];
      const isSolid = tab === 'Solid' || (isSolidFile && tab !== 'React');
      if (!/^(tsx?|jsx?)$/.test(open[2]) || isSolid !== (framework === 'Solid')) {
        continue;
      }
      const code = body.join('\n').replace(/^\s*(\/\/ )?(\.\.\.|…)\s*$/gm, '').replace(/ (\.\.\.|…)(?= ?\/?>)/g, '');
      // 2 つの版の書き方を並べて比べる例は、同じ名前を 2 回宣言し、前の版の書き方は型エラーになるので見ません。
      if (OLD_VERSION.test(code)) {
        continue;
      }
      const imports = [];
      // import は先頭へ出し、行の番号がずれないように空の行を残します。同じ名前を 2 回読む例(2 つのファイルを並べた例)は後を外します。
      const rest = code.replace(/^import[\s\S]*?from\s*['"][^'"]+['"];?.*$|^import\s*['"][^'"]+['"];?.*$/gm, (statement) => {
        imports.push(statement);
        return statement.replace(/[^\n]/g, '');
      });
      // BOM の見本は src/bom へ写して使うので、例の './bom/calc' や './calc' は写す元(日本語 / 英語)を読みます。
      const sample = join(root, 'registry/bom', /\.en\.mdx$/.test(file) ? 'en' : 'ja');
      const toSample = (statement) => (/docs\/bom\//.test(file) ? statement.replace(/(['"])\.\/(bom\/)?/, `$1${sample}/`) : statement);
      const wrapped = wrap(rest, framework);
      // 「…」や「/* 取得 */」で中身を省いた例は、足りない項目の指摘を見ません。
      examples.push({ file: relative(root, file), line: start, imports: imports.map(toSample), wrapped, abridged: /(\/\/|\/\*)\s*(…|\.\.\.)/.test(code) });
    }
  }
  return examples;
};

const IMPLICIT_ANY = new Set([7005, 7006, 7019, 7031, 7034]);
const UNKNOWN_NAME = new Set([2304, 2503, 2552, 2582, 2591, 2592, 2593, 18004]);

const check = (framework) => {
  const config = FRAMEWORKS[framework];
  const examples = readExamples(framework);
  const paths = {
    [CORE]: [join(root, 'packages/core/src/index.ts')],
    ...Object.fromEntries(Object.entries(config.entries).map(([entry, file]) => [config.packageName + entry, [join(config.base, file)]])),
  };
  const options = {
    target: ts.ScriptTarget.ESNext,
    lib: ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    moduleDetection: ts.ModuleDetectionKind.Force,
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    types: [],
    paths,
    ...config.jsx,
  };
  const files = new Map();
  const host = ts.createCompilerHost(options);
  const { getSourceFile, fileExists, readFile } = host;
  host.fileExists = (name) => files.has(name) || fileExists(name);
  host.readFile = (name) => files.get(name)?.text ?? readFile(name);
  const cache = new Map();
  host.getSourceFile = (name, ...rest) => {
    const file = files.get(name);
    if (file !== undefined) {
      return ts.createSourceFile(name, file.text, ts.ScriptTarget.ESNext, true, ts.ScriptKind.TSX);
    }
    if (!cache.has(name)) {
      cache.set(name, getSourceFile(name, ...rest));
    }
    return cache.get(name);
  };

  // 入口が公開している名前 → 読み込む先(全部入りの入口を先に)。
  const entryFiles = Object.values(config.entries).map((file) => join(config.base, file));
  let program = ts.createProgram(entryFiles, options, host);
  const checker = program.getTypeChecker();
  const sources = new Map();
  for (const [entry, file] of Object.entries(config.entries)) {
    for (const symbol of checker.getExportsOfModule(checker.getSymbolAtLocation(program.getSourceFile(join(config.base, file))))) {
      if (!sources.has(symbol.name)) {
        sources.set(symbol.name, config.packageName + entry);
      }
    }
  }
  for (const [module, names] of Object.entries(config.names)) {
    for (const name of names) {
      sources.set(name, module);
    }
  }
  const handle = `import('${config.packageName}').SpreadsheetGridHandle<any>`;
  const common = {
    columns: `declare const columns: import('${config.packageName}').GridColumn<any>[];`,
    defaultColumns: `declare const defaultColumns: import('${config.packageName}').GridColumn<any>[];`,
    container: 'declare const container: HTMLElement;',
    initialRows: 'declare const initialRows: any[];',
    dataSource: `declare const dataSource: import('${config.packageName}').ServerSideDataSource<any>;`,
    ...config.declare(handle),
  };
  const declare = (name, file) =>
    // テストのガイドの例は、Solid 版でも rows に配列をそのまま渡します。
    (name === 'rows' && /testing(\.en)?\.mdx$/.test(file.example.file) ? common.initialRows.replace('initialRows', name) : common[name]) ??
    (sources.has(name) ? `import { ${name} } from '${sources.get(name)}';` : `declare const ${name}: any; type ${name}<A = any, B = any> = any;`);

  const targets = examples.filter((example) => example.wrapped !== null);
  targets.forEach((example, index) => {
    const name = join(config.base, `__doc-example-${index}.tsx`);
    const seen = new Set();
    const imports = example.imports.filter((statement) => {
      const key = /import\s+(?:type\s+)?(\w+)/.exec(statement)?.[1];
      const repeated = key !== undefined && seen.has(key);
      if (key !== undefined) {
        seen.add(key);
      }
      return !repeated && !/^import\s*['"]/.test(statement);
    });
    files.set(name, { example, text: '', declared: new Set(), imports });
  });
  const render = (file) => {
    // 宣言と import は 1 行にまとめ、断片は 2 行目から(行の番号を文書の行へ戻すため)。
    const head = [...file.imports.map((statement) => `${statement.replace(/\/\/.*$/gm, '').replace(/\n/g, ' ')};`), ...[...file.declared].map((name) => declare(name, file))].join(' ');
    file.text = `${head}\n${file.example.wrapped.code}\nexport {};\n`;
  };
  files.forEach(render);

  let problems = [];
  for (let pass = 0; pass < 5; pass += 1) {
    program = ts.createProgram([...files.keys()], options, host, program);
    problems = [];
    let changed = false;
    for (const [name, file] of files) {
      const source = program.getSourceFile(name);
      for (const diagnostic of [...program.getSyntacticDiagnostics(source), ...program.getSemanticDiagnostics(source)]) {
        const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n');
        const unknown = UNKNOWN_NAME.has(diagnostic.code) ? /(?:name|namespace|property) '([\w$]+)'/.exec(message)?.[1] : undefined;
        if (unknown !== undefined && !file.declared.has(unknown)) {
          file.declared.add(unknown);
          changed = true;
          continue;
        }
        if (
          IMPLICIT_ANY.has(diagnostic.code) ||
          // ほかのパッケージは入れていません(このライブラリの入口の書き間違いは落とす)。
          (diagnostic.code === 2307 && !message.includes(REACT)) ||
          (diagnostic.code === 2307 && /\.css(\?\w+)?'/.test(message)) ||
          diagnostic.code === 7016 ||
          // 宣言を省いた名前がブラウザの関数と同じとき(open など)。
          diagnostic.code === 2774 ||
          (file.example.abridged && /is missing in type|is missing the following properties/.test(message)) ||
          // 表の例で rows / columns を省いた形。
          /Property '(rows|columns)' is missing|missing the following properties[^:]*: (rows|columns)/.test(message) ||
          // rows を省いた表の行の型(object)の項目。
          (diagnostic.code === 2339 && message.includes("on type 'object'"))
        ) {
          continue;
        }
        const position = source.getLineAndCharacterOfPosition(diagnostic.start ?? 0);
        const offset = position.line - 1 - (/^(module|mixed|mixedProps)$/.test(file.example.wrapped.kind) ? 0 : 1);
        problems.push(
          `${file.example.file}:${file.example.line + 1 + offset} [${framework}] TS${diagnostic.code} ${message.split('\n').slice(0, 3).join(' | ').slice(0, 400)}`,
        );
      }
      if (changed) {
        render(file);
      }
    }
    if (!changed) {
      break;
    }
  }
  return { framework, checked: targets.length, skipped: examples.filter((example) => example.wrapped === null), problems };
};

let failed = false;
for (const framework of Object.keys(FRAMEWORKS)) {
  const result = check(framework);
  failed ||= result.problems.length > 0;
  console.log(`${result.problems.length === 0 ? 'ok  ' : 'FAIL'} ${framework}: ${result.checked} 個の例を検査、包めずに見ていない例 ${result.skipped.length} 個`);
  if (showSkipped) {
    result.skipped.forEach((example) => console.log(`     見ていない: ${example.file}:${example.line}`));
  }
  result.problems.forEach((problem) => console.log(`     ${problem}`));
}
process.exitCode = failed ? 1 : 0;