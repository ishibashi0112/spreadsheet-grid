import type * as O from 'old'; import type * as N from 'new'
interface Row { id: number; name: string; at: Date; who: { id: number } }
export const a = (x: Omit<O.SpreadsheetGridProps<Row>, 'ref'>): Omit<N.SpreadsheetGridProps<Row>, 'ref'> => x
export const c = (x: O.GridColumn<Row>): N.GridColumn<Row> => x
export const d = (x: N.GridColumn<Row>): O.GridColumn<Row> => x
