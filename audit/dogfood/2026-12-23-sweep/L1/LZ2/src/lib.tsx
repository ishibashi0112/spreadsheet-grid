import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid/lazy';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { createRoot } from 'react-dom/client';
export function mount(el: HTMLElement) { const rows = Array.from({ length: 30 }, (_, i) => ({ id: i, name: '品目 ' + i, qty: i })); createRoot(el).render(<SpreadsheetGrid rows={rows} columns={[{ key: 'id', title: 'ID', width: 60 }, { key: 'name', title: '品名', width: 200 }]} rowKeyGetter={(r) => r.id} find totalRow height={300} />); }
