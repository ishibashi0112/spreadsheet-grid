/* eslint-disable */
// @ts-nocheck 試作
import { createColumnMenuController } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/columnMenuController';
import { ColumnMenuPopover } from '../../view/ColumnMenuPopover';
import { BASIC_HOSTS, useColumnMenuHost } from '../basicsHost';
const impl = { create: () => createColumnMenuController() };
export const columnMenuLate = { ...BASIC_HOSTS.columnMenu, useColumnMenu: (a) => useColumnMenuHost(a, impl), ColumnMenuPopover };