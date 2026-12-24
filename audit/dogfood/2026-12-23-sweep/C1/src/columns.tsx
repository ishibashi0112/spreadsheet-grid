import type { GridColumn, GridColumnGroup, GridFilterContext } from '@ishibashi0112/spreadsheet-grid';
import { CUSTOMERS, OWNER_OPTIONS, PEOPLE, STATUS_LABELS, STATUS_OPTIONS, TAG_OPTIONS, type Deal, type Status } from './data';

const yen = ({ value }: { value: unknown }) => (value == null || value === '' ? '' : `¥${Number(value).toLocaleString('ja-JP')}`);
type Range = { min: number; max: number };

const ScoreFilter = ({ ctx }: { ctx: GridFilterContext }) => {
  const draft = (ctx.draft ?? { min: 0, max: 100 }) as Range;
  return (
    <div className="my-score w-64 p-2 text-sm">
      <strong>{ctx.title}</strong> <span>{draft.min}〜{draft.max}</span>
      <label className="block">最小<input type="range" aria-label="最小" min={0} max={100} value={draft.min} onChange={(e) => ctx.setDraft({ ...draft, min: Number(e.currentTarget.value) })} /></label>
      <label className="block">最大<input type="range" aria-label="最大" min={0} max={100} value={draft.max} onChange={(e) => ctx.setDraft({ ...draft, max: Number(e.currentTarget.value) })} /></label>
      {ctx.footer}
    </div>
  );
};
const RankFilter = ({ ctx }: { ctx: GridFilterContext }) => {
  const selected = (ctx.value ?? []) as string[];
  return (
    <div className="my-chips flex w-56 flex-wrap gap-1 p-2">
      {ctx.options?.items.map((option) => {
        const on = selected.includes(option.value);
        const next = on ? selected.filter((v) => v !== option.value) : [...selected, option.value];
        return (
          <button key={option.value} type="button" aria-pressed={on} className={`rounded-full border px-2 text-sm ${on ? 'bg-teal-600 text-white' : ''}`} onClick={() => (next.length > 0 ? ctx.apply(next) : ctx.clear())}>
            {option.label}
          </button>
        );
      })}
      <button type="button" className="text-xs underline" onClick={() => ctx.close()}>閉じる</button>
    </div>
  );
};

export const health = (row: Deal) => (row.status === 'lost' ? '終了' : row.score >= 70 ? '順調' : row.score >= 30 ? '注意' : '危険');

