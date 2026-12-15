// テストで使う右クリックメニューの params の手作り(1.x の書き方)
import type { GridContextMenuParams } from '@ishibashi0112/spreadsheet-grid';
import type { Deal } from './deals';
import { describeMenu } from './grid-kit';

const row: Deal = {
  id: 'D-1', deal: 'x', company: 'Acme', owner: 'Ben', stage: 'Proposal', amount: 1, closeDate: null, probability: 50, region: 'Japan', notes: '',
};

export const menuParams: GridContextMenuParams<Deal> = {
  target: { type: 'rowHeader', rowIndex: 0, rowKey: 'D-1', row },
  clientX: 10,
  clientY: 20,
  selection: null,
  activeCell: null,
  isTargetSelected: false,
  revertItems: [],
  defaultItems: [],
  selectionRanges: [],
};

export const described = describeMenu(menuParams);
