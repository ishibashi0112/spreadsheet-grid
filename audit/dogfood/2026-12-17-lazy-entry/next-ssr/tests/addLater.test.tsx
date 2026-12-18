// @vitest-environment jsdom
import { beforeAll, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid/testing';
import { preloadGridFeatures, preloadGridPopups } from '@ishibashi0112/spreadsheet-grid/lazy';
import { AddLaterGrid } from '@/app/add-later/AddLaterGrid';
import { makeItems } from '@/lib/data';

beforeAll(async () => {
  installJsdomLayoutStubs();
  await Promise.all([preloadGridFeatures(), preloadGridPopups()]);
});

it('直した値を保ったまま、後から合計行とページ送りを足せる', async () => {
  const user = userEvent.setup();
  const rows = makeItems(120);
  const { container } = render(<AddLaterGrid initialRows={rows} />);
  const root = container.querySelector('.ssg-root')!;
  const cell = screen.getByText(rows[0]!.name).closest<HTMLElement>('[role="gridcell"]')!;
  await user.dblClick(cell);
  const input = screen.getByRole('textbox', { name: '品名 を編集' });
  await user.clear(input);
  await user.type(input, '書き換えた{Enter}');
  expect(screen.getByText('書き換えた')).toBeTruthy();

  await user.click(container.querySelector<HTMLElement>('[data-toggle="totalRow"]')!);
  await user.click(container.querySelector<HTMLElement>('[data-toggle="pagination"]')!);
  await waitFor(() => expect(container.querySelectorAll('.ssg-total-row').length).toBeGreaterThan(0));
  expect(screen.getAllByText(/1–50 \/ 120 行/).length).toBeGreaterThan(0);
  // 表は作り直さない(同じ要素)・値は残る
  expect(container.querySelector('.ssg-root')).toBe(root);
  expect(screen.getByText('書き換えた')).toBeTruthy();
});
