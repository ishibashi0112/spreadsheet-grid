import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveGridDimension, withUsableColumnWidths } from './density';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('A1-12: 幅・高さの設定が壊れているとき', () => {
  it('rowHeight / headerHeight は省略なら density の既定、壊れた値なら既定と警告 1 回', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(resolveGridDimension('rowHeight', undefined, 'compact')).toBe(28);
    expect(resolveGridDimension('rowHeight', 50, 'compact')).toBe(50);
    expect(warn).not.toHaveBeenCalled();
    expect(resolveGridDimension('rowHeight', Number.NaN, 'standard')).toBe(36);
    expect(resolveGridDimension('rowHeight', 0, 'standard')).toBe(36);
    expect(resolveGridDimension('rowHeight', -4, 'standard')).toBe(36);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('列見出しと列の 0 は、隠す書き方としてそのまま通す', () => {
    expect(resolveGridDimension('headerHeight', 0, 'standard')).toBe(0);
    const columns = [{ key: 'a', width: 0 }, { key: 'b', width: 80 }];
    expect(withUsableColumnWidths(columns)).toBe(columns);
  });

  it('幅の壊れた列だけ既定の幅の写しにし、ほかの列は同じ参照のまま', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const columns = [{ key: 'a', width: undefined as unknown as number }, { key: 'b', width: 80 }];
    const next = withUsableColumnWidths(columns);
    expect(next[0]).toEqual({ key: 'a', width: 120 });
    expect(next[1]).toBe(columns[1]);
    withUsableColumnWidths(columns);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain('columns[`a`].width');
  });
});