// 追加(2.6.0): find_rows の計算と道具。偽物のハンドルで、道具の入力の検査・全行の走査・数と合計を確かめます。
// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { agentCellNumber, createAgentFindMatcher, createAgentTotal, type AgentFindCell, type AgentFindOp } from './gridAgentFindRows';
import { createGridAgentTools, type GridAgentTarget } from './gridAgentTools';
import type { GridColumn, GridExportOptions } from '../model/gridTypes.unbound';

const cell = (text: string | string[], value: unknown = text): AgentFindCell => ({ text, value });
const hit = (op: AgentFindOp, values: string[], target: AgentFindCell) =>
  createAgentFindMatcher({ column: 'x', op, values })?.(target);

describe('createAgentFindMatcher', () => {
  it('文字は全角半角・大小・空白を区別せず、values のどれかに当たれば当たり', () => {
    expect(hit('equals', ['佐藤 健'], cell('佐藤 健'))).toBe(true);
    expect(hit('equals', ['abc', 'XYZ'], cell('xyz'))).toBe(true);
    expect(hit('contains', ['(開発部)'], cell('佐藤 健(開発部)'))).toBe(true);
    expect(hit('contains', [''], cell('何か'))).toBe(false);
    expect(hit('notEquals', ['a', 'b'], cell('b'))).toBe(false);
    expect(hit('notContains', ['a'], cell('xyz'))).toBe(true);
  });

  it('配列のセルはどれか 1 つ、空の配列は空の文字と同じ', () => {
    expect(hit('equals', ['急ぎ'], cell(['急ぎ', '海外']))).toBe(true);
    expect(hit('notEquals', ['急ぎ'], cell(['急ぎ', '海外']))).toBe(false);
    expect(hit('equals', [''], cell([]))).toBe(true);
  });

  it('数は書式つきの文字でも値で比べ、空と数でないセルは大小に当たらない', () => {
    expect(hit('greaterThanOrEqual', ['50,000'], cell('¥50,000', 50000))).toBe(true);
    expect(hit('greaterThan', ['50000'], cell('¥50,000', 50000))).toBe(false);
    expect(hit('equals', ['50,000'], cell('¥50,000', 50000))).toBe(true);
    expect(hit('lessThan', ['10'], cell('', null))).toBe(false);
    expect(hit('lessThan', ['10'], cell('未定'))).toBe(false);
    expect(hit('lessThanOrEqual', ['3'], cell('3'))).toBe(true);
  });

  it('日付は日で比べる(その日の時刻も「以前」に入る)', () => {
    expect(hit('lessThanOrEqual', ['2026-12-05'], cell('2026-12-05T09:30'))).toBe(true);
    expect(hit('greaterThan', ['2026-12-05'], cell('2026/12/6'))).toBe(true);
    expect(hit('lessThan', ['2026-12-05'], cell('12月4日', new Date(2026, 11, 4)))).toBe(true);
    expect(hit('greaterThan', ['2026-12-05T09:00'], cell('2026-12-05T09:30'))).toBe(true);
    expect(createAgentFindMatcher({ column: 'x', op: 'greaterThan', values: ['きのう'] })).toBeNull();
  });

  it('番号の文字は数にしない・日付は日で等しい・ai.read の列は見える文字だけで比べる(2.7.1)', () => {
    expect(hit('equals', ['1'], cell('001'))).toBe(false);
    expect(hit('equals', ['1000'], cell('1E3'))).toBe(false);
    expect(hit('equals', ['1'], cell('1.0', 1))).toBe(true);
    expect(hit('equals', ['2026-12-05'], cell('2026年12月5日'))).toBe(true);
    expect(hit('notEquals', ['2026-12-05'], cell('2026/12/5'))).toBe(false);
    expect(hit('lessThan', ['2026-12-05'], cell('2026年12月4日'))).toBe(true);
    let notCompared = 0;
    const matches = createAgentFindMatcher({ column: 'x', op: 'greaterThan', values: ['10'] }, () => void (notCompared += 1));
    expect(matches?.({ text: 'あと 20 個', value: 20, read: true })).toBe(true);
    expect(matches?.({ text: 'なし', value: 50, read: true })).toBe(false);
    expect(notCompared).toBe(1);
  });

  it('読めないセルは「含まない」にも当てない', () => {
    expect(hit('notContains', ['a'], { ...cell('(unreadable)'), unreadable: true })).toBe(false);
  });
});

