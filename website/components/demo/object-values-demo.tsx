'use client';

// 値がオブジェクトの列のデモ(2.7.0): 担当は行に { id, name } で持ち、getValue / setValue で id とオブジェクトを行き来する。
//   書かない列に切り替えると、貼り付けた文字は止められて元のオブジェクトが残る。下に行の実際の値を出す。
import { useMemo, useState } from 'react';
import { SpreadsheetGrid, type GridColumn, type GridSelectEditorOption } from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { useT } from '@/lib/use-lang';
import type { Lang } from '@/lib/i18n';

type Person = { id: number; name: string };
type Task = { id: number; title: string; owner: Person | null };

const WORDS = {
  ja: { names: ['田中', '佐藤', '青木', '鈴木'], titles: ['見積もりの確認', '図面の修正', '部品の手配', '納期の調整', '検査の立ち会い'] },
  en: { names: ['Tanaka', 'Sato', 'Aoki', 'Suzuki'], titles: ['Check the quote', 'Fix the drawing', 'Order parts', 'Adjust the due date', 'Attend the inspection'] },
} satisfies Record<Lang, unknown>;

const makeData = (lang: Lang) => {
  const people: Person[] = WORDS[lang].names.map((name, index) => ({ id: index + 1, name }));
  const rows: Task[] = WORDS[lang].titles.map((title, index) => ({ id: index + 1, title, owner: people[index] ?? null }));
  return { people, rows };
};

export function ObjectValuesDemo() {
  const { lang, t } = useT();
  const data = useMemo(() => makeData(lang), [lang]);
  const [rows, setRows] = useState<Task[]>(data.rows);
  const [mapped, setMapped] = useState(true);

  const columns = useMemo<GridColumn<Task>[]>(() => {
    const options: GridSelectEditorOption[] = data.people.map((person) => ({ value: String(person.id), label: person.name }));
    const title = t('担当', 'Owner');
    return [
      { key: 'title', title: t('件名', 'Title'), width: 200, editable: true },
      mapped
        ? {
            key: 'owner',
            title,
            width: 140,
            editable: true,
            editor: { type: 'select', options, clipboard: 'label' },
            filterType: 'set',
            filterOptions: options,
            getValue: (row) => String(row.owner?.id ?? ''),
            setValue: (row, value) => {
              if (value === '' || value == null) return { ...row, owner: null };
              const owner = data.people.find((person) => String(person.id) === value);
              return owner ? { ...row, owner } : row;
            },
            valueFormatter: ({ value }) => data.people.find((person) => String(person.id) === value)?.name ?? '',
          }
        : {
            key: 'owner',
            title,
            width: 140,
            editable: true,
            // 空のセルには文字がそのまま入るので、文字も見せる(守れるのは値がオブジェクトのセルだけ)。
            valueFormatter: ({ value }) => (typeof value === 'string' ? value : ((value as Person | null)?.name ?? '')),
          },
    ];
  }, [data, mapped, lang]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-1">
          <input type="radio" name="object-values" checked={mapped} onChange={() => setMapped(true)} />
          {t('getValue / setValue を書く', 'With getValue / setValue')}
        </label>
        <label className="flex items-center gap-1">
          <input type="radio" name="object-values" checked={!mapped} onChange={() => setMapped(false)} />
          {t('getValue / setValue を書かない', 'Without getValue / setValue')}
        </label>
        <button type="button" className="rounded-md border border-fd-border px-2 py-1" onClick={() => setRows(data.rows)}>
          {t('元に戻す', 'Reset')}
        </button>
      </div>
      <SpreadsheetGrid
        rows={rows}
        columns={columns}
        onRowsChange={setRows}
        rowKeyGetter={(row) => row.id}
        height={260}
        theme="class"
        globalFilterMatch="both"
        localeText={lang === 'en' ? localeTextEn : undefined}
      />
      <pre className="m-0 overflow-x-auto rounded-md border border-fd-border p-2 text-xs">
        {rows.map((row) => `${row.id}: owner = ${JSON.stringify(row.owner)}`).join('\n')}
      </pre>
    </div>
  );
}