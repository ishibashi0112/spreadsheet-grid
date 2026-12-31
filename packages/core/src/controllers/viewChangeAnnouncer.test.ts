// 絞り込みと並べ替えの結果の読み上げ(controllers/viewChangeAnnouncer)のテスト。
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createViewChangeAnnouncer, type ViewChangeAnnouncerArgs } from './viewChangeAnnouncer';

const NO_FILTERS = { globalText: '', columnFilters: {} };

describe('createViewChangeAnnouncer', () => {
  let root: HTMLElement;
  let counts: { shown: number; total: number; loading?: boolean };
  let args: ViewChangeAnnouncerArgs;
  const heard = () => root.querySelector('[data-ssg-announcer]')?.textContent ?? null;
  const settle = (ms = 800) => vi.advanceTimersByTime(ms);

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    root = document.body.appendChild(document.createElement('div'));
    counts = { shown: 60, total: 60 };
    args = {
      getRoot: () => root,
      filters: NO_FILTERS,
      sort: [],
      busy: false,
      manualRows: undefined,
      getRowCounts: () => counts,
      getSortText: () => '並び替え: 単価(昇順)',
      texts: { rowsShown: '{rows} 行', rowsFiltered: '{total} 行のうち {rows} 行' },
    };
  });
  afterEach(() => {
    root.remove();
    document.body.replaceChildren();
    vi.useRealTimers();
  });

  it('最初の状態と、中身の同じ条件では読まない', () => {
    const announcer = createViewChangeAnnouncer();
    announcer.update(args);
    announcer.update({ ...args, filters: { globalText: '', columnFilters: {} }, sort: [] });
    settle();
    expect(heard()).toBeNull();
  });

  it('打っている間は待ち、止まってから結果の行の数を 1 回だけ読む', () => {
    const announcer = createViewChangeAnnouncer();
    announcer.update(args);
    counts = { shown: 30, total: 60 };
    announcer.update({ ...args, filters: { ...NO_FILTERS, globalText: 'a' } });
    settle(500);
    counts = { shown: 12, total: 60 };
    announcer.update({ ...args, filters: { ...NO_FILTERS, globalText: 'ab' } });
    settle(500);
    expect(heard()).toBeNull();
    settle();
    expect(heard()).toBe('60 行のうち 12 行');
    counts = { shown: 60, total: 60 };
    announcer.update(args);
    settle();
    expect(heard()).toBe('60 行');
  });

  it('数え終わるまで待つ(時間分割の検索・serverSide の読み込み・manualFiltering の入れ直し)', () => {
    const announcer = createViewChangeAnnouncer();
    const filters = { ...NO_FILTERS, globalText: 'a' };
    const before = [{}];
    announcer.update({ ...args, manualRows: before });
    announcer.update({ ...args, filters, manualRows: before, busy: true });
    settle(2000);
    expect(heard()).toBeNull();
    announcer.update({ ...args, filters, manualRows: before });
    settle(2000);
    expect(heard()).toBeNull();
    counts = { shown: 5, total: 5, loading: true };
    announcer.update({ ...args, filters, manualRows: [{}, {}] });
    settle(2000);
    expect(heard()).toBeNull();
    counts = { shown: 5, total: 5 };
    settle();
    expect(heard()).toBe('5 行');
  });

  it('manualFiltering の親が同じ rows を返し続けたら、待ち切った後に今の件数を読み、次の並べ替えも読む', () => {
    const announcer = createViewChangeAnnouncer();
    const filters = { ...NO_FILTERS, globalText: 'a' };
    const same = [{}];
    announcer.update({ ...args, manualRows: same });
    announcer.update({ ...args, filters, manualRows: same });
    settle(60_000);
    expect(heard()).toBe('60 行');
    root.querySelector('[data-ssg-announcer]')?.remove();
    announcer.update({ ...args, filters, manualRows: same, sort: [{ columnKey: 'price', direction: 'asc' }] });
    settle();
    expect(heard()).toBe('並び替え: 単価(昇順)');
  });

  it('読み込みが終わらないまま待ち切ったら、古い件数は読まない', () => {
    const announcer = createViewChangeAnnouncer();
    const filters = { ...NO_FILTERS, globalText: 'a' };
    announcer.update(args);
    announcer.update({ ...args, filters, busy: true });
    settle(60_000);
    expect(heard()).toBeNull();
  });

  it('並べ替えはバーと同じ文。ツールパネルの中で変えている間は読まない', () => {
    const announcer = createViewChangeAnnouncer();
    announcer.update(args);
    announcer.update({ ...args, sort: [{ columnKey: 'price', direction: 'asc' }] });
    settle();
    expect(heard()).toBe('並び替え: 単価(昇順)');
    const panel = document.body.appendChild(document.createElement('div'));
    panel.className = 'ssg-toolpanel';
    const select = panel.appendChild(document.createElement('select'));
    select.focus();
    root.querySelector('[data-ssg-announcer]')?.remove();
    announcer.update({ ...args, sort: [{ columnKey: 'price', direction: 'desc' }] });
    settle();
    expect(heard()).toBeNull();
  });

  it('外した後は読まない', () => {
    const announcer = createViewChangeAnnouncer();
    announcer.update(args);
    announcer.update({ ...args, filters: { ...NO_FILTERS, globalText: 'a' } });
    announcer.dispose();
    settle();
    expect(heard()).toBeNull();
  });
});