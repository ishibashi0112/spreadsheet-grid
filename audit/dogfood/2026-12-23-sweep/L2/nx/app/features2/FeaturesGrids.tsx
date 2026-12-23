'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  SpreadsheetGrid,
  preloadGridFeatures,
  type GridColumn,
  type GridColumnGroup,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid/lazy';
import type { Item } from '@/lib/data';
import { logEvent } from '@/lib/events';

// モジュールの先頭で読み始める(ハイドレーションを待たない)
if (typeof window !== 'undefined') void preloadGridFeatures(['pagination', 'treeData', 'totalRow', 'columnGroups']).catch(() => {});

const treeColumns: GridColumn<Item>[] = [
  { key: 'name', title: '名前', width: 220, editor: { type: 'text' } },
  { key: 'category', title: '分類', width: 120 },
  { key: 'qty', title: '数量', width: 100, aggFunc: 'sum', editor: { type: 'number' } },
  { key: 'price', title: '単価', width: 120, valueFormatter: ({ value }) => `${Number(value).toLocaleString()} 円` },
];

const flatColumns: GridColumn<Item>[] = [
  { key: 'id', title: 'ID', width: 80, pinned: 'left' },
  { key: 'name', title: '品名', width: 160 },
  { key: 'category', title: '分類', width: 120 },
  { key: 'qty', title: '数量', width: 100, aggFunc: 'sum' },
  { key: 'price', title: '単価', width: 120, aggFunc: 'avg' },
];

const columnGroups: GridColumnGroup[] = [
  { key: 'item', title: '品目', children: ['name', 'category'] },
  { key: 'num', title: '数値', children: ['qty', 'price'] },
];

const rowKeyGetter = (row: Item) => row.id;
const treeData = { getParentKey: (row: Item) => row.parentId, column: 'name' };

export function FeaturesGrids({ treeRows, flatRows }: { treeRows: Item[]; flatRows: Item[] }) {
  const [rows, setRows] = useState(treeRows);
  const treeRef = useRef<SpreadsheetGridHandle<Item>>(null);
  const [handleArrived, setHandleArrived] = useState(false);

  // 全部入りと同じ書き方: マウントした直後の effect でハンドルを使う(/lazy では骨組みの間は null)
  useEffect(() => {
    logEvent(`features:effect ref=${treeRef.current ? 'handle' : 'null'}`);
    treeRef.current?.selectCell(0, 1);
  }, []);

  // ハンドルが届いたときを知る: コールバックの ref
  const flatRef = useCallback((handle: SpreadsheetGridHandle<Item> | null) => {
    logEvent(`features:flat callback ref=${handle ? 'handle' : 'null'}`);
    if (handle) setHandleArrived(true);
  }, []);

  return (
    <div style={{ display: 'grid', gap: 24 }}>
      <section>
        <h2>ページ送り + ツリーデータ</h2>
        <SpreadsheetGrid
          ref={treeRef}
          rows={rows}
          onRowsChange={setRows}
          columns={treeColumns}
          rowKeyGetter={rowKeyGetter}
          treeData={treeData}
          pagination={{ pageSize: 20 }}
          height={420}
          onPageChange={(page) => logEvent(`features:page ${JSON.stringify(page)}`)}
        />
      </section>
      <section>
        <h2>合計行 + 列のグループ</h2>
        <p data-testid="handle-arrived">ハンドル: {handleArrived ? '届いた' : 'まだ'}</p>
        <SpreadsheetGrid
          ref={flatRef}
          rows={flatRows}
          columns={flatColumns}
          rowKeyGetter={rowKeyGetter}
          totalRow
          columnGroups={columnGroups}
          height={360}
        />
      </section>
    </div>
  );
}
