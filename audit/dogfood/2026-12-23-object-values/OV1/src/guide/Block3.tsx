// gen.cjs が作る。手で直さない
import type { GridColumn } from '@ishibashi0112/spreadsheet-grid';
import type { Task } from './Block1';
// width が必須なので、ガイドのままでは型エラー。Omit で受けて外で足す
const ownerColumn: GridColumn<Task> =
{ key: 'owner', title: '担当', width: 140, editable: false, getValue: (row) => row.owner?.name ?? '' }
;
export const displayColumns: GridColumn<Task>[] = [ownerColumn];
