// 最小の再現: 縮めない表で、背の高い関数 → 低い関数に切り替えると見ていた行から外れる
// (今のスクロール位置が新しい高さの合計より下のとき)
import { useRef, useState } from 'react';
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';

type Row = { id: number; text: string };
const N = Number(new URLSearchParams(location.search).get('n') ?? 30000);
const rows: Row[] = Array.from({ length: N }, (_, i) => ({ id: i + 1, text: `行 ${i + 1}` }));
const columns: GridColumn<Row>[] = [
  { key: 'id', title: 'ID', width: 100 },
  { key: 'text', title: '内容', width: 200 },
];
const tall = () => 100;
const short = () => 40;

export function MinSwitch() {
  const ref = useRef<SpreadsheetGridHandle<Row>>(null);
  const [mode, setMode] = useState<'tall' | 'short'>('tall');
  (window as unknown as { __min: typeof ref }).__min = ref;
  return (
    <div style={{ padding: 8 }}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        <button data-testid="jump" onClick={() => ref.current?.scrollToRow(Math.floor(N / 2), { align: 'start' })}>真ん中の行へ</button>
        <button data-testid="tall" onClick={() => setMode('tall')}>ゆったり(100px)</button>
        <button data-testid="short" onClick={() => setMode('short')}>コンパクト(40px)</button>
        <span data-testid="mode">{mode}</span>
      </div>
      <div style={{ height: 600 }}>
        <SpreadsheetGrid ref={ref} rows={rows} columns={columns} rowKeyGetter={(r) => r.id} height="100%" getRowHeight={mode === 'tall' ? tall : short} />
      </div>
    </div>
  );
}
