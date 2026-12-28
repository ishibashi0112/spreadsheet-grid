// React 版と Solid 版のアプリで共通の行・列・場面(?s=)。
export const scene = new URLSearchParams(location.search).get('s') ?? 'order';
export const makeRows = (count, label) =>
  Array.from({ length: count }, (_, i) => ({
    id: i,
    name: `${label} ${i}`,
    qty: (i * 7) % 100,
    price: (i * 13) % 1000,
    city: ['東京', '大阪', '名古屋'][i % 3],
  }));
const column = (key, title, extra = {}) => ({ key, title, width: 130, editable: true, filterType: 'text', ...extra });
export const makeColumns = () => [
  column('name', '名前'),
  column('qty', '数量', { filterType: 'number', editor: { type: 'number' } }),
  column('price', '単価', { filterType: 'number', editor: { type: 'number' } }),
  column('city', '都市', { filterType: 'select' }),
  ...Array.from({ length: 10 }, (_, i) => column(`c${i}`, `列 ${i}`, { getValue: (row) => row.id + i, editable: false })),
];
// 場面ごとに変える props(ほかは「行・列・onRowsChange・onColumnsChange・rowKeyGetter・height」だけのふつうの表)。
export const sceneProps = {
  order: {},
  two: {},
  filtered: { initialState: { filters: { columnFilters: { name: { kind: 'text', value: '品目 99' } } } } },
  autosize: { autoSizeColumns: true },
}[scene];