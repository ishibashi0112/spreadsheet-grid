// gen.cjs が作る。手で直さない
import type { GridColumn } from '@ishibashi0112/spreadsheet-grid';
export type NoteRow = { id: number; note: string | { id: number; text: string } };
const noteColumn: GridColumn<NoteRow> =
{ key: 'note', title: 'メモ', width: 160, parseClipboardValue: (text) => text }
;
export const noteColumns: GridColumn<NoteRow>[] = [noteColumn];
