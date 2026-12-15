'use client';
import { useRef } from 'react';
import type { SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { GridToolbar } from './shared-toolbar';
import type { Deal } from './deals';

export function UseToolbar() {
  const ref = useRef<SpreadsheetGridHandle<Deal>>(null);
  return <GridToolbar grid={ref} />;
}
