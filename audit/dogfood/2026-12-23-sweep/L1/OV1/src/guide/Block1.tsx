// gen.cjs が作る。手で直さない
import { SpreadsheetGrid, type GridColumn, type GridSelectEditorOption } from '@ishibashi0112/spreadsheet-grid';

type Person = { id: number; name: string };
export type Task = { id: number; title: string; owner: Person | null };

export const PEOPLE: Person[] = [
  { id: 1, name: '田中' },
  { id: 2, name: '佐藤' },
  { id: 3, name: '青木' },
];

const OWNER_OPTIONS: GridSelectEditorOption[] = PEOPLE.map((person) => ({ value: String(person.id), label: person.name }));

const columns: GridColumn<Task>[] = [
  { key: 'title', title: '件名', width: 200, editable: true },
  {
    key: 'owner',
    title: '担当',
    width: 140,
    editable: true,
    editor: { type: 'select', options: OWNER_OPTIONS, clipboard: 'label' },
    filterType: 'set',
    filterOptions: OWNER_OPTIONS,
    // 表には id を渡す(並べ替え・絞り込みの値もこれになる)
    getValue: (row) => String(row.owner?.id ?? ''),
    // 書くときは id からオブジェクトを引く。空なら null、知らない id なら元の行のまま
    setValue: (row, value) => {
      if (value === '' || value == null) return { ...row, owner: null };
      const owner = PEOPLE.find((person) => String(person.id) === value);
      return owner ? { ...row, owner } : row;
    },
    valueFormatter: ({ value }) => PEOPLE.find((person) => String(person.id) === value)?.name ?? '',
  },
];

export function Block1({ rows, setRows }: { rows: Task[]; setRows: (rows: Task[]) => void }) {
  return (
    // ---- verbatim ----
<SpreadsheetGrid rows={rows} onRowsChange={setRows} columns={columns} rowKeyGetter={(row) => row.id} globalFilterMatch="both" />
    // ------------------
  );
}
