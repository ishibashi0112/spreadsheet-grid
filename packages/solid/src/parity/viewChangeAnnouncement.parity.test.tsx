// 追加(2.12.0 / アクセシビリティ): 絞り込みと並べ替えの結果の読み上げ(WCAG 4.1.3)を React 版と Solid 版で比べるテストです。
//   いつ読むかの決め方は core の viewChangeAnnouncer.test.ts。
import { beforeAll, describe, expect, it } from 'vitest';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import { expectParity, type ParityContext } from './harness';

type Row = { id: number; name: string; qty: number };

const columns = [
  { key: 'id', title: 'ID', width: 60 },
  { key: 'name', title: '品名', width: 120, filterType: 'text' },
  { key: 'qty', title: '数量', width: 80 },
];
const rows: Row[] = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, name: `品目 ${i + 1}`, qty: i * 10 }));

beforeAll(() => {
  installJsdomLayoutStubs({ width: 800, height: 400 });
});

const announced = () => document.querySelector('[data-ssg-announcer]')?.textContent ?? null;
const settle = (ctx: ParityContext) => ctx.act(() => new Promise<void>((resolve) => setTimeout(resolve, 950)));
const applyState = async (ctx: ParityContext, state: object) => {
  await ctx.act(() => {
    (ctx.handle().applyState as unknown as (next: object) => void)(state);
  });
  await settle(ctx);
};

describe('絞り込みと並べ替えの結果の読み上げ', () => {
  it('絞り込みは行の数、並べ替えはバーと同じ文。最初の状態と列幅では読まない', async () => {
    await expectParity({
      features: ['filtering'],
      props: () => ({
        rows,
        columns,
        rowKeyGetter: (row: Row) => row.id,
        height: 300,
        initialState: { sort: [{ columnKey: 'qty', direction: 'asc' }] },
      }),
      steps: async (ctx) => {
        await settle(ctx);
        expect(announced()).toBeNull();
        await applyState(ctx, { columnWidths: { name: 200 } });
        expect(announced()).toBeNull();
        await applyState(ctx, { filters: { globalText: '品目 1', columnFilters: {} } });
        expect(announced()).toBe('12 行のうち 4 行を表示しています');
        await applyState(ctx, { sort: [{ columnKey: 'name', direction: 'desc' }] });
        const sorted = announced();
        expect(sorted).toContain('品名');
        ctx.log('並べ替え', sorted);
        await applyState(ctx, { filters: { globalText: '', columnFilters: {} } });
        expect(announced()).toBe('12 行を表示しています');
      },
    });
    // 1 つの操作ごとに落ち着くまで(約 1 秒)待つ × 2 つの版。
  }, 20_000);
});