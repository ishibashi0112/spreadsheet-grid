// 追加(2.3.0 / ポップアップの差し替え口の 1 回目): renderCalendar へ渡す文脈(月は 1〜12・42 マス・見出し・読み上げの名前・
//   操作の月の読み替え)を固定します。
import { describe, expect, it, vi } from 'vitest';
import { buildCalendarContext, formatCalendarTitle, type CalendarActions } from './calendarContext';
import { DEFAULT_POPUP_LOCALE_TEXT } from './localeTextPopups';
import { DEFAULT_GRID_LOCALE_TEXT } from './localeText';
import { localeTextEn } from '../locales/en';

const TEXTS = { ...DEFAULT_GRID_LOCALE_TEXT, ...DEFAULT_POPUP_LOCALE_TEXT };

const actions = (): CalendarActions => ({
  chooseDay: vi.fn(),
  chooseToday: vi.fn(),
  clear: vi.fn(),
  navigate: vi.fn(),
  drillUp: vi.fn(),
  drillDown: vi.fn(),
  chooseMonth: vi.fn(),
  chooseYear: vi.fn(),
});

const build = (overrides: Partial<Parameters<typeof buildCalendarContext>[0]> = {}) =>
  buildCalendarContext({
    where: 'editor',
    columnKey: 'due',
    view: 'days',
    year: 2026,
    monthIndex: 11,
    selected: '2026-12-21',
    todayKey: '2026-12-02',
    texts: TEXTS,
    actions: actions(),
    ...overrides,
  });

describe('buildCalendarContext', () => {
  it('日の段は 42 マスで、月の外・今日・選んだ日と読み上げの名前が付く', () => {
    const ctx = build();
    expect(ctx).toMatchObject({ where: 'editor', columnKey: 'due', focusable: false, view: 'days', year: 2026, month: 12, title: '2026年 12月' });
    expect(ctx.days).toHaveLength(42);
    expect(ctx.days[0]).toMatchObject({ key: '2026-11-29', day: 29, inMonth: false });
    expect(ctx.days.find((d) => d.key === '2026-12-02')).toMatchObject({ today: true, selected: false });
    expect(ctx.days.find((d) => d.key === '2026-12-21')).toMatchObject({ selected: true, label: '2026年12月21日' });
    expect(ctx.weekdays[0]).toBe('日');
    expect(ctx.texts).toEqual({ previous: '前へ', next: '次へ', changeView: '表示単位を切り替える', today: '今日', clear: 'クリア', back: '← 戻る' });
  });

  it('月の段・年の段のマスと見出し', () => {
    const months = build({ view: 'months' });
    expect(months.title).toBe('2026年');
    expect(months.months.find((m) => m.selected)).toEqual({ value: 12, label: '12月', selected: true });
    const years = build({ view: 'years' });
    expect(years.title).toBe('2016 – 2027');
    expect(years.years.map((y) => y.value)).toEqual([2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027]);
    expect(years.years.find((y) => y.selected)?.value).toBe(2026);
  });

  it('列フィルターの欄はボタンにフォーカスしてよい', () => {
    expect(build({ where: 'filter' }).focusable).toBe(true);
  });

  it('月は 1〜12 で受けて 0 始まりで渡し、範囲の外は寄せる', () => {
    const a = actions();
    const ctx = build({ actions: a });
    ctx.chooseMonth(3);
    ctx.chooseMonth(0);
    ctx.chooseMonth(13);
    expect(a.chooseMonth).toHaveBeenNthCalledWith(1, 2);
    expect(a.chooseMonth).toHaveBeenNthCalledWith(2, 0);
    expect(a.chooseMonth).toHaveBeenNthCalledWith(3, 11);
    ctx.chooseDay('2026-12-24');
    ctx.navigate(-1);
    expect(a.chooseDay).toHaveBeenCalledWith('2026-12-24');
    expect(a.navigate).toHaveBeenCalledWith(-1);
  });

  it('英語の文言', () => {
    const en = { ...TEXTS, ...localeTextEn };
    const ctx = build({ texts: en });
    expect(ctx.title).toBe('December 2026');
    expect(ctx.days.find((d) => d.key === '2026-12-21')?.label).toBe('December 21, 2026');
    expect(formatCalendarTitle('months', 2026, 0, en)).toBe('2026');
  });

  // 追加(別視点の見直し R-低1 / S-中2 / S-低3)。
  it('読めない日のキーと数でない月・年は何もしない、日のキーは YYYY-MM-DD にそろえる', () => {
    const a = actions();
    const ctx = build({ actions: a });
    ctx.chooseDay('あした');
    ctx.chooseDay('2026/12/5');
    ctx.chooseMonth(Number.NaN);
    ctx.chooseYear(Number.NaN);
    ctx.chooseYear(Number.POSITIVE_INFINITY);
    // 型を通さない呼び出し(JavaScript から)を確かめる。
    ctx.navigate(0 as unknown as 1);
    expect(a.chooseDay).toHaveBeenCalledTimes(1);
    expect(a.chooseDay).toHaveBeenCalledWith('2026-12-05');
    expect(a.chooseMonth).not.toHaveBeenCalled();
    expect(a.chooseYear).not.toHaveBeenCalled();
    expect(a.navigate).toHaveBeenCalledWith(1);
  });

  it('同じ操作のオブジェクトなら、作り直しても操作の関数は同じもの(分割代入した関数で描き直さない)', () => {
    const a = actions();
    const first = build({ actions: a });
    const second = build({ actions: a, monthIndex: 10 });
    for (const key of ['chooseDay', 'chooseToday', 'clear', 'navigate', 'drillUp', 'drillDown', 'chooseMonth', 'chooseYear'] as const) {
      expect(second[key]).toBe(first[key]);
    }
    expect(build({ actions: actions() }).chooseDay).not.toBe(first.chooseDay);
  });

  it('前の文脈を渡すと、中身の同じマス・配列・文言を使い回す', () => {
    const a = actions();
    const first = build({ actions: a });
    const same = build({ actions: a, previous: first });
    expect(same.days).toBe(first.days);
    expect(same.months).toBe(first.months);
    expect(same.years).toBe(first.years);
    expect(same.texts).toBe(first.texts);
    // 選んだ日だけが変わる: 配列は新しく、変わらないマスは前のもの。
    const moved = build({ actions: a, previous: first, selected: '2026-12-24' });
    expect(moved.days).not.toBe(first.days);
    const index21 = first.days.findIndex((d) => d.key === '2026-12-21');
    const index24 = first.days.findIndex((d) => d.key === '2026-12-24');
    expect(moved.days[0]).toBe(first.days[0]);
    expect(moved.days[index21]).not.toBe(first.days[index21]);
    expect(moved.days[index21]?.selected).toBe(false);
    expect(moved.days[index24]?.selected).toBe(true);
    // 月を替えると日はすべて替わる。
    const nextMonth = build({ actions: a, previous: first, monthIndex: 0, year: 2027 });
    expect(nextMonth.days[10]).not.toBe(first.days[10]);
  });
});