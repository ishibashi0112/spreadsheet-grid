/* eslint-disable */
// @ts-nocheck 試作
import { createColumnHeaderDragController } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/columnHeaderDragController';
import { useColumnReorderHost } from '../basicsHost';
const impl = { create: () => createColumnHeaderDragController() };
export const columnReorderLate = { useColumnReorder: (a) => useColumnReorderHost(a, impl) };