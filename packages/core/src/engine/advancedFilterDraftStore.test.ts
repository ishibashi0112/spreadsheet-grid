// 追加(1.21.0 / 詳細フィルター): 組み立ての画面の下書きの置き場のテストです。下書きは閉じても残り、元にした詳細フィルターが
//   ほかの所で変わったら捨てること・同じ詳細フィルターの間は同じ元の下書きを返すこと・フォーカスの求めを固定します。
import { describe, expect, it, vi } from 'vitest';
import { createAdvancedFilterDraftStore } from './advancedFilterDraftStore';
import type { AdvancedFilterDraft } from '../logic/advancedFilterDraft';
import type { GridAdvancedFilter } from '../model/gridTypes.unbound';

const filterA: GridAdvancedFilter = { join: 'and', items: [{ columnKey: 'name', filter: { kind: 'text', value: 'a' } }] };
const filterB: GridAdvancedFilter = { join: 'or', items: [{ columnKey: 'name', filter: { kind: 'text', value: 'b' } }] };
const draft = (join: 'and' | 'or'): AdvancedFilterDraft => ({ join, items: [] });

describe('createAdvancedFilterDraftStore', () => {
  it('setDraft は下書きと元の詳細フィルターを控え、変わったときだけ知らせる', () => {
    const store = createAdvancedFilterDraftStore();
    const listener = vi.fn();
    store.subscribe(listener);
    const next = draft('or');
    store.setDraft(next, filterA);
    expect(store.getSnapshot()).toMatchObject({ draft: next, draftApplied: filterA });
    store.setDraft(next, filterA);
    expect(listener).toHaveBeenCalledTimes(1);
    store.setDraft(null, filterA);
    expect(store.getSnapshot()).toMatchObject({ draft: null, draftApplied: null });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('syncApplied: 元にした詳細フィルターと違えば下書きを捨て、同じなら残す', () => {
    const store = createAdvancedFilterDraftStore();
    const listener = vi.fn();
    store.subscribe(listener);
    store.syncApplied(filterA);
    expect(listener).not.toHaveBeenCalled();
    store.setDraft(draft('or'), filterA);
    store.syncApplied(filterA);
    expect(store.getSnapshot().draft).not.toBeNull();
    store.syncApplied(filterB);
    expect(store.getSnapshot().draft).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);
    // 詳細フィルターが無いとき(null)に作った下書きも、外で入ったら捨てる。
    store.setDraft(draft('and'), null);
    store.syncApplied(null);
    expect(store.getSnapshot().draft).not.toBeNull();
    store.syncApplied(filterA);
    expect(store.getSnapshot().draft).toBeNull();
  });

  it('resolveBase は同じ詳細フィルターの間は前に作った下書きを返す(行の id を変えない)', () => {
    const store = createAdvancedFilterDraftStore();
    const build = vi.fn(() => draft('and'));
    const first = store.resolveBase(filterA, build);
    expect(store.resolveBase(filterA, build)).toBe(first);
    expect(build).toHaveBeenCalledTimes(1);
    expect(store.resolveBase(filterB, build)).not.toBe(first);
    expect(build).toHaveBeenCalledTimes(2);
  });

  it('フォーカスの求めは求めるたびに知らせ、画面は 1 回だけ受ける(受けても知らせない。AF5-01)', () => {
    const store = createAdvancedFilterDraftStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    expect(store.takeFocusRequest()).toBe(false);
    store.requestFocus();
    store.requestFocus();
    expect(store.getSnapshot().focusRequest).toBe(2);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(store.takeFocusRequest()).toBe(true);
    expect(store.takeFocusRequest()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    store.requestFocus();
    expect(store.takeFocusRequest()).toBe(true);
  });
});