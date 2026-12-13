// 最小の再現: RH3 の所見(getRowHeight を関数 ↔ undefined で替えると見ていた行がずれる / 圧縮した表で上へ動くとアクティブ行が見出しの下に隠れる)
import { useMemo, useRef, useState } from 'react';
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';

type Row = { id: number; text: string };
const N = Number(new URLSearchParams(location.search).get('n') ?? 30000);
const rows: Row[] = Array.from({ length: N }, (_, i) => ({ id: i + 1, text: i % 3 === 0 ? '長い行' : '短い行' }));
const columns: GridColumn<Row>[] = [
  { key: 'id', title: 'ID', width: 100 },
  { key: 'text', title: '内容', width: 200 },
];
// 3 行に 1 行だけ 84px、ほかは既定(undefined = rowHeight 36)
const varHeight = (row: Row) => (row.text === '長い行' ? 84 : undefined);
const flatHeight = () => undefined;

export function MinRepro() {
  const ref = useRef<SpreadsheetGridHandle<Row>>(null);
  const [mode, setMode] = useState<'var' | 'none' | 'flat'>('var');
  (window as unknown as { __min: typeof ref }).__min = ref;
  const getRowHeight = useMemo(() => (mode === 'var' ? varHeight : mode === 'flat' ? flatHeight : undefined), [mode]);
  return (
    <div style={{ padding: 8 }}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        <button data-testid="jump" onClick={() => ref.current?.scrollToRow(Math.floor(N / 2), { align: 'start' })}>真ん中の行へ</button>
        <button data-testid="var" onClick={() => setMode('var')}>getRowHeight = 関数</button>
        <button data-testid="none" onClick={() => setMode('none')}>getRowHeight = undefined</button>
        <button data-testid="flat" onClick={() => setMode('flat')}>getRowHeight = () =&gt; undefined</button>
        <span data-testid="mode">{mode}</span>
      </div>
      <div style={{ height: 600 }}>
        <SpreadsheetGrid ref={ref} rows={rows} columns={columns} rowKeyGetter={(r) => r.id} height="100%" getRowHeight={getRowHeight} />
      </div>
    </div>
  );
}
