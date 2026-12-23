import { act, render } from '@testing-library/react';
import { createRef } from 'react';
import { SpreadsheetGrid, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { createGridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai';
import { findAiGaps, installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid/testing';
import { columns, columnGroups } from './columns';
import { createDeals, type Deal } from './data';

beforeAll(() => { installJsdomLayoutStubs(); });

const mount = async (cols: typeof columns) => {
  const ref = createRef<SpreadsheetGridHandle<Deal>>();
  const { container } = render(
    <SpreadsheetGrid ref={ref} rows={createDeals(10)} columns={cols} columnGroups={columnGroups} rowKeyGetter={(r) => r.id} height={400} enableColumnFilter headerFilters totalRow />,
  );
  const tools = createGridAgentTools({ grid: ref, columns: cols, columnGroups, readRows: true });
  let gaps: Awaited<ReturnType<typeof findAiGaps>> = [];
  await act(async () => { gaps = await findAiGaps(container, tools); });
  return gaps;
};

test('AI に伝わらない所', async () => {
  const gaps = await mount(columns);
  console.log(JSON.stringify(gaps, null, 1));
  expect(gaps).toEqual([]);
});
test('ai を外すと見つかる', async () => {
  const gaps = await mount(columns.map(({ ai: _ai, ...rest }) => rest));
  console.log(JSON.stringify(gaps, null, 1));
  expect(gaps.length).toBeGreaterThan(0);
});
