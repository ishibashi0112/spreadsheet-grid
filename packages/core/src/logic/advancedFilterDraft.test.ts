// 追加(1.21.0 / 詳細フィルター): 組み立ての画面の下書きのテストです。
import { describe, expect, it } from 'vitest';
import {
  addAdvancedFilterDraftCondition,
  addAdvancedFilterDraftGroup,
  buildAdvancedFilterFromDraft,
  countAdvancedFilterDraftConditions,
  createAdvancedFilterDraftCondition,
  draftFromAdvancedFilter,
  isAdvancedFilterDraftConditionComplete,
  isAdvancedFilterDraftValueUnreadable,
  reconcileAdvancedFilterDraft,
  removeAdvancedFilterDraftItem,
  resolveAdvancedFilterFocusAfterRemove,
  resolveAdvancedFilterValueKind,
  setAdvancedFilterDraftJoin,
  updateAdvancedFilterDraftCondition,
  type AdvancedFilterDraft,
  type AdvancedFilterDraftCondition,
} from './advancedFilterDraft';
import type { ColumnFilterUiType, GridAdvancedFilter } from '../model/gridTypes.unbound';

const TYPES: Record<string, ColumnFilterUiType> = {
  name: 'text',
  memo: 'textSet',
  amount: 'number',
  qty: 'numberSet',
  date: 'dateSet',
  area: 'set',
  status: 'select',
  custom: 'custom',
};
const resolve = (key: string): ColumnFilterUiType | null => TYPES[key] ?? null;

const condition = (columnKey: string, patch: Partial<AdvancedFilterDraftCondition> = {}): AdvancedFilterDraftCondition => ({
  ...createAdvancedFilterDraftCondition(columnKey, resolve(columnKey)),
  ...patch,
});
const build = (...items: AdvancedFilterDraftCondition[]) =>
  buildAdvancedFilterFromDraft({ join: 'and', items }, resolve);

describe('値の種類と既定の条件', () => {
  it('列のフィルターの種類から決める', () => {
    expect(resolveAdvancedFilterValueKind('text')).toBe('text');
    expect(resolveAdvancedFilterValueKind('date')).toBe('text');
    expect(resolveAdvancedFilterValueKind('numberSet')).toBe('number');
    expect(resolveAdvancedFilterValueKind('dateSet')).toBe('date');
    expect(resolveAdvancedFilterValueKind('select')).toBe('choice');
    expect(resolveAdvancedFilterValueKind('custom')).toBeNull();
    expect(condition('amount').operator).toBe('greaterThanOrEqual');
    expect(condition('date').operator).toBe('onOrAfter');
    expect(condition('area').operator).toBe('anyOf');
  });
});

