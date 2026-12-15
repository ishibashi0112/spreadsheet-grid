// 追加(1.21.0 の実アプリの点検 AF1-03 / AF2-08 / AF4-05): 詳細フィルターの開発時の警告。
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GridAdvancedFilter } from '../model/gridTypes.unbound';
import {
  resetAdvancedFilterWarnings,
  warnAdvancedFilterRemovedColumns,
  warnOpenAdvancedFilterBlocked,
  warnUnreadableAdvancedFilter,
} from './advancedFilterWarnings';
import { resetUnregisteredFeatureWarnings } from './featureWarnings';
import { readAdvancedFilterInput } from './gridState';

afterEach(() => {
  resetAdvancedFilterWarnings();
  resetUnregisteredFeatureWarnings();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const text = (filter: string) => ({ kind: 'text' as const, value: filter });

describe('warnOpenAdvancedFilterBlocked', () => {
  it('理由ごとに 1 回。機能が無いときは足す機能を名指しする', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    warnOpenAdvancedFilterBlocked('enableAdvancedFilter');
    warnOpenAdvancedFilterBlocked('enableAdvancedFilter');
    warnOpenAdvancedFilterBlocked('enableColumnFilter');
    warnOpenAdvancedFilterBlocked('advancedFilter');
    expect(warn).toHaveBeenCalledTimes(3);
    expect(warn.mock.calls[0]?.[0]).toContain('enableAdvancedFilter の無い表');
    expect(warn.mock.calls[1]?.[0]).toContain('enableColumnFilter={false}');
    expect(warn.mock.calls[2]?.[0]).toContain('`advancedFilter: advancedFilterFeature`');
    expect(warn.mock.calls[2]?.[0]).toContain('`openAdvancedFilter()`');
  });

  it('ツールパネルが無い構成は toolPanel を名指しする', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    warnOpenAdvancedFilterBlocked('toolPanel');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain('`toolPanel: toolPanelFeature`');
  });

  it('本番では出さない', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    warnOpenAdvancedFilterBlocked('enableAdvancedFilter');
    warnOpenAdvancedFilterBlocked('toolPanel');
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('warnAdvancedFilterRemovedColumns', () => {
  const filter: GridAdvancedFilter = {
    join: 'and',
    items: [
      { columnKey: 'name', filter: text('佐') },
      { join: 'or', items: [{ columnKey: 'area', filter: text('東') }, { columnKey: 'name', filter: text('田') }] },
    ],
  };

  it('前の列にあって今の列に無い列の条件だけを名指しする(重なりなし)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    warnAdvancedFilterRemovedColumns(filter, [{ key: 'name' }, { key: 'area' }], [{ key: 'area' }]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain('`name`');
    expect(warn.mock.calls[0]?.[0]).not.toContain('`area`');
    expect(warn.mock.calls[0]?.[0]).toContain('visible: false');
  });

  it('条件の列が残っている・初めから無かった列・前の列が無い(最初)・詳細フィルターが無いときは出さない', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    warnAdvancedFilterRemovedColumns(filter, [{ key: 'name' }, { key: 'area' }], [{ key: 'name' }, { key: 'area' }]);
    warnAdvancedFilterRemovedColumns(filter, [{ key: 'area' }], [{ key: 'area' }]);
    warnAdvancedFilterRemovedColumns(filter, null, [{ key: 'area' }]);
    warnAdvancedFilterRemovedColumns(undefined, [{ key: 'name' }], []);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('warnUnreadableAdvancedFilter', () => {
  const check = (input: unknown) => warnUnreadableAdvancedFilter('applyState', input, readAdvancedFilterInput(input));

  it('読めずに捨てた条件の数を知らせる(形の合わない条件・値の無い条件・まとまりの中も数える)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    check({
      join: 'and',
      items: [
        { columnKey: 'name', filter: text('佐') },
        { columnKey: 1, filter: text('x') },
        { columnKey: 'name', filter: text('') },
        { join: 'or', items: [{ columnKey: 'area', filter: 'bad' }, { columnKey: 'area', filter: text('東') }] },
      ],
    });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain('applyState');
    expect(warn.mock.calls[0]?.[0]).toContain('3 件');
  });

  it('まとまりでない値(配列・文字列)も 1 件として知らせる', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    check([{ columnKey: 'name', filter: text('佐') }]);
    check('name contains 佐');
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('すべて読めた・null(外す)・空のまとまりは出さない', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    check({ join: 'or', items: [{ columnKey: 'name', filter: text('佐') }] });
    check(null);
    check(undefined);
    check({ join: 'and', items: [] });
    expect(warn).not.toHaveBeenCalled();
  });

  it('本番では出さない', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    check('bad');
    expect(warn).not.toHaveBeenCalled();
  });
});