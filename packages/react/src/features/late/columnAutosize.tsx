/* eslint-disable */
// @ts-nocheck 試作
import { createColumnAutosizeRunner } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/columnAutosizeRunner';
import { useColumnAutosizeHost } from '../basicsHost';
const impl = { create: () => createColumnAutosizeRunner() };
export const columnAutosizeLate = { useColumnAutosize: (a) => useColumnAutosizeHost(a, impl) };