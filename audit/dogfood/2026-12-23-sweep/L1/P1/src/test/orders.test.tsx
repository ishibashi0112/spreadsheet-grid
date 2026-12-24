// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MantineProvider } from '@mantine/core';
import App from '../App';
import { apiCtl } from '../api';

const renderApp = () =>
  render(
    <MantineProvider>
      <App />
    </MantineProvider>,
  );
const main = () => screen.getByTestId('orders-main');
const app = () => (window as any).__app;
const summary = () => within(main()).getByTestId('summary').textContent;
const centerRow = (key: string) => main().querySelector<HTMLElement>(`[data-pane="center"].ssg-body-row[data-row-key="${key}"]`)!;
const cell = (key: string, col: string) =>
  main().querySelector<HTMLElement>(`.ssg-body-row[data-row-key="${key}"] [data-ssg-col-key="${col}"]`)!;

describe('受注の入力と承認', () => {
  it('2 ページ目の行を行単位で直して保存すると未保存に数える', async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(within(main()).getByRole('button', { name: 'ページ 2' }));
    await waitFor(() => expect(centerRow('L000052')).toBeTruthy());
    await user.dblClick(cell('L000052', 'note'));
    const input = await screen.findByRole('textbox', { name: '備考 を編集' });
    await user.clear(input);
    await user.type(input, '至急で');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(summary()).toContain('未保存 1 行 / 1 セル'));
    expect(app().rows().find((r: any) => r.id === 'L000052').note).toBe('至急で');
  });

  it('行の検査が通らないと保存せず帯にエラーを出す', async () => {
    const user = userEvent.setup();
    renderApp();
    await user.dblClick(cell('L000001', 'orderNo'));
    const input = await screen.findByRole('textbox', { name: '受注番号 を編集' });
    await user.clear(input);
    await user.keyboard('{Enter}');
    const strip = await screen.findByRole('group', { name: '行の編集' });
    expect(within(strip).getByRole('button', { name: '受注番号: 受注番号は必須です' })).toBeInTheDocument();
    expect(app().rows()[0].orderNo).toBe('SO-00001');
  });

  it('Excel の TSV を貼ると名前を値に読み替える', async () => {
    const user = userEvent.setup();
    renderApp();
    act(() => app().setEditMode('cell'));
    const before = app().rows()[2];
    const approver = before.approver === '鈴木' ? '田中' : '鈴木';
    expect(before.status).not.toBe('rejected');
    await user.click(cell('L000003', 'status'));
    await user.paste(`差戻し\t${approver}`);
    await waitFor(() => expect(app().rows()[2].status).toBe('rejected'));
    expect(app().rows()[2].approver).toBe(approver);
    expect(summary()).toContain('未保存 1 行 / 2 セル');
  });

  it('見出しの欄と右クリックの行の挿入', async () => {
    const user = userEvent.setup();
    renderApp();
    const hf = within(main()).getByRole('textbox', { name: '品名 のフィルター' });
    await user.type(hf, 'ギア{Enter}');
    await waitFor(() => expect(within(main()).getByText(/1–50 \/ 279 行/)).toBeInTheDocument());
    act(() => app().setEditMode('cell'));
    const target = main().querySelector<HTMLElement>('[data-pane="center"].ssg-body-row [data-ssg-col-key="customer"]')!;
    await user.pointer({ keys: '[MouseRight]', target });
    await user.click(await screen.findByRole('menuitem', { name: '下に行を挿入' }));
    await waitFor(() => expect(summary()).toContain('追加 1'));
  });

  it('保存すると未保存が 0 になり、送った内容が API に届く', async () => {
    Object.assign(apiCtl, { failRate: 0, minDelay: 0, maxDelay: 0, failNext: false, calls: [] });
    const user = userEvent.setup();
    renderApp();
    act(() => app().setEditMode('cell'));
    await user.click(cell('L000004', 'approver'));
    await user.paste('高橋');
    await waitFor(() => expect(summary()).toContain('未保存 1 行'));
    await user.click(within(main()).getByTestId('save'));
    await waitFor(() => expect(summary()).toContain('未保存 0 行'));
    expect(apiCtl.calls).toHaveLength(1);
    expect((apiCtl.calls[0] as any).update[0]).toMatchObject({ id: 'L000004', columnKeys: ['approver'] });
  });
});