describe('下書き → 詳細フィルター', () => {
  it('文字の条件(含まない・等しくないは not)。含むは mode を省く', () => {
    expect(build(condition('name', { value: ' 佐藤 ' }))).toEqual({
      join: 'and',
      items: [{ columnKey: 'name', filter: { kind: 'text', value: '佐藤' } }],
    });
    expect(build(condition('name', { operator: 'notEquals', value: 'a' }))?.items[0]).toEqual({
      columnKey: 'name',
      filter: { kind: 'text', value: 'a', mode: 'equals' },
      not: true,
    });
    expect(build(condition('memo', { operator: 'notContains', value: 'x' }))?.items[0]).toEqual({
      columnKey: 'memo',
      filter: { kind: 'textSet', condition: { mode: 'contains', value: 'x' }, set: null },
      not: true,
    });
    expect(build(condition('name', { operator: 'blank' }))?.items[0]).toEqual({
      columnKey: 'name',
      filter: { kind: 'text', value: '', mode: 'blank' },
    });
  });

  it('数の条件(全角・3 桁区切りを読む。範囲は小さい方から。≠ は !=)', () => {
    expect(build(condition('amount', { value: '１,０００' }))?.items[0]).toMatchObject({
      columnKey: 'amount',
      filter: { kind: 'number', parsed: { mode: 'comparison', operator: '>=', value: 1000 } },
    });
    expect(build(condition('qty', { operator: 'between', value: '20', valueTo: '10' }))?.items[0]).toEqual({
      columnKey: 'qty',
      filter: { kind: 'numberSet', condition: { mode: 'range', min: 10, max: 20 }, set: null },
    });
    expect(build(condition('amount', { operator: 'notEquals', value: '0' }))?.items[0]).toMatchObject({
      filter: { parsed: { mode: 'comparison', operator: '!=', value: 0 } },
    });
  });

  it('日付と選ぶ条件', () => {
    expect(build(condition('date', { operator: 'between', value: '2026-12-31', valueTo: '2026-12-01' }))?.items[0]).toEqual({
      columnKey: 'date',
      filter: { kind: 'dateSet', condition: { mode: 'range', from: '2026-12-01', to: '2026-12-31' }, set: null },
    });
    expect(build(condition('status', { operator: 'noneOf', values: ['済'] }))?.items[0]).toEqual({
      columnKey: 'status',
      filter: { kind: 'set', mode: 'include', values: ['済'] },
      not: true,
    });
    expect(build(condition('status', { operator: 'anyOf', values: ['済'] }))?.items[0]).toEqual({
      columnKey: 'status',
      filter: { kind: 'set', mode: 'include', values: ['済'] },
    });
  });

  it('値の無い・読めない値・絞り込めない列の条件は使わない(何も残らなければ null)', () => {
    expect(build(condition('name'), condition('amount', { value: 'abc' }), condition('date', { value: '12/1' }), condition('area'))).toBeNull();
    expect(build(condition('custom', { value: 'x' }))).toBeNull();
    expect(isAdvancedFilterDraftConditionComplete(condition('amount', { value: 'abc' }), resolve)).toBe(false);
    expect(isAdvancedFilterDraftConditionComplete(condition('amount', { operator: 'blank' }), resolve)).toBe(true);
  });

  it('まとまりは空なら落とし、つなぎを保つ', () => {
    let draft: AdvancedFilterDraft = { join: 'and', items: [] };
    draft = addAdvancedFilterDraftCondition(draft, condition('amount', { value: '100' }));
    draft = addAdvancedFilterDraftGroup(draft, condition('area', { values: ['東京'] }));
    const groupId = draft.items[1].id;
    expect(draft.items[1]).toMatchObject({ type: 'group', join: 'or' });
    draft = addAdvancedFilterDraftCondition(draft, condition('name', { value: '佐藤' }), groupId);
    draft = addAdvancedFilterDraftGroup(draft, condition('name'));
    expect(countAdvancedFilterDraftConditions(draft)).toBe(4);
    expect(buildAdvancedFilterFromDraft(draft, resolve)).toEqual({
      join: 'and',
      items: [
        { columnKey: 'amount', filter: { kind: 'number', raw: '100 以上', parsed: { mode: 'comparison', operator: '>=', value: 100 } } },
        {
          join: 'or',
          items: [
            { columnKey: 'area', filter: { kind: 'set', mode: 'include', values: ['東京'] } },
            { columnKey: 'name', filter: { kind: 'text', value: '佐藤' } },
          ],
        },
      ],
    });
    draft = setAdvancedFilterDraftJoin(draft, 'or');
    draft = setAdvancedFilterDraftJoin(draft, 'and', groupId);
    expect(buildAdvancedFilterFromDraft(draft, resolve)).toMatchObject({ join: 'or', items: [{}, { join: 'and' }] });
  });
});

