import React, { useRef, useState, StrictMode } from 'react'; import { createRoot } from 'react-dom/client';
const V = {
 '110': () => Promise.all([import('g110'), import('g110/style.css')]),
 '112': () => Promise.all([import('g112'), import('g112/style.css')]),
 '202': () => Promise.all([import('g202'), import('g202/style.css')]),
 '210': () => Promise.all([import('g210'), import('g210/style.css')]),
 '220': () => Promise.all([import('g220'), import('g220/style.css')]),
 '250': () => Promise.all([import('g250'), import('g250/style.css')]),
 '260': () => Promise.all([import('g260'), import('g260/style.css')]),
 '270': () => Promise.all([import('g270'), import('g270/style.css')]),
};
const q = new URLSearchParams(location.search);
const [{ SpreadsheetGrid }] = await V[q.get('v') ?? '270']();
const opts = [{ value: 'a', label: 'あ' }, { value: 'b', label: 'い' }];
const init = () => Array.from({ length: 8 }, (_, i) => ({ id: 'r' + (i + 1), t: 'T' + (i + 1), n: i * 10, o: { id: i, name: 'O' + i }, tags: i % 2 ? ['a'] : [], sel: 'a', d: '2027-01-0' + (i + 1), ck: false }));
const columns = [
  { key: 'id', title: 'ID', width: 60 }, { key: 'o', title: 'OBJ', width: 100, editable: true, valueFormatter: (v) => v?.name ?? '' },
  { key: 'tags', title: 'TAGS', width: 120, editable: true, editor: { type: 'select', multiple: true, options: opts } },
  { key: 't', title: 'TEXT', width: 120, editable: true }, { key: 'n', title: 'NUM', width: 80, editable: true, editor: { type: 'number' } },
  { key: 'sel', title: 'SEL', width: 80, editable: true, editor: { type: 'select', options: opts } }, { key: 'd', title: 'DATE', width: 120, editable: true, editor: { type: 'date' } }, { key: 'ck', title: 'CK', width: 60, editable: true, editor: { type: 'checkbox' } },
];
const extra = q.get('x') ? JSON.parse(q.get('x')) : {};
const key = (r) => r.id;
function App() { const [rows, setRows] = useState(init); const ref = useRef(null); React.useEffect(() => { window.app = { ref, rows, setRows }; });
  return <SpreadsheetGrid ref={ref} rows={rows} onRowsChange={setRows} columns={columns} rowKeyGetter={key} height={360} enableRangeSelection fillHandle trackChanges={{ rows: true }} createRow={() => ({ id: 'n' + Math.random(), t: '', n: null, o: null, tags: [], sel: 'a', d: null, ck: false })} excelShortcuts {...extra} />; }
createRoot(document.getElementById('r')).render(<StrictMode><App /></StrictMode>);
