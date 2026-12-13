'use client';

// 行単位の編集のデモ(1.20.0): editMode="row" で予定の行をまとめて直し、保存か取消でまとめて決める。
//   validateRow は件名の必須(欄のエラー)・終わりの日が始まりの日より前(行の全体のエラー)・工数の範囲(欄のエラー)。
//   onRowEditStart / onRowEditStop と onRowsChange の回数を下に並べ、ハンドルの stopRowEdit をボタンから呼ぶ。
import { useRef, useState } from 'react';
import {
  SpreadsheetGrid,
  type GridColumn,
  type GridEditMode,
  type GridRowValidationResult,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { pick, type Lang } from '@/lib/i18n';
import { useT } from '@/lib/use-lang';

type Task = { id: number; title: string; owner: string; start: string; end: string; hours: number | null };

const OWNERS_JA = ['佐藤', '鈴木', '高橋', '田中'];
const OWNERS_EN = ['Sato', 'Suzuki', 'Takahashi', 'Tanaka'];

// 2027-01-01 から days 日後の日付('YYYY-MM-DD')。
const dayOf = (days: number) => new Date(Date.UTC(2027, 0, 1 + days)).toISOString().slice(0, 10);

const buildRows = (lang: Lang): Task[] => {
  const titles =
    lang === 'en'
      ? ['Requirements', 'Screen design', 'API design', 'Implementation', 'Testing', 'Release']
      : ['要件の確認', '画面の設計', 'API の設計', '実装', 'テスト', 'リリース'];
  const owners = lang === 'en' ? OWNERS_EN : OWNERS_JA;
  return titles.map((title, i) => ({
    id: i + 1,
    title,
    owner: owners[i % owners.length] ?? '',
    // 1 月 4 日から 5 日ごとに始めて 4 日で終える(月をまたぐ日付も正しく。UTC で数えて時差の影響を受けない)。
    start: dayOf(3 + i * 5),
    end: dayOf(7 + i * 5),
    hours: 8 + i * 4,
  }));
};

const buildColumns = (lang: Lang): GridColumn<Task>[] => [
  { key: 'id', title: pick(lang, '番号', 'No.'), width: 70, align: 'right', editable: false },
  { key: 'title', title: pick(lang, '件名', 'Title'), width: 150, editor: { type: 'text' } },
  {
    key: 'owner',
    title: pick(lang, '担当', 'Owner'),
    width: 110,
    editor: {
      type: 'select',
      options: (lang === 'en' ? OWNERS_EN : OWNERS_JA).map((name) => ({ value: name, label: name })),
    },
  },
  { key: 'start', title: pick(lang, '始まり', 'Start'), width: 130, editor: { type: 'date' } },
  { key: 'end', title: pick(lang, '終わり', 'End'), width: 130, editor: { type: 'date' } },
  { key: 'hours', title: pick(lang, '工数(時間)', 'Hours'), width: 110, align: 'right', editor: { type: 'number' } },
];

const validateTask = (lang: Lang) => (row: Task): GridRowValidationResult => {
  const errors: Record<string, string> = {};
  if (row.title.trim() === '') errors.title = pick(lang, '件名は必須です', 'Title is required');
  if (row.hours === null || row.hours <= 0 || row.hours > 200) {
    errors.hours = pick(lang, '工数は 1〜200 時間にします', 'Hours must be 1–200');
  }
  if (Object.keys(errors).length > 0) return errors;
  if (row.end < row.start) return pick(lang, '終わりの日は始まりの日より後にします', 'The end date must be after the start date');
  return undefined;
};

export function RowEditDemo() {
  const { lang, t } = useT();
  const grid = useRef<SpreadsheetGridHandle<Task>>(null);
  const [rows, setRows] = useState<Task[]>(() => buildRows(lang));
  const [columns] = useState(() => buildColumns(lang));
  const [validateRow] = useState(() => validateTask(lang));
  const [editMode, setEditMode] = useState<GridEditMode>('row');
  const [log, setLog] = useState<string[]>([]);

  const push = (line: string) => setLog((prev) => [line, ...prev].slice(0, 6));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={editMode === 'row'}
            onChange={(event) => setEditMode(event.target.checked ? 'row' : 'cell')}
          />
          {t('行単位の編集(editMode="row")', 'Row editing (editMode="row")')}
        </label>
        <button
          type="button"
          className="rounded-md border px-2 py-1 hover:bg-fd-accent"
          onClick={() => push(`stopRowEdit() → ${String(grid.current?.stopRowEdit() ?? false)}`)}
        >
          {t('保存する(stopRowEdit)', 'Save (stopRowEdit)')}
        </button>
        <button
          type="button"
          className="rounded-md border px-2 py-1 hover:bg-fd-accent"
          onClick={() => push(`stopRowEdit({ cancel: true }) → ${String(grid.current?.stopRowEdit({ cancel: true }) ?? false)}`)}
        >
          {t('取り消す(cancel)', 'Cancel ({ cancel: true })')}
        </button>
      </div>
      <SpreadsheetGrid
        ref={grid}
        rows={rows}
        onRowsChange={(next) => {
          setRows(next);
          push(t('onRowsChange(行を書いた)', 'onRowsChange (row written)'));
        }}
        columns={columns}
        localeText={lang === 'en' ? localeTextEn : undefined}
        rowKeyGetter={(row) => row.id}
        editMode={editMode}
        validateRow={validateRow}
        onRowEditStart={({ rowKey }) => push(`onRowEditStart(rowKey: ${String(rowKey)})`)}
        onRowEditStop={({ rowKey, reason, changed }) =>
          push(`onRowEditStop(rowKey: ${String(rowKey)}, reason: '${reason}', changed: ${String(changed)})`)
        }
        height={300}
        theme="class"
      />
      <div className="text-sm text-fd-muted-foreground">
        {log.length === 0 ? (
          t(
            'セルをダブルクリック(か F2・打ち始め)すると行の編集が始まります。Tab で欄を移り、Enter か「保存」で保存、Esc か「取消」で取り消します。',
            'Double-click a cell (or press F2, or start typing) to start editing the row. Tab moves between fields, Enter or "Save" saves, and Esc or "Cancel" cancels.',
          )
        ) : (
          <pre className="mt-1 max-h-40 overflow-auto rounded-md border bg-fd-muted p-2 text-xs">{log.join('\n')}</pre>
        )}
      </div>
    </div>
  );
}