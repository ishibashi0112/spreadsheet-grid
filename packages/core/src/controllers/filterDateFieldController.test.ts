// 追加(2.3.0 / ポップアップの差し替え口の 1 回目): 列フィルターの日付の欄の状態と操作(画面の中から移したもの)を固定します。
//   打った文字の確定・読めない文字・カレンダーの開閉と段と年月・日 / 今日 / クリアの確定。
import { describe, expect, it, vi } from 'vitest';
import { createFilterDateFieldController } from './filterDateFieldController';

const NOW = new Date(2026, 11, 21, 9, 30);

const setup = (value = '') => {
  const onCommit = vi.fn<(value: string) => void>();
  const controller = createFilterDateFieldController(() => NOW);
  controller.update({ value, onCommit });
  return { controller, onCommit, snapshot: () => controller.getSnapshot() };
};

describe('filterDateFieldController', () => {
  it('打った文字を読んで確定し、空は条件を消す', () => {
    const { controller, onCommit, snapshot } = setup();
    controller.input('2026/7/1');
    expect(snapshot().editingText).toBe('2026/7/1');
    controller.commitText();
    expect(onCommit).toHaveBeenLastCalledWith('2026-07-01');
    expect(snapshot().editingText).toBeNull();
    controller.input('  ');
    controller.commitText();
    expect(onCommit).toHaveBeenLastCalledWith('');
  });

  it('読めない文字は確定せず、印を付けて打ち続ける(打ち直すと印が消える)', () => {
    const { controller, onCommit, snapshot } = setup();
    controller.input('あした');
    controller.commitText();
    expect(onCommit).not.toHaveBeenCalled();
    expect(snapshot()).toMatchObject({ editingText: 'あした', invalid: true });
    controller.input('2026-12-24');
    expect(snapshot().invalid).toBe(false);
  });

  it('打っていなければ確定しない', () => {
    const { controller, onCommit } = setup('2026-12-01');
    controller.commitText();
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('開くと今の値(無ければ今日)の月の日の段から始まる', () => {
    const empty = setup();
    empty.controller.openPanel();
    expect(empty.snapshot()).toMatchObject({ panelOpen: true, view: 'days', year: 2026, month: 11 });
    const withValue = setup('2025-03-15');
    withValue.controller.drillUp();
    withValue.controller.togglePanel();
    expect(withValue.snapshot()).toMatchObject({ panelOpen: true, view: 'days', year: 2025, month: 2 });
    withValue.controller.togglePanel();
    expect(withValue.snapshot().panelOpen).toBe(false);
  });

  it('前後・段の上下・月と年を選ぶ', () => {
    const { controller, snapshot } = setup('2026-12-21');
    controller.openPanel();
    controller.navigate(1);
    expect(snapshot()).toMatchObject({ year: 2027, month: 0 });
    controller.drillUp();
    expect(snapshot().view).toBe('months');
    controller.navigate(-1);
    expect(snapshot().year).toBe(2026);
    controller.drillUp();
    expect(snapshot().view).toBe('years');
    controller.navigate(1);
    expect(snapshot().year).toBe(2038);
    controller.drillUp();
    expect(snapshot().view).toBe('years');
    controller.chooseYear(2030);
    expect(snapshot()).toMatchObject({ view: 'months', year: 2030 });
    controller.chooseMonth(4);
    expect(snapshot()).toMatchObject({ view: 'days', month: 4 });
    controller.drillUp();
    controller.drillDown();
    expect(snapshot().view).toBe('days');
  });

  it('日・今日・クリアは確定して閉じる', () => {
    const { controller, onCommit, snapshot } = setup('2026-12-21');
    controller.openPanel();
    controller.input('打ちかけ');
    controller.chooseDay('2026-12-25');
    expect(onCommit).toHaveBeenLastCalledWith('2026-12-25');
    expect(snapshot()).toMatchObject({ panelOpen: false, editingText: null, invalid: false });
    controller.openPanel();
    controller.chooseToday();
    expect(onCommit).toHaveBeenLastCalledWith('2026-12-21');
    controller.openPanel();
    controller.clear();
    expect(onCommit).toHaveBeenLastCalledWith('');
    expect(snapshot().panelOpen).toBe(false);
  });

  it('変わらない操作は知らせない', () => {
    const { controller } = setup();
    const listener = vi.fn();
    controller.subscribe(listener);
    controller.closePanel();
    controller.drillDown();
    expect(listener).not.toHaveBeenCalled();
  });
});