describe('詳細フィルター → 下書き(と戻し)', () => {
  const applied: GridAdvancedFilter = {
    join: 'or',
    items: [
      { columnKey: 'name', filter: { kind: 'text', value: 'a' }, not: true },
      { columnKey: 'amount', filter: { kind: 'numberSet', condition: { mode: 'range', min: 1, max: 9 }, set: null } },
      {
        join: 'and',
        items: [
          { columnKey: 'date', filter: { kind: 'dateSet', condition: { mode: 'preset', preset: 'today' }, set: null } },
          { columnKey: 'status', filter: { kind: 'select', value: '済' } },
          { join: 'or', items: [{ columnKey: 'name', filter: { kind: 'text', value: 'deep' } }] },
        ],
      },
      { columnKey: 'memo', filter: { kind: 'textSet', condition: { mode: 'contains', value: 'x' }, set: { values: ['y'] } } },
    ],
  };

  it('画面の 1 行で表せる条件は読み、表せない条件は変えられない条件にする', () => {
    const draft = draftFromAdvancedFilter(applied, resolve);
    expect(draft.join).toBe('or');
    const [name, amount, group, memo] = draft.items as [AdvancedFilterDraftCondition, AdvancedFilterDraftCondition, { items: AdvancedFilterDraftCondition[] }, AdvancedFilterDraftCondition];
    expect(name).toMatchObject({ operator: 'notContains', value: 'a' });
    expect(name.fixed).toBeUndefined();
    expect(amount).toMatchObject({ operator: 'between', value: '1', valueTo: '9' });
    expect(group.items[0].fixed).toBeDefined();
    expect(group.items[1]).toMatchObject({ operator: 'anyOf', values: ['済'] });
    expect(group.items[2].fixed).toEqual({ join: 'or', items: [{ columnKey: 'name', filter: { kind: 'text', value: 'deep' } }] });
    expect(memo.fixed).toBeDefined();
  });

  it('変えていなければ元の記述子のまま戻る。変えた行は作り直す', () => {
    const draft = draftFromAdvancedFilter(applied, resolve);
    expect(buildAdvancedFilterFromDraft(draft, resolve)).toEqual(applied);
    const statusId = (draft.items[2] as { items: AdvancedFilterDraftCondition[] }).items[1].id;
    const changed = updateAdvancedFilterDraftCondition(draft, statusId, { values: ['済', '未'] }, resolve);
    expect(
      (buildAdvancedFilterFromDraft(changed, resolve)?.items[2] as GridAdvancedFilter).items[1],
    ).toEqual({ columnKey: 'status', filter: { kind: 'set', mode: 'include', values: ['済', '未'] } });
  });

  it('列を替えて値の種類が変われば条件の種類と値を戻す。選ぶと値の欄の間で替えたら値を空に', () => {
    let draft: AdvancedFilterDraft = { join: 'and', items: [condition('name', { value: 'abc' })] };
    const id = draft.items[0].id;
    draft = updateAdvancedFilterDraftCondition(draft, id, { columnKey: 'memo' }, resolve);
    expect(draft.items[0]).toMatchObject({ columnKey: 'memo', operator: 'contains', value: 'abc' });
    draft = updateAdvancedFilterDraftCondition(draft, id, { columnKey: 'amount' }, resolve);
    expect(draft.items[0]).toMatchObject({ columnKey: 'amount', operator: 'greaterThanOrEqual', value: '' });
    draft = updateAdvancedFilterDraftCondition(draft, id, { columnKey: 'area', values: [] }, resolve);
    draft = updateAdvancedFilterDraftCondition(draft, id, { values: ['東京'] }, resolve);
    draft = updateAdvancedFilterDraftCondition(draft, id, { columnKey: 'status' }, resolve);
    expect(draft.items[0]).toMatchObject({ operator: 'anyOf', values: [] });
  });

  it('消すと空のまとまりも消える', () => {
    let draft: AdvancedFilterDraft = { join: 'and', items: [] };
    draft = addAdvancedFilterDraftGroup(draft, condition('name', { value: 'a' }));
    const group = draft.items[0] as { id: string; items: AdvancedFilterDraftCondition[] };
    expect(removeAdvancedFilterDraftItem(draft, group.items[0].id).items).toEqual([]);
    expect(removeAdvancedFilterDraftItem(draft, group.id).items).toEqual([]);
    expect(draftFromAdvancedFilter(null, resolve)).toEqual({ join: 'and', items: [] });
  });
});

