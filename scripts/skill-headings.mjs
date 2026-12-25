// 追加(同梱の Skill の載せ忘れの検出): Skill の早見表(「5. やりたいこと → API_REFERENCE.md の見出し」)と API_REFERENCE.md の
//   見出しを突き合わせます。React 版と Solid 版の skill.test.ts が使います(API_REFERENCE.md は両方とも React 版の正本なので、
//   載せない一覧も 1 つ)。API_REFERENCE.md に `##` / `###` の見出しを足したら、両方の Skill の早見表に行を足します。
//   早見表の行にするまでもない見出しだけ、理由を付けて下の一覧へ足します。

// 中の小見出しをまとめて載せない節(節そのものは早見表に要る)。
export const EXCLUDED_CHILDREN_OF = {
  '命令的 API(ref ハンドル / `SpreadsheetGridHandle<T>`)': 'メソッドの一覧を機能ごとに分けた小見出し。早見表は「命令的 API」と各機能の節で案内する',
};

// 早見表に載せない見出し(キーは API_REFERENCE.md の見出しの全文)。
export const EXCLUDED_HEADINGS = {
  'dateSet の日付入力(既定 UI)': '既定の入力欄の動きの説明で、設定するものが無い',
  'clientSide ↔ serverSide の切替(remount 契約)': '「serverSide モード」の中の注意書き',
  'ポップオーバー部品の遅延読み込み(`preloadGridPopups`)': '表が自動で先読みするので、ふつうは使わない',
  '`GridAskBar` の props(`GridAskBarProps<T>`)': '「ことばで絞り込み」の節の続き',
  'AI が変えられるもの': '「ことばで絞り込み」の節の続き',
  '送るものと検査': '「ことばで絞り込み」の節の続き',
  '自前の見た目で作る(`useGridAsk`)と core の関数': '「ことばで絞り込み」の節の続き',
  '道具': '「AI エージェントの道具」の節の続き',
  '`useGridAgentTools` と `createGridAgentTools`': '「AI エージェントの道具」の節の続き',
  '`useGridAgentTools(options)` / `createGridAgentTools(options)` のオプション(`GridAgentToolsOptions<T>`)': '「AI エージェントの道具」の節の続き',
  '渡るものと守ること': '「AI エージェントの道具」の節の続き',
  'StyleX との併用': '「パーツ別スロット」の中の、StyleX を使うときだけの補足',
  'Astryx との併用': '「デザインシステムのテーマ」へ案内するだけの短い節',
  'クラス': '「スタイリング用の状態クラス」の表',
  '属性': '「スタイリング用の状態クラス」の表',
  '補助型(props で参照される shape)': '型の一覧。props の表に出てきた型の名前から引く',
};

/** 見出しの呼び方: 全文と、末尾の「(…)」を後ろから 1 つずつ外した形。 */
export function headingNames(title) {
  const names = [title];
  let rest = title;
  while (rest.endsWith(')')) {
    let depth = 0;
    let open = rest.length - 1;
    for (; open >= 0; open -= 1) {
      if (rest[open] === ')') depth += 1;
      else if (rest[open] === '(' && (depth -= 1) === 0) break;
    }
    if (open <= 0) break;
    rest = rest.slice(0, open).trimEnd();
    names.push(rest);
  }
  return names;
}

/** API_REFERENCE.md の `##` / `###` の見出し(コードブロックの中は除く)。parent は `###` が入っている `##` の節。 */
export function parseHeadings(reference) {
  const headings = [];
  let inCode = false;
  let parent = null;
  for (const line of reference.split('\n')) {
    if (/^\s*```/.test(line)) inCode = !inCode;
    const match = inCode ? null : /^(#{2,3}) (.+)$/.exec(line);
    if (!match) continue;
    const title = match[2].trim();
    if (match[1] === '##') parent = title;
    headings.push({ title, parent: match[1] === '##' ? null : parent });
  }
  return headings;
}

/** Skill の早見表の右の列にある「見出し」の名前。 */
export function parseSkillTable(skill) {
  const table = skill.slice(skill.indexOf('\n## 5.'), skill.indexOf('\n## 6.'));
  return table
    .split('\n')
    .filter((line) => line.startsWith('| '))
    .flatMap((line) => [...(line.split('|').at(-2) ?? '').matchAll(/「([^」]+)」/g)].map((match) => match[1]));
}

/**
 * 早見表と見出しの食い違い。名前は部分一致では比べません(「セルのメモ」が「画面で書けるメモ」に、「変更の追跡」が
 * 別の節に当たると、載せ忘れを見逃すため)。
 */
export function checkSkillTable(skill, reference) {
  const headings = parseHeadings(reference);
  const names = new Set(parseSkillTable(skill));
  const isListed = ({ title }) => headingNames(title).some((name) => names.has(name));
  const known = new Set(headings.flatMap(({ title }) => headingNames(title)));
  const titles = new Set(headings.map(({ title }) => title));
  return {
    // 早見表に書いた名前のうち、API_REFERENCE.md に無いもの。
    unknown: [...names].filter((name) => !known.has(name)),
    // 早見表にも載せない一覧にも無い見出し。
    missing: headings
      .filter((heading) => !isListed(heading) && !(heading.title in EXCLUDED_HEADINGS) && !(heading.parent !== null && heading.parent in EXCLUDED_CHILDREN_OF))
      .map(({ title }) => title),
    // 載せない一覧のうち、API_REFERENCE.md から消えた見出し。
    stale: [...Object.keys(EXCLUDED_HEADINGS), ...Object.keys(EXCLUDED_CHILDREN_OF)].filter((title) => !titles.has(title)),
    // 載せない一覧にあるのに、早見表にも載っている見出し。
    both: headings.filter((heading) => heading.title in EXCLUDED_HEADINGS && isListed(heading)).map(({ title }) => title),
  };
}