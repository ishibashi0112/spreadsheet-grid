// @vitest-environment jsdom
import { beforeAll, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid/testing';
import { FeaturesGrids } from '@/app/features/FeaturesGrids';
import { makeItems, makeTreeItems } from '@/lib/data';

// 先に読まないとき: 骨組み → findBy / waitFor で待てる(ドキュメントの「findBy* / waitFor」)
beforeAll(() => {
  installJsdomLayoutStubs();
});

it('骨組みから表に替わり、コールバックの ref が届く', async () => {
  (window as unknown as { __events: string[] }).__events = [];
  const { container } = render(<FeaturesGrids treeRows={makeTreeItems()} flatRows={makeItems(30)} />);
  expect(container.querySelectorAll('.ssg-root--loading').length).toBe(2);
  await waitFor(() => expect(container.querySelectorAll('.ssg-root--loading').length).toBe(0));
  expect(await screen.findAllByText(/\/ \d+ 行/)).not.toHaveLength(0);
  expect(screen.getByTestId('handle-arrived').textContent).toContain('届いた');
  const events = (window as unknown as { __events: { msg: string }[] }).__events.map((e) => e.msg);
  // マウントの effect では null(全部入りではハンドル)
  expect(events).toContain('features:effect ref=null');
});
