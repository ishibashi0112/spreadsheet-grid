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
  removeAdvancedFilterDraftItem,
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
      filter: { kind: 'set', mode: 'exclude', values: ['済'] },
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
