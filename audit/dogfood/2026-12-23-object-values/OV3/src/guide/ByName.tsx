import { createSignal } from 'solid-js';
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid-solid';
import { TASKS, PEOPLE, common, expose, type Task } from '../support';
const ownerColumn: GridColumn<Task> = {
  key: 'owner',
  title: 'Owner',
  width: 140,
  editable: true,
  filterType: 'set',
  getValue: (row) => row.owner?.name ?? '',
  setValue: (row, value) => {
    const name = String(value ?? '').trim();
    if (name === '') return { ...row, owner: null };
    const owner = PEOPLE.find((person) => person.name === name);
    return owner ? { ...row, owner } : row;
  },
  validate: ({ value }) => !value || PEOPLE.some((person) => person.name === String(value).trim()) || 'This name is not registered',
  validationMode: 'reject',
};
const columns: GridColumn<Task>[] = [{ key: 'title', title: 'Title', width: 200, editable: true }, ownerColumn];
export function ByName() {
  const [rows, setRows] = createSignal<Task[]>(TASKS);
  expose({ rows });
  return <SpreadsheetGrid rows={rows()} onRowsChange={setRows} columns={columns} rowKeyGetter={(row) => row.id} {...common()} />;
}
