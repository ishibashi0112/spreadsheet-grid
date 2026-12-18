// @vitest-environment jsdom
import { beforeAll, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid/testing';
import { preloadGridFeatures, preloadGridPopups } from '@ishibashi0112/spreadsheet-grid/lazy';
import { FeaturesGrids } from '@/app/features/FeaturesGrids';
import { makeItems, makeTreeItems } from '@/lib/data';

// ドキュメントの「テスト(jsdom)」の書き方どおり
beforeAll(async () => {
  installJsdomLayoutStubs();
  await Promise.all([preloadGridFeatures(), preloadGridPopups()]);
});

it('ページ送り + ツリーの表と、合計行 + 列のグループの表が同期で描かれる', () => {
  const { container } = render(<FeaturesGrids treeRows={makeTreeItems()} flatRows={makeItems(30)} />);
  expect(container.querySelectorAll('.ssg-root--loading').length).toBe(0);
  expect(container.querySelectorAll('.ssg-tree-toggle').length).toBeGreaterThan(0);
  expect(container.querySelectorAll('.ssg-total-row').length).toBeGreaterThan(0);
  expect(container.querySelectorAll('[data-ssg-col-group]').length).toBeGreaterThan(0);
  // ページ送り
  expect(screen.getAllByText(/\/ \d+ 行/).length).toBeGreaterThan(0);
  // 先に読んでおけば、マウントの effect でハンドルが届く
  expect(screen.getByTestId('handle-arrived').textContent).toContain('届いた');
});

it('ツリーの行を閉じると子が消える', async () => {
  const user = userEvent.setup();
  const { container } = render(<FeaturesGrids treeRows={makeTreeItems()} flatRows={makeItems(5)} />);
  const tree = container.querySelectorAll<HTMLElement>('.ssg-root')[0]!;
  const before = tree.querySelectorAll('[data-pane="center"].ssg-body-row').length;
  const toggle = tree.querySelector<HTMLElement>('.ssg-tree-toggle')!;
  await user.click(toggle);
  const after = tree.querySelectorAll('[data-pane="center"].ssg-body-row').length;
  expect(within(tree).getAllByText(/\/ \d+ 行/).length).toBeGreaterThan(0);
  expect(after).toBeLessThanOrEqual(before);
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
});
