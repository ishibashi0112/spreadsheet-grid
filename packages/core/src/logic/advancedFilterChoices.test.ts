// 追加(1.21.0 / 詳細フィルター): 組み立ての画面の「選ぶ」条件の候補のテストです。列の filterOptions を先に使い、無ければ行の値から
//   集め、候補の数の上限と集める行の上限で truncated になることを固定します。
import { describe, expect, it } from 'vitest';
import {
  ADVANCED_FILTER_CHOICE_LIMIT,
  ADVANCED_FILTER_CHOICE_SCAN_ROWS,
  collectAdvancedFilterChoices,
} from './advancedFilterChoices';
import type { GridColumn } from '../model/gridTypes.unbound';

type Row = { area: string };
const column: GridColumn<Row> = { key: 'area', title: '地域', width: 100, filterType: 'set' };

describe('collectAdvancedFilterChoices', () => {
  it('列の filterOptions があればそれを使う(行は読まない)', () => {
    const choices = collectAdvancedFilterChoices(
      { ...column, filterOptions: [{ value: 'tokyo', label: '東京' }] },
      3,
      () => {
        throw new Error('行は読まない');
      },
    );
    expect(choices).toEqual({ options: [{ value: 'tokyo', label: '東京' }], truncated: false });
  });

  it('無ければ行の値から重ならないように集める', () => {
    const values = ['東京', '大阪', '東京', '', '福岡'];
    const choices = collectAdvancedFilterChoices(column, values.length, (index) => values[index]);
    expect(choices.truncated).toBe(false);
    expect(choices.options.map((option) => option.value)).toEqual(expect.arrayContaining(['東京', '大阪', '福岡']));
    expect(new Set(choices.options.map((option) => option.value)).size).toBe(choices.options.length);
  });

  it('候補が上限を超えたら先頭の上限まで・truncated', () => {
    const count = ADVANCED_FILTER_CHOICE_LIMIT + 20;
    const choices = collectAdvancedFilterChoices(column, count, (index) => `v${String(index).padStart(4, '0')}`);
    expect(choices.options).toHaveLength(ADVANCED_FILTER_CHOICE_LIMIT);
    expect(choices.truncated).toBe(true);
    const explicit = collectAdvancedFilterChoices(
      { ...column, filterOptions: Array.from({ length: count }, (_, index) => ({ value: `o${index}`, label: `o${index}` })) },
      0,
      () => '',
    );
    expect(explicit.options).toHaveLength(ADVANCED_FILTER_CHOICE_LIMIT);
    expect(explicit.truncated).toBe(true);
  });

  it('行が多いときは最初の行だけ読み、truncated', () => {
    let maxIndex = -1;
    const choices = collectAdvancedFilterChoices(column, ADVANCED_FILTER_CHOICE_SCAN_ROWS + 10, (index) => {
      maxIndex = Math.max(maxIndex, index);
      return 'x';
    });
    expect(maxIndex).toBe(ADVANCED_FILTER_CHOICE_SCAN_ROWS - 1);
    expect(choices).toMatchObject({ truncated: true });
    expect(choices.options).toHaveLength(1);
  });
});