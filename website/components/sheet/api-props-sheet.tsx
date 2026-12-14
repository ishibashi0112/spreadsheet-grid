'use client';

// 試作(シートの見た目): API リファレンスの props の表を、本物の SpreadsheetGrid で見せる。
//   行はページの Markdown の表から読んだもの(lib/api-props-rows.ts)。名前・型・既定・版で絞り込め、
//   範囲を選んで Ctrl+C すれば Excel へそのまま貼れる。セルを選ぶと上の数式バーに説明が出る。
import { useEffect, useMemo } from 'react';
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import '@ishibashi0112/spreadsheet-grid/style.css';
import type { ApiPropRow } from '@/lib/api-props-rows';
import { pick, type Lang } from '@/lib/i18n';
import { setSheetFormula } from '@/lib/sheet-store';

const getRowKey = (row: ApiPropRow) => row.id;

export function ApiPropsSheet({ lang, rows }: { lang: Lang; rows: ApiPropRow[] }) {
  const columns = useMemo<GridColumn<ApiPropRow>[]>(
    () => [
      {
        key: 'name',
        title: pick(lang, '名前', 'Name'),
        width: 200,
        cellClassName: 'font-mono text-[12.5px]',
      },
      {
        key: 'description',
        title: pick(lang, '説明', 'Description'),
        width: 360,
        flex: 1,
        minWidth: 360,
        cellClassName: 'text-[13px]',
      },
      {
        key: 'type',
        title: pick(lang, '型', 'Type'),
        width: 250,
        cellClassName: 'font-mono text-[12px] text-fd-muted-foreground',
      },
      {
        key: 'defaultValue',
        title: pick(lang, '既定', 'Default'),
        width: 130,
        cellClassName: 'font-mono text-[12px]',
      },
      { key: 'since', title: pick(lang, '版', 'Since'), width: 80, align: 'right' },
    ],
    [lang],
  );

  // ページを離れたら数式バーを見出しの表示へ戻す。
  useEffect(() => () => setSheetFormula(null), []);

  return (
    <section className="not-prose mb-10" aria-label={pick(lang, 'props の一覧(表)', 'Props (sheet)')}>
      <p className="mb-3 max-w-[40em] text-sm leading-7 text-fd-muted-foreground">
        {pick(
          lang,
          `${rows.length} 個の props をこのライブラリの表で並べています。見出しの欄で絞り込み、範囲を選んで Ctrl+C で Excel に貼れます。セルを選ぶと上の数式バーに説明が出ます。下にふつうの表もあります。`,
          `All ${rows.length} props, in this library's own grid. Filter from the header row, select a range and press Ctrl+C to paste into Excel. Select a cell to read its description in the formula bar above. The plain table follows below.`,
        )}
      </p>
      <SpreadsheetGrid<ApiPropRow>
        rows={rows}
        columns={columns}
        rowKeyGetter={getRowKey}
        readOnly
        headerFilters
        theme="class"
        height={520}
        showTopBar={false}
        localeText={lang === 'en' ? localeTextEn : undefined}
        onActiveCellChange={(cell) => {
          if (!cell) return;
          setSheetFormula({
            name: cell.row.name,
            text: cell.row.description,
            detail: cell.row.source,
          });
        }}
      />
    </section>
  );
}