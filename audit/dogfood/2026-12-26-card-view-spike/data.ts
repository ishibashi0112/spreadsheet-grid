import type { GridColumn } from '@ishibashi0112/spreadsheet-grid';

export type Item = {
  id: string; name: string; kind: string; shelf: string; book: number; count: number | null; date: string; ok: boolean; memo: string;
  time?: string; tags?: string[]; color?: string; section?: string;
};
const ITEMS = [['六角ボルト M8×30', 'ネジ'], ['六角ナット M8', 'ネジ'], ['平ワッシャー M8', 'ネジ'], ['結束バンド 200mm', '電材'], ['ビニルテープ 黒', '電材'], ['圧着端子 R2-4', '電材'], ['作業手袋 L', '保護具'], ['防じんマスク DS2', '保護具'], ['保護めがね', '保護具'], ['潤滑スプレー', 'ケミカル'], ['パーツクリーナー', 'ケミカル'], ['エポキシ接着剤', 'ケミカル'], ['ドリル刃 6.0mm', '工具'], ['六角レンチ 5mm', '工具'], ['カッター替刃', '工具']] as const;
export const KINDS = ['ネジ', '電材', '保護具', 'ケミカル', '工具'];
const pad = (n: number, w = 2) => String(n).padStart(w, '0');
export const makeRows = (count = 150): Item[] =>
  Array.from({ length: count }, (_, i) => {
    const [name, kind] = ITEMS[(i * 7) % ITEMS.length];
    const book = 12 + ((i * 37) % 180);
    const done = i < 9;
    return {
      id: `P-${pad(1001 + i, 4)}`, name, kind, shelf: `${'ABCDEF'[Math.floor(i / 25) % 6]}-${pad((i % 25) + 1)}`, book,
      count: done ? book + (i === 3 ? -4 : i === 6 ? 2 : 0) : null, date: done ? '2026-12-25' : '', ok: done, memo: i === 3 ? '箱がつぶれていた' : '',
    };
  });
export const columns: GridColumn<Item>[] = [
  { key: 'name', title: '品名', width: 138, pinned: 'left', readOnly: true },
  { key: 'shelf', title: '棚', width: 76, filterType: 'text', editor: { type: 'text' }, validationMode: 'reject', validate: ({ value }) => /^[A-Z]-\d{2}$/.test(String(value ?? '')) || '棚は「A-01」の形で入れてください' },
  { key: 'book', title: '帳簿', width: 76, align: 'right', readOnly: true, filterType: 'number', editor: { type: 'number' } },
  { key: 'count', title: '実数', width: 80, align: 'right', filterType: 'number', validationMode: 'reject', editor: { type: 'number', min: 0, max: 9999, integer: true } },
  { key: 'diff', title: '差', width: 66, align: 'right', readOnly: true, getValue: (row) => (row.count == null ? null : row.count - row.book), valueFormatter: ({ value }) => (value == null ? '' : Number(value) > 0 ? `+${String(value)}` : String(value)) },
  { key: 'kind', title: '分類', width: 100, filterType: 'select', editor: { type: 'select', options: KINDS.map((kind) => ({ value: kind, label: kind })) } },
  { key: 'date', title: '確認日', width: 122, editor: { type: 'date' } },
  { key: 'ok', title: '確認済み', width: 92, editor: { type: 'checkbox' } },
  { key: 'memo', title: 'メモ', width: 180, editor: { type: 'text' } },
  { key: 'id', title: '品番', width: 92, readOnly: true },
];