export const columns: GridColumn<Deal>[] = [
  { key: 'id', title: '案件番号', width: 100, readOnly: true, pinned: 'left', filterType: 'text' },
  {
    key: 'title', title: '案件名', width: 190, editable: true, filterType: 'textSet', headerFilter: { operators: true },
    validate: ({ value }) => String(value ?? '').length <= 40 || '40 文字までです',
  },
  { key: 'status', title: '状態', width: 100, editable: true, editor: { type: 'select', options: STATUS_OPTIONS, clipboard: 'label' }, filterType: 'set', filterOptions: STATUS_OPTIONS, valueFormatter: ({ value }) => STATUS_LABELS[value as Status] ?? '', conditionalFormat: { chips: { won: 'good', lost: 'critical', quote: 'info', lead: 'neutral' } } },
  {
    key: 'owner', title: '担当', width: 130, editable: true,
    editor: { type: 'select', options: OWNER_OPTIONS, clipboard: 'label', search: true },
    filterType: 'set', filterOptions: OWNER_OPTIONS,
    getValue: (row) => String(row.owner?.id ?? ''),
    setValue: (row, value) => {
      if (value === '' || value == null) return { ...row, owner: null };
      const owner = PEOPLE.find((p) => p.id === value);
      return owner ? { ...row, owner } : row;
    },
    valueFormatter: ({ value }) => PEOPLE.find((p) => p.id === value)?.name ?? '',
  },
  {
    key: 'customer', title: '顧客', width: 130, editable: true, filterType: 'set',
    getValue: (row) => row.customer?.name ?? '',
    setValue: (row, value) => {
      const name = String(value ?? '').trim();
      if (name === '') return { ...row, customer: null };
      const customer = CUSTOMERS.find((c) => c.name === name);
      return customer ? { ...row, customer } : row;
    },
    validate: ({ value }) => !value || CUSTOMERS.some((c) => c.name === String(value).trim()) || '登録されていない顧客です',
    validationMode: 'reject',
  },
  {
    key: 'rank', title: 'ランク', width: 90, editable: false, getValue: (row) => row.customer?.rank ?? '',
    filterType: 'custom', collectFilterOptions: true,
    filterFn: (row, filter) => ((filter as { value: string[] }).value).includes(row.customer?.rank ?? ''),
    filterValueFormatter: (value) => (value as string[]).join('・'),
    renderFilter: (ctx) => <RankFilter ctx={ctx} />,
    ai: { hint: '顧客のランク(A が上)', filter: { description: 'ランクのどれか', schema: { type: 'array', items: { type: 'string', enum: ['A', 'B', 'C'] } } } },
  },
  // getValue / setValue を書いていないオブジェクトの列(2.7.0 の守りを見る)
  { key: 'partner', title: '代理店', width: 130, editable: true, valueFormatter: ({ value }) => (value as Deal['partner'])?.name ?? '' },
  { key: 'tags', title: 'タグ', width: 170, editable: true, editor: { type: 'select', options: TAG_OPTIONS, multiple: true }, filterType: 'set' },
  { key: 'qty', title: '数量', width: 90, align: 'right', editable: true, editor: { type: 'number', min: 0, integer: true }, filterType: 'numberSet', aggFunc: 'sum' },
  { key: 'price', title: '単価', width: 110, align: 'right', editable: true, editor: { type: 'number', min: 0 }, filterType: 'numberSet', valueFormatter: yen, aggFunc: 'avg' },
  { key: 'amount', title: '金額', width: 130, align: 'right', editable: false, getValue: (row) => (row.qty ?? 0) * (row.price ?? 0), filterType: 'numberSet', valueFormatter: yen, aggFunc: 'sum', conditionalFormat: { dataBar: {} } },
  {
    key: 'score', title: '確度', width: 100, align: 'right', editable: true, editor: { type: 'number', min: 0, max: 100 }, validationMode: 'reject',
    filterType: 'custom',
    filterFn: (row, filter) => { const v = (filter as { value: Range }).value; return row.score >= v.min && row.score <= v.max; },
    filterValueFormatter: (value) => `${(value as Range).min}〜${(value as Range).max}`,
    renderFilter: (ctx) => <ScoreFilter ctx={ctx} />,
    conditionalFormat: { colorScale: { min: 0, max: 100 } },
    ai: { filter: { description: '確度の範囲(両端を含む)', schema: { type: 'object', properties: { min: { type: 'number' }, max: { type: 'number' } }, required: ['min', 'max'] } } },
  },
  {
    key: 'health', title: '健全度', width: 100, editable: false, getValue: (row) => row.score,
    renderCell: ({ row }) => <span className="my-health inline-flex items-center gap-1 rounded bg-slate-100 px-1 text-xs dark:bg-slate-700"><i className={`h-2 w-2 rounded-full ${row.score >= 70 ? 'bg-green-500' : row.score >= 30 ? 'bg-amber-500' : 'bg-red-500'}`} />{health(row)}</span>,
    ai: { hint: '確度と状態から決まる', read: health },
  },
  { key: 'due', title: '期限', width: 120, editable: true, editor: { type: 'date' }, filterType: 'dateSet' },
  { key: 'visitAt', title: '訪問', width: 160, editable: true, editor: { type: 'datetime', defaultTime: '10:00', timeInput: true }, filterType: 'dateSet' },
  { key: 'done', title: '完了', width: 70, align: 'center', editable: true, editor: { type: 'checkbox' }, filterType: 'set' },
  { key: 'approved', title: '承認', width: 80, editable: false, renderCell: ({ row }) => (row.approved ? '✔ 承認済' : '未承認'), ai: { read: (row) => (row.approved ? '承認済' : '未承認') } },
];

export const columnGroups: GridColumnGroup[] = [
  { key: 'who', title: '関係者', children: ['owner', 'customer', 'rank', 'partner'], collapsible: { keep: ['customer'] } },
  { key: 'money', title: '金額', children: ['qty', 'price', 'amount'], collapsible: { keep: ['amount'] } },
  { key: 'plan', title: '予定', children: ['due', 'visitAt'] },
];