describe('createAgentTotal', () => {
  it('2 進の端数を出さず、空は飛ばし、数でないセルを数える', () => {
    const total = createAgentTotal();
    [cell('0.1', 0.1), cell('0.2', 0.2), cell('', null), cell('未定')].forEach((item) => total.add(item));
    expect(total.read()).toEqual({ sum: 0.3, average: 0.15, min: 0.1, max: 0.2, cells: 2, notNumbers: 1 });
    expect(createAgentTotal().read()).toEqual({ sum: 0, average: null, min: null, max: null, cells: 0 });
    expect(agentCellNumber(cell('¥1,200', 1200))).toBe(1200);
  });
});

type Row = { id: number; who: { name: string; team: string }; amount: number; status: string; tags: string[] };
const columns: GridColumn<Row>[] = [
  { key: 'who', title: '申請者', width: 100, ai: { read: (row) => `${row.who.name}(${row.who.team})` } },
  { key: 'amount', title: '金額', width: 100, filterType: 'number', aggFunc: 'sum' },
  {
    key: 'status',
    title: '状態',
    width: 100,
    editor: { type: 'select', options: [{ value: 'w', label: '承認待ち' }, { value: 'a', label: '承認済み' }] },
  },
  { key: 'secret', title: '秘密', width: 100 },
];
const makeRows = (count: number): Row[] =>
  Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    who: { name: `人${index % 4}`, team: index % 2 === 0 ? '営業部' : '開発部' },
    amount: (index + 1) * 10,
    status: index % 3 === 0 ? 'w' : 'a',
    tags: [],
  }));

const createTarget = (rows: Row[], extra: { levels?: number[]; matched?: boolean[]; loaded?: { count: number } } = {}) => {
  const { levels, matched, loaded } = extra;
  const target = {
    getState: () => ({ filters: { globalText: '', columnFilters: {} }, sort: [], hiddenColumns: [] }),
    getRowCounts: () => ({ shown: rows.length, total: rows.length, loading: false }),
    getColIndex: (key: string) => (key === 'secret' ? -1 : 0),
    getRow: (key: number) => rows.find((row) => row.id === key) ?? null,
    getExportData: (options: GridExportOptions) => {
      const range = options.rows ?? { start: 0, count: rows.length };
      const end = Math.min(range.start + range.count, loaded?.count ?? rows.length);
      const part = rows.slice(range.start, end);
      const asked = Math.min(range.start + range.count, rows.length);
      return {
        columns: ['who', 'amount', 'status'].map((key) => ({ key, title: key })),
        rows: part.map((row) => [
          { value: row.who, text: '[object Object]' },
          { value: row.amount, text: `¥${row.amount.toLocaleString('en')}` },
          { value: row.status, text: row.status },
        ]),
        rowKeys: part.map((row) => row.id),
        ...(levels ? { treeLevels: levels.slice(range.start, end) } : {}),
        ...(matched ? { treeMatched: matched.slice(range.start, end) } : {}),
        ...(asked > end ? { unloadedRows: asked - end } : {}),
      };
    },
  };
  return target as unknown as GridAgentTarget;
};
const agentOf = (target: GridAgentTarget, maxRows = 50) =>
  createGridAgentTools<Row>({ grid: () => target, columns, readRows: { maxRows } });
const input = (part: Record<string, unknown> = {}) => ({
  where: [],
  totals: null,
  groupBy: null,
  start: 0,
  count: 0,
  columns: null,
  ...part,
});

