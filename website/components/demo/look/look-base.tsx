'use client';

// look-table の「見た目なし」「見た目も部品も自分の」。グリッドの CSS は style.base.css。
import '@ishibashi0112/spreadsheet-grid/style.base.css';
import { LookTable } from './look-table';

export function LookBase() {
  return <LookTable />;
}