'use client';

// look-table の「既定のまま」「部品を差し替える」。グリッドの CSS は style.css。
import '@ishibashi0112/spreadsheet-grid/style.css';
import { LookTable } from './look-table';

export function LookStandard() {
  return <LookTable />;
}