// 追加(2.5.0 / 列の自前のフィルター画面): logic/customFilter の純関数のテストです。
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildFilterOptions,
  isEmptyCustomFilterValue,
  isSameCustomFilterValue,
  warnIgnoredCustomFilterItems,
} from './customFilter';
import { createColumnFilterDescribeOptions, describeColumnFilterValue } from './filterSummary';
import type { GridColumn } from '../model/gridTypes.unbound';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('isSameCustomFilterValue', () => {
  it('配列・オブジェクト・Date を中身で比べる', () => {
    expect(isSameCustomFilterValue(['a', 'b'], ['a', 'b'])).toBe(true);
    expect(isSameCustomFilterValue(['a', 'b'], ['b', 'a'])).toBe(false);
    expect(isSameCustomFilterValue(['a'], ['a', undefined])).toBe(false);
    expect(isSameCustomFilterValue({ min: 1, tags: [{ id: 1 }] }, { tags: [{ id: 1 }], min: 1 })).toBe(true);
    expect(isSameCustomFilterValue({ min: 1, max: undefined }, { min: 1, other: undefined })).toBe(false);
    expect(isSameCustomFilterValue(new Date(5), new Date(5))).toBe(true);
    expect(isSameCustomFilterValue(new Date(5), new Date(6))).toBe(false);
    expect(isSameCustomFilterValue(NaN, NaN)).toBe(true);
    expect(isSameCustomFilterValue(null, {})).toBe(false);
    expect(isSameCustomFilterValue([], {})).toBe(false);
  });
  it('Map などは参照で比べる(中身の違いを見落とさない)', () => {
    const map = new Map([['a', 1]]);
    expect(isSameCustomFilterValue(map, map)).toBe(true);
    expect(isSameCustomFilterValue(map, new Map([['a', 2]]))).toBe(false);
  });
});

it('条件なしとして扱うのは undefined / null / 空の文字だけ', () => {
  expect([undefined, null, ''].every(isEmptyCustomFilterValue)).toBe(true);
  expect([0, false, [], {}, ' '].some(isEmptyCustomFilterValue)).toBe(false);
});

it('候補は、そろうまでと失敗では空', () => {
  const options = [{ value: 'a', label: 'A' }];
  expect(buildFilterOptions({ status: 'collecting', options }, undefined)).toMatchObject({ status: 'loading', items: [] });
  expect(buildFilterOptions({ status: 'error', options }, undefined)).toMatchObject({ status: 'error', items: [] });
  const retry = vi.fn();
  const ready = buildFilterOptions({ status: 'ready', options, truncated: true }, retry);
  expect(ready).toMatchObject({ status: 'ready', truncated: true });
  expect(ready.items).toBe(options);
  ready.retry();
  expect(retry).toHaveBeenCalledTimes(1);
});

it('要約は filterValueFormatter の文字。例外・空の文字・文字でない値は今までの書き方', () => {
  const describeWith = (filterValueFormatter: ((value: unknown) => string) | undefined, value: unknown) => {
    const column: GridColumn<object> = { key: 'c', title: 'C', width: 100, filterType: 'custom', filterValueFormatter };
    return describeColumnFilterValue({ kind: 'custom', value }, createColumnFilterDescribeOptions(column));
  };
  const fallback = describeWith(undefined, ['a']);
  expect(describeWith((value) => (value as string[]).join('・'), ['a', 'b'])).toBe('a・b');
  expect(describeWith(() => '', ['a'])).toBe(fallback);
  expect(describeWith(() => 5 as unknown as string, ['a'])).toBe(fallback);
  expect(
    describeWith(() => {
      throw new Error('x');
    }, ['a']),
  ).toBe(fallback);
  expect(describeWith(undefined, 'abc')).toBe('"abc"');
});

it('custom でない列に書いた項目は、開発時に列ごとに 1 回だけ知らせる', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const columns = [
    { key: 'warn-a', filterType: 'text', renderFilter: () => null, collectFilterOptions: true },
    { key: 'warn-b', filterType: 'custom', renderFilter: () => null },
    { key: 'warn-c', filterType: 'text' },
  ];
  warnIgnoredCustomFilterItems(columns);
  warnIgnoredCustomFilterItems(columns);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(String(warn.mock.calls[0]?.[0])).toContain('renderFilter / collectFilterOptions');
});