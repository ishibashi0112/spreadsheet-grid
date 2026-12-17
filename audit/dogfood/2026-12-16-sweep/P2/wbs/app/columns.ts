import type { GridColumn, GridColumnGroup, GridSelectEditorOption } from '@ishibashi0112/spreadsheet-grid/lite';
import type { Person, Task } from './lib/types';

const TEAM_OPTIONS: GridSelectEditorOption[] = ['Platform', 'Web', 'Mobile', 'Data', 'QA'].map((t) => ({ value: t, label: t }));
const STATUS_OPTIONS: GridSelectEditorOption[] = [
  { value: 'todo', label: 'To do' },
  { value: 'doing', label: 'In progress' },
  { value: 'review', label: 'In review' },
  { value: 'done', label: 'Done' },
];
const TAG_OPTIONS: GridSelectEditorOption[] = ['frontend', 'backend', 'infra', 'ux', 'security', 'perf', 'docs', 'bug'].map((t) => ({
  value: t,
  label: t,
}));

export const columns: GridColumn<Task>[] = [
  { key: 'wbs', title: 'WBS', width: 90, pinned: 'left', filterType: 'text' },
  { key: 'name', title: 'Task', width: 340, pinned: 'left', editable: true, filterType: 'text' },
  {
    key: 'team',
    title: 'Team',
    width: 100,
    editable: true,
    spanRows: true,
    filterType: 'set',
    editor: { type: 'select', options: TEAM_OPTIONS },
  },
  {
    key: 'owner',
    title: 'Owner',
    width: 150,
    editable: true,
    spanRows: true,
    filterType: 'set',
    groupLabel: 'formatted',
    editor: {
      type: 'select',
      options: [],
      loadOptions: async ({ query, signal }) => {
        const response = await fetch(`/api/people?q=${encodeURIComponent(query)}`, { signal });
        const people: Person[] = await response.json();
        return people.map((p) => ({ value: p.id, label: p.name, description: `${p.id} · ${p.team}` }));
      },
      fillRow: (option) => ({ ownerName: option.label }),
    },
    valueFormatter: ({ row }) => row?.ownerName ?? '',
  },
  { key: 'start', title: 'Start', width: 120, editable: true, filterType: 'dateSet', editor: { type: 'date' } },
  {
    key: 'due',
    title: 'Due',
    width: 150,
    editable: true,
    filterType: 'text',
    editor: { type: 'datetime', defaultTime: '18:00', timeInput: true },
  },
  {
    key: 'estimate',
    title: 'Estimate (h)',
    width: 110,
    align: 'right',
    editable: true,
    filterType: 'numberSet',
    aggFunc: 'sum',
    editor: { type: 'number', min: 0 },
  },
  {
    key: 'status',
    title: 'Status',
    width: 110,
    editable: true,
    filterType: 'set',
    editor: { type: 'select', options: STATUS_OPTIONS },
    valueFormatter: ({ value }) => STATUS_OPTIONS.find((o) => o.value === value)?.label ?? '',
  },
  {
    key: 'tags',
    title: 'Tags',
    width: 170,
    editable: true,
    filterType: 'set',
    editor: { type: 'select', multiple: true, options: TAG_OPTIONS },
  },
  {
    key: 'description',
    title: 'Description',
    width: 280,
    editable: true,
    wrapText: true,
    filterType: 'text',
    editor: { type: 'text', multiline: true },
  },
];

export const columnGroups: GridColumnGroup[] = [
  { key: 'task', title: 'Task', children: ['wbs', 'name'] },
  { key: 'assignment', title: 'Assignment', children: ['team', 'owner'] },
  { key: 'schedule', title: 'Schedule', collapsible: { keep: ['estimate'] }, children: ['start', 'due', 'estimate'] },
  { key: 'details', title: 'Details', children: ['status', 'tags', 'description'] },
];

export const getRowHeight = (row: Task) => (row.description.length > 120 ? 72 : row.description.length > 40 ? 52 : undefined);
export const rowKeyGetter = (row: Task) => row.id;
export const treeData = { getParentKey: (row: Task) => row.parentId, column: 'name', defaultOpenDepth: 2 } as const;

