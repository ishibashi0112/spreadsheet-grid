// 追加(後から読む機能): 差し替えられる受け口(engine/swappable)の単体テストです(update / attach の渡し直し・購読のつなぎ直し・
//   attach の解除の行き先・前の中身の片付け・読み直した側への新しい参照)。
import { describe, it, expect, vi } from 'vitest';
import { createSwappable } from './swappable';

type Controller = {
  update: (args: { value: number }) => void;
  attach: (element: string) => () => void;
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => string;
  dispose: () => void;
  label: string;
};

const createController = (label: string) => {
  const log: string[] = [];
  const listeners = new Set<() => void>();
  const controller: Controller = {
    update: (args) => log.push(`update ${args.value}`),
    attach: (element) => {
      log.push(`attach ${element}`);
      return () => log.push(`detach ${element}`);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => label,
    dispose: () => log.push('dispose'),
    label,
  };
  return { controller, log, listeners };
};

describe('createSwappable', () => {
  it('受け口のメソッドは今の中身へ渡し、差し替えでは最後の update と attach を新しい中身へ渡し直す', () => {
    const inert = createController('inert');
    const real = createController('real');
    const slot = createSwappable(inert.controller);
    const { facade } = slot;
    facade.update({ value: 1 });
    facade.update({ value: 2 });
    facade.attach('root');
    expect(facade.getSnapshot()).toBe('inert');
    expect(facade.label).toBe('inert');
    slot.swap(real.controller);
    // 前の中身は attach を外してから片付ける。新しい中身には最後の update と attach だけを渡す。
    expect(inert.log).toEqual(['update 1', 'update 2', 'attach root', 'detach root', 'dispose']);
    expect(real.log).toEqual(['update 2', 'attach root']);
    expect(facade.getSnapshot()).toBe('real');
    expect(facade.label).toBe('real');
    expect(slot.current()).toBe(real.controller);
  });

  it('差し替える前に受け取った attach の解除は、差し替えた後の中身の attach を外す', () => {
    const inert = createController('inert');
    const real = createController('real');
    const slot = createSwappable(inert.controller);
    const detach = slot.facade.attach('root');
    slot.swap(real.controller);
    detach();
    expect(real.log).toEqual(['attach root', 'detach root']);
    // 外した後の差し替えでは attach し直さない。
    const later = createController('later');
    slot.swap(later.controller);
    expect(later.log).toEqual([]);
  });

  it('購読は新しい中身へつなぎ直し、差し替えたことを知らせる(解除も新しい中身から外れる)', async () => {
    const inert = createController('inert');
    const real = createController('real');
    const slot = createSwappable(inert.controller);
    const listener = vi.fn();
    const unsubscribe = slot.facade.subscribe(listener);
    expect(inert.listeners.size).toBe(1);
    slot.swap(real.controller);
    expect(inert.listeners.size).toBe(0);
    expect(real.listeners.size).toBe(1);
    // 変更(段 9 / R1-01): 知らせるのは今の処理が終わった後(React のシェルは描く途中で差し替えるため)。続けて差し替えても 1 回。
    expect(listener).not.toHaveBeenCalled();
    slot.swap(createController('again').controller);
    await Promise.resolve();
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    expect(real.listeners.size).toBe(0);
  });

  it('知らせる前に解除した購読者には知らせない', async () => {
    const inert = createController('inert');
    const real = createController('real');
    const slot = createSwappable(inert.controller);
    const listener = vi.fn();
    const unsubscribe = slot.facade.subscribe(listener);
    slot.swap(real.controller);
    unsubscribe();
    await Promise.resolve();
    expect(listener).not.toHaveBeenCalled();
  });

  it('差し替えた後に読み直したメソッドは新しい参照(前に読んだ関数も今の中身へ渡す)', () => {
    const inert = createController('inert');
    const real = createController('real');
    const slot = createSwappable(inert.controller);
    const before = slot.facade.getSnapshot;
    expect(slot.facade.getSnapshot).toBe(before);
    slot.swap(real.controller);
    expect(slot.facade.getSnapshot).not.toBe(before);
    expect(before()).toBe('real');
  });

  it('同じ中身への差し替えは何もしない', () => {
    const inert = createController('inert');
    const slot = createSwappable(inert.controller);
    const listener = vi.fn();
    slot.facade.subscribe(listener);
    slot.swap(inert.controller);
    expect(listener).not.toHaveBeenCalled();
    expect(inert.log).toEqual([]);
  });
});