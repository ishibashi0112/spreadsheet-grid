// 追加(後から読む入口 段 6): 入口 /lazy で後から読む機能が要らない表のハイドレーション(全部入りと同じくサーバーの要素を使い、
//   警告を出さない)。
import { expect, it } from 'vitest';
import { hydrateFixture, stubMatchMedia } from './hydrate';

it('警告を出さずにサーバーの要素を使い、サーバーが描いた行のまま', async () => {
  stubMatchMedia([]);
  const { container, serverRoot, serverHtml, logs } = await hydrateFixture('lazyPlain');
  expect(logs).toEqual([]);
  // サーバーは骨組み(読み込み中)ではなく行を描いている(jsdom とサーバーは幅が 0 なので、中央のペインのセルは描かない =
  //   行は左のペインの行番号で見る)。
  expect(serverHtml).toContain('data-row-key="4"');
  expect(serverHtml).not.toContain('ssg-root--loading');
  expect(container.querySelector('.ssg-root')).toBe(serverRoot);
  expect(container.querySelector('[inert]')).toBeNull();
  expect(container.textContent).toContain('"a" を含む');
  const keys = Array.from(container.querySelectorAll('[data-pane="left"].ssg-body-row'), (row) => row.getAttribute('data-row-key'));
  expect(keys).toEqual(['4', '1', '3', '2']);
});