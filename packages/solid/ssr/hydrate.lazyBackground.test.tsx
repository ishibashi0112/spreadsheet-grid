// 追加(2.8.0): 入口 /lazy で、待たずに描く機能だけの表のハイドレーション(サーバーが行を描き、サーバーの要素を使い、後から機能が
//   届いても表を作り直さず警告も出さない)。
import { expect, it } from 'vitest';
import { flush } from 'solid-js';
import { hydrateFixture, stubMatchMedia } from './hydrate';

it('警告を出さずにサーバーの要素を使い、機能が届いても同じ表のまま', async () => {
  stubMatchMedia([]);
  const { container, serverRoot, serverHtml, logs } = await hydrateFixture('lazyBackground');
  expect(serverHtml).toContain('data-row-key="4"');
  expect(serverHtml).not.toContain('ssg-root--loading');
  expect(container.querySelector('[inert]')).toBeNull();
  await new Promise((resolve) => setTimeout(resolve, 500));
  flush();
  expect(container.querySelector('.ssg-root')).toBe(serverRoot);
  const keys = Array.from(container.querySelectorAll('[data-pane="left"].ssg-body-row'), (row) => row.getAttribute('data-row-key'));
  expect(keys.length).toBeGreaterThan(0);
  expect(logs).toEqual([]);
});