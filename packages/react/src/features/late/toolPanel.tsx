/* eslint-disable */
// @ts-nocheck 試作
import { createToolPanelController } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/toolPanelController';
import { useToolPanelHost, useToolPanelViewsHost } from '../basicsHost';
const impl = { create: () => createToolPanelController() };
export const toolPanelLate = { useToolPanel: (a) => useToolPanelHost(a, impl), useToolPanelViews: useToolPanelViewsHost };