describe('find_rows', () => {
  it('readRows を許したときだけ出す', () => {
    const target = createTarget([]);
    expect(agentOf(target).tools.map((tool) => tool.name)).toContain('grid_find_rows');
    expect(createGridAgentTools<Row>({ grid: () => target, columns }).tools.map((tool) => tool.name)).not.toContain('grid_find_rows');
  });

  it('AI が読む文字で探し、まとまりごとに数えて合計し、行のキーと位置を返す', async () => {
    const agent = agentOf(createTarget(makeRows(12)), 2);
    const output = await agent.execute(
      'grid_find_rows',
      input({
        where: [{ column: 'status', op: 'equals', values: ['承認待ち'] }],
        totals: ['amount'],
        groupBy: 'who',
        count: 10,
        columns: ['who'],
      }),
    );
    // 当たるのは 1・4・7・10 行目(金額 10・40・70・100)。
    expect(output).toMatchObject({
      ok: true,
      matched: 4,
      totals: { amount: { sum: 220, average: 55, min: 10, max: 100, cells: 4 } },
      groups: [
        { value: '人0(営業部)', rows: 1, totals: { amount: { sum: 10 } } },
        { value: '人3(開発部)', rows: 1, totals: { amount: { sum: 40 } } },
        { value: '人2(営業部)', rows: 1, totals: { amount: { sum: 70 } } },
        { value: '人1(開発部)', rows: 1, totals: { amount: { sum: 100 } } },
      ],
      rows: [
        { key: 1, index: 0 },
        { key: 4, index: 3 },
      ],
      more: true,
    });
    expect(await agent.execute('grid_find_rows', input({ where: [{ column: 'who', op: 'contains', values: ['開発部'] }], start: 4, count: 2 }))).toMatchObject({
      matched: 6,
      rows: [
        { key: 10, index: 9 },
        { key: 12, index: 11 },
      ],
      more: false,
    });
  });

  it('引用符ごと書いた列キーも読む(無い列は断る)', async () => {
    const agent = agentOf(createTarget(makeRows(6)));
    expect(
      await agent.execute(
        'grid_find_rows',
        input({
          where: [{ column: '"amount"', op: 'greaterThan', values: ['50'] }],
          totals: ['"amount"'],
          groupBy: '"status"',
          count: 1,
          columns: ['"status"'],
        }),
      ),
    ).toMatchObject({ ok: true, matched: 1, totals: { amount: { sum: 60 } }, columns: ['status'], rows: [{ key: 6 }] });
    expect(await agent.execute('grid_read_rows', { start: 0, count: 1, columns: ['"status"'] })).toMatchObject({ columns: ['status'] });
    expect(await agent.execute('grid_find_rows', input({ groupBy: '"nope"' }))).toMatchObject({ ok: false });
  });

  it('1,000 行を超える表も最後まで数える', async () => {
    expect(await agentOf(createTarget(makeRows(2500))).execute('grid_find_rows', input({ totals: ['amount'] }))).toMatchObject({
      matched: 2500,
      totals: { amount: { sum: 31_262_500 } },
      rows: [],
    });
  });

  it('ツリーデータは、見せているだけの親を数えず、集計の列は子のある行を足さない', async () => {
    const target = createTarget(makeRows(4), { levels: [0, 1, 1, 0], matched: [true, true, false, true] });
    expect(await agentOf(target).execute('grid_find_rows', input({ totals: ['amount'] }))).toMatchObject({
      matched: 3,
      totals: { amount: { sum: 60, cells: 2 } },
    });
  });

  it('サーバーから読み切れないときは、途中までの数を返さず断る', async () => {
    const output = await agentOf(createTarget(makeRows(30), { loaded: { count: 10 } })).execute('grid_find_rows', input(), {
      signal: AbortSignal.abort(),
    });
    expect(output).toMatchObject({ ok: false });
    expect(output).not.toHaveProperty('matched');
  });

  it('読み違えると行が広がる入力は断る', async () => {
    const agent = agentOf(createTarget(makeRows(3)));
    const errorOf = async (part: Record<string, unknown>) =>
      (await agent.execute('grid_find_rows', input(part))) as { ok: boolean; error?: string };
    for (const part of [
      { where: undefined },
      { where: null },
      { where: [{ column: 'status', op: 'equals', values: [] }] },
      { where: [{ column: 'status', op: 'is', values: ['a'] }] },
      { where: [{ column: 'amount', op: 'greaterThan', values: ['1', '2'] }] },
      { where: [{ column: 'amount', op: 'greaterThan', values: ['多い'] }] },
      { where: [{ column: 'nope', op: 'equals', values: ['a'] }] },
      { groupBy: 'secret' },
      { totals: 'amount' },
    ]) {
      expect((await errorOf(part)).ok, JSON.stringify(part)).toBe(false);
    }
    expect((await errorOf({ groupBy: 'secret' })).error).toContain('hidden');
  });
});