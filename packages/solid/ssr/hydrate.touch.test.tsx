// タッチ操作(touch)を書いた表のハイドレーション。指で触れる端末でも、つまみとバーの部品はハイドレーションの後に読む。
import { expect, it } from 'vitest';
import { hydrateFixture, stubMatchMedia } from './hydrate';

it('警告を出さずにサーバーの要素を使い、タッチの印のクラスが同じ', async () => {
  stubMatchMedia(['(any-pointer: coarse)']);
  const { container, serverRoot, logs } = await hydrateFixture('touch');
  expect(logs).toEqual([]);
  const root = container.querySelector('.ssg-root');
  expect(root).toBe(serverRoot);
  expect(root?.classList.contains('ssg-root--touch')).toBe(true);
  expect(container.querySelector('.ssg-touch-handle')).toBeNull();
});