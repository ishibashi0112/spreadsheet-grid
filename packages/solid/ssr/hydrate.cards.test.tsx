// カード表示(view="cards")の表のハイドレーション。サーバーもカードの一覧を描き、編集画面はハイドレーションの後に読む。
import { expect, it } from 'vitest';
import { hydrateFixture } from './hydrate';

it('警告を出さずにサーバーの要素を使い、カードの一覧と押すボタンが同じ', async () => {
  const { container, serverRoot, logs } = await hydrateFixture('cards');
  expect(logs).toEqual([]);
  const root = container.querySelector('.ssg-root');
  expect(root).toBe(serverRoot);
  expect(root?.classList.contains('ssg-root--cards')).toBe(true);
  expect(container.querySelectorAll('.ssg-card-button').length).toBeGreaterThan(1);
  expect(container.querySelector('.ssg-body-cell, .ssg-header-cell')).toBeNull();
  expect(document.querySelector('.ssg-card-form')).toBeNull();
});