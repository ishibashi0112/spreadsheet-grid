// 追加(後から読む入口 段 6): 入口 /lazy で後から読む機能(ツリーデータと合計行)が要る表のハイドレーション。サーバーは機能を
//   読まずに骨組みを描く。クライアントで先に読んでおいても、ハイドレーションはサーバーと同じ骨組みで描き(Solid の isHydrating の
//   決まり = 描き終わった後 onSettled でクライアントの値へ移る)、警告を出さずに本物の表へ移る。
import { expect, it } from 'vitest';
import { flush } from 'solid-js';
import { preloadGridFeatures } from '../src/lazy';
import { hydrateFixture, stubMatchMedia } from './hydrate';

it('サーバーは骨組み、ハイドレーションは食い違わずに本物の表へ移る', async () => {
  stubMatchMedia([]);
  await preloadGridFeatures(['treeData', 'totalRow']);
  const { container, serverHtml, logs } = await hydrateFixture('lazyTree');
  expect(serverHtml).toContain('ssg-root--loading');
  expect(serverHtml).not.toContain('営業部');
  // 読み込み済みなので、ハイドレーションの後(onSettled)に本物の表を作る。
  await new Promise((resolve) => setTimeout(resolve, 50));
  flush();
  expect(logs).toEqual([]);
  expect(container.querySelectorAll('.ssg-root')).toHaveLength(1);
  expect(container.querySelector('.ssg-root--loading')).toBeNull();
  expect(container.querySelector('[inert]')).toBeNull();
  const keys = Array.from(container.querySelectorAll('[data-pane="left"].ssg-body-row'), (row) => row.getAttribute('data-row-key'));
  expect(keys).toEqual(['a', 'b', 'c', 'c1']);
  expect(container.querySelector('.ssg-tree-toggle')).not.toBeNull();
  expect(container.querySelector('.ssg-total-row')).not.toBeNull();
});