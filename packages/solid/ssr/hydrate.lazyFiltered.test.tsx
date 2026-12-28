// 追加(/lazy の初回を軽くする): 入口 /lazy で、初めから絞り込みのある表のハイドレーション。絞り込む前の行をサーバーで見せないよう、
//   サーバーは骨組みを描き、ブラウザでフィルターの機能を読んでから、絞り込んだ行の表へ移る。
import { expect, it } from 'vitest';
import { flush } from 'solid-js';
import { preloadGridFeatures } from '../src/lazy';
import { hydrateFixture, stubMatchMedia } from './hydrate';

it('サーバーは骨組み、ハイドレーションの後は絞り込んだ行を描く', async () => {
  stubMatchMedia([]);
  await preloadGridFeatures(['filtering']);
  const { container, serverHtml, logs } = await hydrateFixture('lazyFiltered');
  expect(serverHtml).toContain('ssg-root--loading');
  expect(serverHtml).not.toContain('data-row-key="4"');
  await new Promise((resolve) => setTimeout(resolve, 50));
  flush();
  expect(logs).toEqual([]);
  expect(container.querySelector('.ssg-root--loading')).toBeNull();
  expect(container.querySelector('[inert]')).toBeNull();
  expect(container.textContent).toContain('"a" を含む');
  const keys = Array.from(container.querySelectorAll('[data-pane="left"].ssg-body-row'), (row) => row.getAttribute('data-row-key'));
  expect(keys).toEqual(['4', '1', '3', '2']);
});