describe('見直しの直し(段 5)', () => {
  it('「のどれでもない」は include + not で読み書きする(QA-1)。not の無い exclude も「のどれでもない」として読む', () => {
    const read = (item: GridAdvancedFilter['items'][number]) =>
      draftFromAdvancedFilter({ join: 'and', items: [item] }, resolve).items[0] as AdvancedFilterDraftCondition;
    expect(read({ columnKey: 'area', filter: { kind: 'set', mode: 'include', values: ['東京'] }, not: true })).toMatchObject({
      operator: 'noneOf',
      values: ['東京'],
    });
    expect(read({ columnKey: 'area', filter: { kind: 'set', mode: 'exclude', values: ['東京'] } })).toMatchObject({
      operator: 'noneOf',
      values: ['東京'],
    });
    expect(read({ columnKey: 'status', filter: { kind: 'select', value: '済' }, not: true })).toMatchObject({
      operator: 'noneOf',
      values: ['済'],
    });
    // exclude + not(「外した値のどれか」の裏返し)は画面の 1 行で表せない。
    expect(read({ columnKey: 'area', filter: { kind: 'set', mode: 'exclude', values: ['東京'] }, not: true }).fixed).toBeDefined();
  });

  it('列の種類が変わった・後から列が出てきた条件を今の列で読み直す(QA-2)。変わらなければ同じ下書き', () => {
    const applied: GridAdvancedFilter = {
      join: 'and',
      items: [{ columnKey: 'amount', filter: { kind: 'number', raw: '100 以上', parsed: { mode: 'comparison', operator: '>=', value: 100 } } }],
    };
    // 列が無い間に読んだ下書き(画面の 1 行で表せない条件になる)は、列が出てきても変えない(適用でそのまま残る)。
    const withoutColumn = draftFromAdvancedFilter(applied, () => null);
    expect(reconcileAdvancedFilterDraft(withoutColumn, resolve)).toBe(withoutColumn);
    // 数の列として読んだ条件の列が文字の種類になったら、元の記述子から読み直す(読めなければ表せない条件)。
    const draft = draftFromAdvancedFilter(applied, resolve);
    expect(reconcileAdvancedFilterDraft(draft, resolve)).toBe(draft);
    const asText = reconcileAdvancedFilterDraft(draft, (key) => (key === 'amount' ? 'text' : resolve(key)));
    expect(asText).not.toBe(draft);
    expect((asText.items[0] as AdvancedFilterDraftCondition).fixed).toEqual(applied.items[0]);
    expect((asText.items[0] as AdvancedFilterDraftCondition).id).toBe(draft.items[0].id);
    // 元の無い条件(画面で足した行)は、種類が変わったら条件の種類と値を戻す。
    const added: AdvancedFilterDraft = { join: 'or', items: [condition('name', { operator: 'notContains', value: 'a' })] };
    const asNumber = reconcileAdvancedFilterDraft(added, (key) => (key === 'name' ? 'number' : resolve(key)));
    expect(asNumber).toMatchObject({ join: 'or', items: [{ columnKey: 'name', operator: 'greaterThanOrEqual', value: '' }] });
  });

  it('値の欄の印(読めない値だけ。空は印を付けない)(QA-9)', () => {
    expect(isAdvancedFilterDraftValueUnreadable('number', '')).toBe(false);
    expect(isAdvancedFilterDraftValueUnreadable('number', '1,000')).toBe(false);
    expect(isAdvancedFilterDraftValueUnreadable('number', 'abc')).toBe(true);
    expect(isAdvancedFilterDraftValueUnreadable('date', '2026-12-14')).toBe(false);
    expect(isAdvancedFilterDraftValueUnreadable('date', 'あした')).toBe(true);
    expect(isAdvancedFilterDraftValueUnreadable('text', 'なんでも')).toBe(false);
  });
});

describe('点検の直し(段 6c)', () => {
  it('消した後のフォーカスの先: 同じ段の次 → 前、まとまりの最後の条件はまとまりの次 → 前(AF2-04)', () => {
    let draft: AdvancedFilterDraft = { join: 'and', items: [] };
    draft = addAdvancedFilterDraftCondition(draft, condition('name', { value: 'a' }));
    draft = addAdvancedFilterDraftGroup(draft, condition('name', { value: 'b' }));
    draft = addAdvancedFilterDraftCondition(draft, condition('name', { value: 'c' }));
    const [first, group, last] = draft.items as [AdvancedFilterDraftCondition, { id: string; items: AdvancedFilterDraftCondition[] }, AdvancedFilterDraftCondition];
    expect(resolveAdvancedFilterFocusAfterRemove(draft, first.id)).toBe(group.id);
    expect(resolveAdvancedFilterFocusAfterRemove(draft, last.id)).toBe(group.id);
    expect(resolveAdvancedFilterFocusAfterRemove(draft, group.id)).toBe(last.id);
    // まとまりの最後の条件 → まとまりごと消えるので、まとまりの次の行。
    expect(resolveAdvancedFilterFocusAfterRemove(draft, group.items[0].id)).toBe(last.id);
    const withTwo = addAdvancedFilterDraftCondition(draft, condition('name', { value: 'd' }), group.id);
    const children = (withTwo.items[1] as { items: AdvancedFilterDraftCondition[] }).items;
    expect(resolveAdvancedFilterFocusAfterRemove(withTwo, children[0].id)).toBe(children[1].id);
    expect(resolveAdvancedFilterFocusAfterRemove(withTwo, children[1].id)).toBe(children[0].id);
    const single = addAdvancedFilterDraftCondition({ join: 'and', items: [] }, condition('name', { value: 'a' }));
    expect(resolveAdvancedFilterFocusAfterRemove(single, single.items[0].id)).toBeNull();
  });
});