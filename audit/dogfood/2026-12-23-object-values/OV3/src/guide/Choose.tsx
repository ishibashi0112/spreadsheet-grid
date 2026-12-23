import { createSignal } from 'solid-js';
import { TASKS, expose } from '../support';
import { SpreadsheetGrid, type GridColumn, type GridSelectEditorOption } from '@ishibashi0112/spreadsheet-grid-solid';

type Person = { id: number; name: string };
type Task = { id: number; title: string; owner: Person | null };

const PEOPLE: Person[] = [
  { id: 1, name: 'Tanaka' },
  { id: 2, name: 'Sato' },
  { id: 3, name: 'Aoki' },
];

const OWNER_OPTIONS: GridSelectEditorOption[] = PEOPLE.map((person) => ({ value: String(person.id), label: person.name }));

const columns: GridColumn<Task>[] = [
  { key: 'title', title: 'Title', width: 200, editable: true },
  {
    key: 'owner',
    title: 'Owner',
    width: 140,
    editable: true,
    editor: { type: 'select', options: OWNER_OPTIONS, clipboard: 'label' },
    filterType: 'set',
    filterOptions: OWNER_OPTIONS,
    // Hand the grid the id (sorting and filtering use it too)
    getValue: (row) => String(row.owner?.id ?? ''),
    // When writing, look the object up by id. Empty becomes null, an unknown id keeps the row
    setValue: (row, value) => {
      if (value === '' || value == null) return { ...row, owner: null };
      const owner = PEOPLE.find((person) => String(person.id) === value);
      return owner ? { ...row, owner } : row;
    },
    valueFormatter: ({ value }) => PEOPLE.find((person) => String(person.id) === value)?.name ?? '',
  },
];


export function Choose() {
  const [rows, setRows] = createSignal<Task[]>(TASKS);
  expose({ rows });
  return (
<SpreadsheetGrid rows={rows()} onRowsChange={setRows} columns={columns} rowKeyGetter={(row) => row.id} globalFilterMatch="both" />
  );
}
