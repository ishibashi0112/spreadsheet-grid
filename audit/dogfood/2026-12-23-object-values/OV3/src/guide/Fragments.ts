import type { GridColumn } from '@ishibashi0112/spreadsheet-grid-solid';
import type { Project, Task } from '../support';
export const displayColumns: GridColumn<Task>[] = [
{ key: 'owner', title: 'Owner', width: 140, editable: false, getValue: (row) => row.owner?.name ?? '' }
];
export const noteColumns: GridColumn<Project>[] = [
{ key: 'note', title: 'Note', width: 160, parseClipboardValue: (text) => text }
];
