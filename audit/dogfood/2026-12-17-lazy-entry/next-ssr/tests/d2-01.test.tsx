// @vitest-environment jsdom
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid/testing';
import { preloadGridFeatures, preloadGridPopups } from '@ishibashi0112/spreadsheet-grid/lazy';
import { AddLaterGrid } from '@/app/add-later/AddLaterGrid';
import { makeItems } from '@/lib/data';

// D2-01 の再現: 表ができた後に find / trackChanges を足すと、React が描く途中の更新を警告する。
// trackChanges でも同じ警告が出るが、React は同じ部品の組の警告を 1 回しか出さないので、1 つのファイルでは find だけを見る。
// 直ったら it.fails を it へ戻す。
beforeAll(async () => {
  installJsdomLayoutStubs();
  await Promise.all([preloadGridFeatures(), preloadGridPopups()]);
});
afterEach(() => vi.restoreAllMocks());

for (const key of ['find'] as const) {
  it.fails(`後から ${key} を足しても React の警告が出ない`, async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const user = userEvent.setup();
    const { container } = render(<AddLaterGrid initialRows={makeItems(30)} />);
    await user.click(container.querySelector<HTMLElement>(`[data-toggle="${key}"]`)!);
    await waitFor(() => expect(container.querySelector('.ssg-root--loading')).toBeNull());
    const messages = error.mock.calls.map((c) => String(c[0]));
    expect(messages.filter((m) => m.includes('Cannot update a component'))).toEqual([]);
  });
}
