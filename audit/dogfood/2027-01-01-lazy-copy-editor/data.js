// 受注の登録の画面(React 版と Solid 版で共通の行と列)。
export const makeRows = (count) =>
  Array.from({ length: count }, (_, i) => ({
    id: `R${i}`,
    item: `品目 ${i}`,
    qty: 100 + i,
    state: '受付',
    due: '2026-11-01',
    done: false,
  }));
export const newRow = () => ({ id: `N${Math.random()}`, item: '追加の行', qty: 1, state: '受付', due: '2026-11-01', done: false });
const column = (key, title, extra = {}) => ({ key, title, width: 150, editable: true, ...extra });
export const columns = [
  column('item', '品目'),
  column('qty', '数量', { editor: { type: 'number' } }),
  column('state', '状態', { editor: { type: 'select', options: ['受付', '手配中', '出荷済み'].map((value) => ({ value, label: value })) } }),
  column('due', '納期', { editor: { type: 'date' } }),
  column('done', '確認', { editor: { type: 'checkbox' } }),
];
export const gridProps = { columns, height: 400, rowKeyGetter: (row) => row.id };