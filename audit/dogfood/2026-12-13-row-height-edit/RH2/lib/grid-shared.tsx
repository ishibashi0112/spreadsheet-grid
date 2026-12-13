// Shared client-side grid definitions (imported only from 'use client' files).
import type { GridColumn, GridRowHeightContext, GridRowValidationResult } from '@ishibashi0112/spreadsheet-grid/lite';
import { MEMBERS, PROJECTS, STATUSES, type Report } from './data';

const options = (values: string[]) => values.map((v) => ({ value: v, label: v }));

export const sharedColumns: GridColumn<Report>[] = [
  { key: 'id', title: 'No.', width: 64, pinned: 'left', readOnly: true },
  { key: 'date', title: 'Date', width: 120, editor: { type: 'date' } },
  { key: 'member', title: 'Member', width: 190, editor: { type: 'select', options: options(MEMBERS) } },
  { key: 'project', title: 'Project', width: 160, editor: { type: 'select', options: options(PROJECTS) } },
  { key: 'hours', title: 'Hours', width: 80, editor: { type: 'number', min: 0, max: 24 } },
  { key: 'summary', title: 'Summary', width: 360, wrapText: true, editor: { type: 'text', multiline: true } },
  { key: 'status', title: 'Status', width: 120, editor: { type: 'select', options: options(STATUSES) } },
];

export const sharedGetRowHeight = (row: Report, ctx: GridRowHeightContext) => {
  if (ctx.pinned) return 44;
  const len = row.summary.length;
  return len < 60 ? undefined : len < 140 ? 56 : 80;
};

export const sharedValidateRow = (row: Report): GridRowValidationResult => {
  if (row.hours == null || row.hours <= 0) return { hours: 'Enter hours greater than 0' };
  if (row.status !== 'Draft' && !row.summary.trim()) return { summary: 'Summary is required unless the report is a draft' };
  if (row.project === 'Vacation' && row.hours !== 8) return 'Vacation days must be logged as 8 hours';
  return undefined;
};
