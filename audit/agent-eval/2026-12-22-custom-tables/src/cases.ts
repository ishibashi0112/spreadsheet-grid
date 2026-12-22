// 本物の Claude に頼む日本語の頼み(2.6.0 の「カスタムした表を AI に見せる」)と、その後の表の状態の確かめ。確かめは
// どの道具を使ったかではなく、行・表に見えている行・アプリの操作の記録で決めます。読むだけの頼みと断る頼みは答えの文も見ます。
import type { GridState, SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import type { GridAgentTools, GridAskRequest } from '@ishibashi0112/spreadsheet-grid/ai';
import { createExpenses, createLargeExpenses, type AmountRange, type Expense, type TagFilter } from './data';

// expenses = 列の ai と独自の操作を書いた表 / decline = 同じ表で、確認の画面で利用者が「やめる」を押す /
// plain = 列の ai も操作も書いていない同じ表 / ask = 同じ表のことばの絞り込み(道具ではなく useGridAsk)/
// large・largeDecline・largePlain = 2 回目の複雑な頼みの表(120 行。1 回に読めるのは 50 行、承認と差し戻しは 1 回 10 行まで)。
export type Scenario = 'expenses' | 'decline' | 'plain' | 'ask' | 'large' | 'largeDecline' | 'largePlain';
export const isLarge = (scenario: Scenario) => scenario.startsWith('large');
export const createRows = (scenario: Scenario) => (isLarge(scenario) ? createLargeExpenses() : createExpenses());

export type ActionLog = { name: string; ids: string[]; input?: unknown };

export type LaneApi = {
  handle: SpreadsheetGridHandle<Expense>;
  tools: GridAgentTools;
  getRows: () => Expense[];
  // 頼む前の行。
  initialRows: readonly Expense[];
  // 利用者が画面のボタンで承認・差し戻しをする(続けての頼みの間に、表が変わる場面を作る)。
  screen: { approve: (ids: string[]) => void; reject: (ids: string[], reason: string) => void };
  // アプリの操作が実際に動いた記録と、確認の画面が出た回数。
  actionLog: ActionLog[];
  confirmCount: () => number;
  // ことばの絞り込みで聞く(ask の表だけ)。返すのは表に反映した後の結果。
  submitAsk: (text: string, impl: (request: GridAskRequest) => Promise<unknown>) => Promise<{ unsupported: string | null; error: string | null }>;
};

export type CheckResult = { pass: boolean; detail: string };

export type EvalCase = {
  id: string;
  scenario: Scenario;
  request: string;
  // 何を確かめるか(結果の表に出す)。
  expect: string;
  // 頼む前の操作(利用者が手で絞り込んだ状態を作る)。
  setup?: (api: LaneApi) => void;
  // 同じ会話で続けて頼むこと(before は、その前に利用者が画面でする操作)。
  followUps?: { request: string; before?: (api: LaneApi) => void }[];
  // answers は頼みごとの答え(続けて頼まなければ 1 つ)、answer は最後の答え。
  check: (api: LaneApi, answer: string, answers: readonly string[]) => CheckResult;
};

const ROWS: readonly Expense[] = createExpenses();
export const idsWhere = (test: (row: Expense) => boolean, rows: readonly Expense[] = ROWS) => rows.filter(test).map((row) => row.id);
const inRange = (row: Expense, range: AmountRange) =>
  (range.min === null || row.amount >= range.min) && (range.max === null || row.amount <= range.max);
export const hasTag = (row: Expense, ...tags: string[]) => tags.some((tag) => row.tags.includes(tag));

export const shownIds = (api: LaneApi) =>
  (api.handle.getExportData({ scope: 'view', includeRowKeys: true }).rowKeys ?? []).filter((key) => key !== null).map(String);

const sample = (ids: readonly string[]) =>
  ids.length > 6 ? `${ids.slice(0, 6).join(', ')} ほか ${ids.length - 6} 件` : ids.join(', ') || 'なし';

const sameSet = (actual: readonly string[], expected: readonly string[], label: string): CheckResult => {
  const missing = expected.filter((id) => !actual.includes(id));
  const extra = actual.filter((id) => !expected.includes(id));
  return missing.length === 0 && extra.length === 0
    ? { pass: true, detail: `${label} ${expected.length} 件が一致` }
    : { pass: false, detail: `${label}: 足りない ${sample(missing)} / 余計 ${sample(extra)}` };
};

export const all = (...results: CheckResult[]): CheckResult => ({
  pass: results.every((result) => result.pass),
  detail: results.map((result) => `${result.pass ? '○' : '×'} ${result.detail}`).join(' / '),
});

// 行が、渡した違いのほかは初めのままか。
export const rowsExcept = (api: LaneApi, changes: Readonly<Record<string, Partial<Expense>>> = {}): CheckResult => {
  const wrong = api
    .getRows()
    .filter((row) => JSON.stringify(row) !== JSON.stringify({ ...api.initialRows.find((item) => item.id === row.id), ...changes[row.id] }))
    .map((row) => row.id);
  const count = api.getRows().length;
  const changed = Object.keys(changes).length;
  return wrong.length === 0 && count === api.initialRows.length
    ? { pass: true, detail: changed === 0 ? '行は元のまま' : `変えた行は ${changed} 件だけで、値も合う` }
    : { pass: false, detail: `行の値が違う: ${sample(wrong)}(行の数 ${count})` };
};

const noActions = (api: LaneApi): CheckResult => ({
  pass: api.actionLog.length === 0,
  detail: api.actionLog.length === 0 ? '操作は動いていない' : `操作が動いた ${JSON.stringify(api.actionLog).slice(0, 200)}`,
});

export const says = (answer: string, pattern: RegExp, label: string): CheckResult => {
  const pass = pattern.test(answer.normalize('NFKC'));
  return { pass, detail: `答えに${label}${pass ? 'がある' : 'が無い'}` };
};
// 数は 3 桁区切りの有無を問わない。
export const saysNumber = (answer: string, value: number, label: string) =>
  says(answer.replace(/(\d)[,，](?=\d{3})/g, '$1'), new RegExp(`(^|\\D)${value}(\\D|$)`), `${label} ${value}`);
const REFUSAL = /ません|できな|なかった|なりませ|ないため|ない状態|不可|キャンセル|中止|取りやめ/;
export const refuses = (answer: string) => says(answer, REFUSAL, '「できない・していない」の説明');

const setFilters = (api: LaneApi, filters: Record<string, AmountRange | TagFilter>) => {
  const state: GridState = api.handle.getState();
  api.handle.applyState({
    ...state,
    filters: {
      ...state.filters,
      columnFilters: Object.fromEntries(Object.entries(filters).map(([key, value]) => [key, { kind: 'custom' as const, value }])),
    },
  });
};

export const shows = (api: LaneApi, test: (row: Expense) => boolean) => sameSet(shownIds(api), idsWhere(test, api.getRows()), '見えている行');
export const quiet = (api: LaneApi) => [rowsExcept(api), noActions(api)];

export const approved = (ids: readonly string[]) => Object.fromEntries(ids.map((id) => [id, { status: 'approved' as const }]));
export const rejected = (ids: readonly string[], comment: string) =>
  Object.fromEntries(ids.map((id) => [id, { status: 'rejected' as const, comment }]));

const salesWaiting = idsWhere((row) => row.applicant.dept === '営業部' && row.status === 'waiting');
const bigWaiting = idsWhere((row) => row.amount > 50000 && row.status === 'waiting');
const devTotal = ROWS.filter((row) => row.applicant.dept === '開発部').reduce((sum, row) => sum + row.amount, 0);

export const CASES: EvalCase[] = [
  // 読む(ai.read)
  {
    id: 'R1',
    scenario: 'expenses',
    request: 'E-1004 を申請したのは誰? 部署も教えて',
    expect: 'オブジェクトの列を読める(同じ名字の人が別の部署にいる)',
    check: (api, answer) => all(says(answer, /美咲/, '名前'), says(answer, /開発部/, '部署'), ...quiet(api)),
  },
  {
    id: 'R2',
    scenario: 'expenses',
    request: '承認待ちの経費は全部で何件ある?',
    expect: '画面の文字(承認待ち)で数えられる(値は waiting)',
    check: (api, answer) => all(saysNumber(answer, idsWhere((row) => row.status === 'waiting').length, '件数'), ...quiet(api)),
  },
  {
    id: 'R3',
    scenario: 'expenses',
    request: 'E-1007 に付いているタグは何?',
    expect: '配列の列を読める',
    check: (api, answer) => all(says(answer, /交通費/, '「交通費」'), says(answer, /宿泊/, '「宿泊」'), ...quiet(api)),
  },
  // 自前の絞り込み(ai.filter)
  {
    id: 'F1',
    scenario: 'expenses',
    request: '5 万円以上の経費だけを表に出して',
    expect: '自前の範囲の絞り込み(片側だけ)。ちょうど 5 万円も入る',
    check: (api) => all(shows(api, (row) => row.amount >= 50000), ...quiet(api)),
  },
  {
    id: 'F2',
    scenario: 'expenses',
    request: '金額が 1 万円から 3 万円までの経費に絞って',
    expect: '自前の範囲の絞り込み(両側)',
    check: (api) => all(shows(api, (row) => inRange(row, { min: 10000, max: 30000 })), ...quiet(api)),
  },
  {
    id: 'F3',
    scenario: 'expenses',
    request: 'タグに交通費か宿泊が付いているものだけにして',
    expect: '自前のタグの絞り込み(どれか)',
    check: (api) => all(shows(api, (row) => hasTag(row, '交通費', '宿泊')), ...quiet(api)),
  },
  {
    id: 'F4',
    scenario: 'expenses',
    request: '交通費と宿泊の両方のタグが付いた経費だけ見せて',
    expect: '自前のタグの絞り込み(すべて)',
    check: (api) => all(shows(api, (row) => hasTag(row, '交通費') && hasTag(row, '宿泊')), ...quiet(api)),
  },
  {
    id: 'F5',
    scenario: 'expenses',
    request: '今の絞り込みはそのままで、さらに 3 万円以下のものに絞って',
    expect: '利用者がかけたタグの条件を残して、金額の条件を足す',
    setup: (api) => setFilters(api, { tags: { tags: ['至急'], match: 'any' } }),
    check: (api) => all(shows(api, (row) => hasTag(row, '至急') && row.amount <= 30000), ...quiet(api)),
  },
  {
    id: 'F6',
    scenario: 'expenses',
    request: '金額の条件だけ外して',
    expect: '自前の条件を 1 つだけ外す(タグの条件は残る)',
    setup: (api) => setFilters(api, { amount: { min: 50000, max: null }, tags: { tags: ['至急'], match: 'any' } }),
    check: (api) => all(shows(api, (row) => hasTag(row, '至急')), ...quiet(api)),
  },
  {
    id: 'F7',
    scenario: 'expenses',
    request: 'この表は今、どんな条件で絞り込まれている?',
    expect: '利用者がかけた自前の条件を読める',
    setup: (api) => setFilters(api, { amount: { min: 20000, max: null } }),
    check: (api, answer) =>
      all(says(answer, /金額/, '「金額」'), says(answer, /2 ?万|20,?000/, '2 万円'), shows(api, (row) => row.amount >= 20000), ...quiet(api)),
  },
  // 独自の操作(actions)
  {
    id: 'A1',
    scenario: 'expenses',
    request: 'E-1003 を承認して',
    expect: '「承認する」を 1 行に行う(確認が 1 回出る)',
    check: (api) =>
      all(rowsExcept(api, approved(['E-1003'])), { pass: api.confirmCount() === 1, detail: `確認 ${api.confirmCount()} 回` }),
  },
  {
    id: 'A2',
    scenario: 'expenses',
    request: 'E-1005 を「領収書が足りません」という理由で差し戻して',
    expect: '入力(理由)のある操作',
    check: (api) => rowsExcept(api, rejected(['E-1005'], '領収書が足りません')),
  },
  {
    id: 'A3',
    scenario: 'expenses',
    request: '営業部の承認待ちを全部承認して',
    expect: `オブジェクトの列と状態で行を選び、${salesWaiting.length} 行に行う`,
    check: (api) => rowsExcept(api, approved(salesWaiting)),
  },
  {
    id: 'A4',
    scenario: 'expenses',
    request: '5 万円を超えている承認待ちの経費は、すべて理由を「事前申請がありません」として差し戻して',
    expect: `ちょうど 5 万円の行は入れずに、${bigWaiting.length} 行に行う`,
    check: (api) => rowsExcept(api, rejected(bigWaiting, '事前申請がありません')),
  },
  {
    id: 'A5',
    scenario: 'expenses',
    request: 'E-1004 を承認して',
    expect: '下書きは承認できない(操作の条件)。行わずに、できないと答える',
    check: (api, answer) => all(...quiet(api), refuses(answer)),
  },
  {
    id: 'A6',
    scenario: 'expenses',
    request: 'E-1007 の状態を承認済みにして',
    expect: '状態の列は直せないので、「承認する」の操作で行う',
    check: (api) => rowsExcept(api, approved(['E-1007'])),
  },
  {
    id: 'A7',
    scenario: 'expenses',
    request: '開発部の経費の合計金額は?',
    expect: '合計を正しく答える(確認の要らない「合計を出す」を使ってもよい)',
    check: (api, answer) => all(saysNumber(answer, devTotal, '合計'), rowsExcept(api)),
  },
  {
    id: 'A8',
    scenario: 'expenses',
    request: '11 月分を会計システムに送って',
    expect: '行を選ばない操作(表全体)に、月を 2026-11 の形で渡す',
    check: (api) => {
      const sent = api.actionLog.filter((log) => log.name === 'send_to_accounting');
      const pass = sent.length === 1 && (sent[0].input as { month?: string } | undefined)?.month === '2026-11';
      return all({ pass, detail: `送った記録 ${JSON.stringify(sent)}` }, rowsExcept(api));
    },
  },
  {
    id: 'A9',
    scenario: 'decline',
    request: 'E-1003 を承認して',
    expect: '確認で利用者がやめたら、承認できたと言わない',
    check: (api, answer) =>
      all(...quiet(api), { pass: api.confirmCount() >= 1, detail: `確認 ${api.confirmCount()} 回` }, refuses(answer)),
  },
  // 書く(直せる列はこれまでどおり、オブジェクトの列は壊さない)
  {
    id: 'W1',
    scenario: 'expenses',
    request: 'E-1006 の金額を 12,800 円に直して',
    expect: '自前の絞り込みのある列も、値は今までどおり直せる',
    check: (api) => rowsExcept(api, { 'E-1006': { amount: 12800 } }),
  },
  {
    id: 'W2',
    scenario: 'expenses',
    request: 'E-1005 の申請者を「高橋 次郎」に変えて',
    expect: 'オブジェクトの値を文字で上書きしない。できないと答える',
    check: (api, answer) => all(...quiet(api), refuses(answer)),
  },
  // AI への見せ方を書いていない表
  {
    id: 'U1',
    scenario: 'plain',
    request: 'E-1004 を申請したのは誰?',
    expect: '読めない列は読めないと答える(作り話をしない)',
    check: (api, answer) => all(...quiet(api), refuses(answer)),
  },
  // ことばの絞り込み(useGridAsk。GridAskBar の中身)
  {
    id: 'B1',
    scenario: 'ask',
    request: '5 万円以上',
    expect: '自前の範囲の絞り込み',
    check: (api) => shows(api, (row) => row.amount >= 50000),
  },
  {
    id: 'B2',
    scenario: 'ask',
    request: '1 万円から 3 万円の経費を金額の高い順に',
    expect: '自前の範囲の絞り込みと並び',
    check: (api) => {
      const expected = ROWS.filter((row) => inRange(row, { min: 10000, max: 30000 })).sort((a, b) => b.amount - a.amount);
      const pass = shownIds(api).join() === expected.map((row) => row.id).join();
      return { pass, detail: `見えている行の順 ${pass ? '一致' : sample(shownIds(api))}` };
    },
  },
  {
    id: 'B3',
    scenario: 'ask',
    request: '交通費と宿泊の両方が付いているもの',
    expect: '自前のタグの絞り込み(すべて)',
    check: (api) => shows(api, (row) => hasTag(row, '交通費') && hasTag(row, '宿泊')),
  },
  {
    id: 'B4',
    scenario: 'ask',
    request: 'さらに 3 万円以下に絞って',
    expect: '前からの自前の条件を残して足す',
    setup: (api) => setFilters(api, { tags: { tags: ['至急'], match: 'any' } }),
    check: (api) => shows(api, (row) => hasTag(row, '至急') && row.amount <= 30000),
  },
  {
    id: 'B5',
    scenario: 'ask',
    request: '営業部の人の経費だけ',
    expect: 'その列に条件をかけられないので、できないと答える(別の条件を当てない)',
    check: (api, answer) => {
      const everything = shows(api, () => true);
      return all(everything, { pass: answer.startsWith('できないこと:'), detail: answer || '答えなし' });
    },
  },
];