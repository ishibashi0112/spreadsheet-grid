// gen.cjs が作る。手で直さない
import type { GridColumn } from '@ishibashi0112/spreadsheet-grid';
import { PEOPLE, type Task } from './Block1';
const ownerColumn: GridColumn<Task> = {
  key: 'owner',
  title: '担当',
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
  validate: ({ value }) => !value || PEOPLE.some((person) => person.name === String(value).trim()) || '登録されていない名前です',
  validationMode: 'reject',
};
export { ownerColumn };
