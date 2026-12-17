// 追加(1.21.0 / 詳細フィルター): 詳細フィルターの要約の文のテストです。
import { describe, expect, it } from 'vitest';
import { describeAdvancedFilter, type AdvancedFilterSummaryLocaleText } from './advancedFilterSummary';
import { DEFAULT_FILTER_LOCALE_TEXT } from './localeTextFilters';
import { DEFAULT_ADVANCED_FILTER_LOCALE_TEXT } from './localeTextOptionalFeatures';
import { localeTextEn } from '../locales/en';
import type { GridColumn } from '../model/gridTypes.unbound';

type Row = Record<string, unknown>;
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '担当', width: 80, filterType: 'text' },
  { key: 'amount', title: '金額', width: 80, filterType: 'number' },
  { key: 'area', title: '地域', width: 80, filterType: 'set' },
];
const texts: AdvancedFilterSummaryLocaleText = { ...DEFAULT_FILTER_LOCALE_TEXT, ...DEFAULT_ADVANCED_FILTER_LOCALE_TEXT };

describe('describeAdvancedFilter', () => {
  it('条件を「かつ / または」でつなぎ、2 つ以上のまとまりを括弧で包む', () => {
    expect(
      describeAdvancedFilter(
        {
          join: 'and',
          items: [
            { columnKey: 'amount', filter: { kind: 'number', raw: '', parsed: { mode: 'comparison', operator: '>=', value: 1000 } } },
            {
              join: 'or',
              items: [
                { columnKey: 'area', filter: { kind: 'set', values: ['東京'] } },
                { columnKey: 'name', filter: { kind: 'text', value: '佐藤' }, not: true },
              ],
            },
          ],
        },
        columns,
        texts,
      ),
    ).toBe('金額: 1000 以上 かつ (地域: "東京" または 担当: "佐藤" を含まない)');
  });

  it('裏返した等しい・選んだ値と、ほかの条件の「ではない」', () => {
    expect(
      describeAdvancedFilter(
        { join: 'and', items: [{ columnKey: 'name', filter: { kind: 'text', value: 'a', mode: 'equals' }, not: true }] },
        columns,
        texts,
      ),
    ).toBe('担当: "a" に等しくない');
    expect(
      describeAdvancedFilter(
        { join: 'and', items: [{ columnKey: 'area', filter: { kind: 'set', values: ['東京'] }, not: true }] },
        columns,
        texts,
      ),
    ).toBe('地域: "東京" を除外');
    expect(
      describeAdvancedFilter(
        { join: 'and', items: [{ columnKey: 'name', filter: { kind: 'text', value: 'a', mode: 'startsWith' }, not: true }] },
        columns,
        texts,
      ),
    ).toBe('担当: "a" で始まる ではない');
  });

  it('候補つきの文字の列(textSet)の「を含まない」「等しくない」(AF6-03)', () => {
    const setColumns: GridColumn<Row>[] = [{ key: 'tag', title: '分類', width: 80, filterType: 'textSet' }];
    expect(
      describeAdvancedFilter(
        { join: 'and', items: [{ columnKey: 'tag', filter: { kind: 'textSet', condition: { mode: 'contains', value: '部品' }, set: null }, not: true }] },
        setColumns,
        texts,
      ),
    ).toBe('分類: "部品" を含まない');
    expect(
      describeAdvancedFilter(
        { join: 'and', items: [{ columnKey: 'tag', filter: { kind: 'textSet', condition: { mode: 'equals', value: '部品' }, set: null }, not: true }] },
        setColumns,
        texts,
      ),
    ).toBe('分類: "部品" に等しくない');
  });

  it('無い列・効かない条件は出さない(何も無ければ空)。英語の文言', () => {
    expect(describeAdvancedFilter({ join: 'and', items: [{ columnKey: 'x', filter: { kind: 'text', value: 'a' } }] }, columns, texts)).toBe('');
    expect(describeAdvancedFilter(null, columns, texts)).toBe('');
    expect(
      describeAdvancedFilter(
        { join: 'or', items: [{ columnKey: 'name', filter: { kind: 'text', value: 'a' }, not: true }, { columnKey: 'area', filter: { kind: 'set', values: ['x'] } }] },
        columns,
        localeTextEn,
      ),
    ).toBe('担当: Does not contain "a" or 地域: "x"');
  });
});
