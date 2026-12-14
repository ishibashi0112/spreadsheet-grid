'use client';

// 試作(A シート): トップの「できること」を本物の SpreadsheetGrid で。10 行のうち最初の 3 行だけ埋めておき、
//   選んだ範囲の右下の四角(フィルハンドル)を下へ引くと、続きの機能が埋まる(getFillValue で次の機能を返す)。
//   表が最初に画面へ入ったときだけ、2 行を自動で埋めて見せる(視差効果を減らす設定では動かさない)。
//   隣の動画のセル(FeaturePicture)は、アクティブセルの行か、いま埋まった行の機能を、実物の表の録画で見せる。
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  SpreadsheetGrid,
  type GridCellRef,
  type GridColumn,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { pick, withLang, type Lang } from '@/lib/i18n';
import { FeaturePicture } from './feature-picture';

type Feature = { name: [string, string]; does: [string, string]; guide: string };

// 機能の並び(上から順に埋まる)。説明は「何ができるか」を 1 文で。
const FEATURES: Feature[] = [
  {
    name: ['100 万行の仮想化', 'A million rows, virtualized'],
    does: ['描くのは見えている行と列だけ。100 万行でもスクロールが止まらない。', 'Only the rows and columns in view are drawn, so a million rows still scroll smoothly.'],
    guide: 'large-data',
  },
  {
    name: ['IME に強い編集', 'IME-friendly editing'],
    does: ['変換中の Enter でセルを確定しない。IME をオンのまま打ち始められる。', 'Enter during IME composition never commits the cell, and you can start typing with the IME on.'],
    guide: 'editing',
  },
  {
    name: ['範囲選択とコピー & ペースト', 'Range selection, copy & paste'],
    does: ['Excel と同じ形で写し合える。1 セルを範囲へ貼れば範囲を埋める。', 'Copy to and from Excel as is. Paste one cell into a range to fill the range.'],
    guide: 'selection-clipboard',
  },
  {
    name: ['行グルーピングと集計', 'Row grouping and aggregation'],
    does: ['列の値で行をまとめ、合計や平均をグループの行に出す。', 'Group rows by column values and show sums or averages on the group rows.'],
    guide: 'grouping',
  },
  {
    name: ['ツリーデータ', 'Tree data'],
    does: ['親のキーで行を木にして開閉する。絞り込んでも親の行が付いてくる。', 'Build a tree from parent keys and open or close it. Filtering keeps the parent rows.'],
    guide: 'tree-data',
  },
  {
    name: ['サーバーサイド行モデル', 'Server-side row model'],
    does: ['見えている所だけサーバーから取り、直した値をサーバーへ書き戻す。', 'Fetch only what is in view from the server, and write edited values back.'],
    guide: 'ssrm',
  },
  {
    name: ['変更の追跡と差分の表示', 'Change tracking and diff view'],
    does: ['直したセルに印。前の版と比べて変更・追加・削除を色で見せる。', 'Edited cells get a mark. Compare with an earlier version and color changes, additions and removals.'],
    guide: 'diff-view',
  },
  {
    name: ['見出しのフィルター欄', 'Header filter row'],
    does: ['見出しの下の欄に >1000 や 10..20 と打って絞り込む。', 'Filter by typing >1000 or 10..20 into the row under the headers.'],
    guide: 'header-filters',
  },
  {
    name: ['フィルハンドル', 'Fill handle'],
    does: ['いま引いている右下の四角。連続データかセルのコピーで埋める。', 'The square you are dragging right now. Fills with a series or copies of the cells.'],
    guide: 'fill-handle',
  },
  {
    name: ['行単位の編集', 'Row editing'],
    does: ['1 行をまとめて直し、「保存」か「取消」で確定する。', 'Edit a whole row at once and confirm it with Save or Cancel.'],
    guide: 'row-editing',
  },
];

type Row = { id: number; name: string; does: string; guide: string };

const STARTING_ROWS = 3;
const AUTO_FILL_ROWS = 2;
const getRowKey = (row: Row) => row.id;

function rowsFor(lang: Lang, filled: number): Row[] {
  return FEATURES.map((feature, index) =>
    index < filled
      ? { id: index + 1, name: pick(lang, ...feature.name), does: pick(lang, ...feature.does), guide: feature.guide }
      : { id: index + 1, name: '', does: '', guide: '' },
  );
}

function filledCount(rows: Row[]): number {
  return rows.filter((row) => row.name !== '').length;
}

export function FeatureSheet({ lang }: { lang: Lang }) {
  const [rows, setRows] = useState<Row[]>(() => rowsFor(lang, STARTING_ROWS));
  // 動画のセルに出す行(表の行の番号。0 から)。アクティブセルの行か、いま埋まった行の一番下。
  const [focus, setFocus] = useState(STARTING_ROWS - 1);
  const gridRef = useRef<SpreadsheetGridHandle<Row>>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const filled = filledCount(rows);

  const columns = useMemo<GridColumn<Row>[]>(
    () => [
      { key: 'name', title: pick(lang, '機能', 'Feature'), width: 230 },
      { key: 'does', title: pick(lang, 'できること', 'What it does'), width: 300, flex: 1, minWidth: 240 },
      {
        key: 'guide',
        title: pick(lang, 'ガイド', 'Guide'),
        width: 90,
        editable: false,
        renderCell: ({ value }) =>
          typeof value === 'string' && value !== '' ? (
            <Link
              href={withLang(lang, `/docs/guides/${value}`)}
              draggable={false}
              className="font-medium text-(--sheet-accent-strong) underline underline-offset-2"
            >
              {pick(lang, '読む', 'Read')}
            </Link>
          ) : null,
      },
    ],
    [lang],
  );

  // 埋まった行を選ぶ。下の行から選び、アクティブセルを一番下の行(動画のセルに出す行)に置く。
  const select = (lastRow: number) =>
    gridRef.current?.selectRange({ start: { row: lastRow, col: 0 }, end: { row: 0, col: 2 } });

  // 行を替える。埋まった行が増えたら、動画のセルは増えた一番下の行へ。
  const changeRows = (next: Row[]) => {
    const before = filledCount(rows);
    const after = filledCount(next);
    setRows(next);
    if (after !== before) setFocus(Math.max(after - 1, 0));
  };

  // 最初に埋まっている 3 行を選んでおく(右下の四角が見えるように)。フォーカスは動かさない。
  useEffect(() => {
    select(STARTING_ROWS - 1);
  }, []);

  // 表が最初に画面へ入ったときだけ、2 行を 1 行ずつ埋めて見せる。
  useEffect(() => {
    const box = boxRef.current;
    if (!box || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timers: number[] = [];
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        for (let step = 1; step <= AUTO_FILL_ROWS; step += 1) {
          timers.push(
            window.setTimeout(() => {
              setRows((prev) => (filledCount(prev) === STARTING_ROWS + step - 1 ? rowsFor(lang, STARTING_ROWS + step) : prev));
              setFocus((prev) => Math.max(prev, STARTING_ROWS + step - 1));
              select(STARTING_ROWS + step - 1);
            }, 500 + step * 420),
          );
        }
      },
      { threshold: 0.6 },
    );
    observer.observe(box);
    return () => {
      observer.disconnect();
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [lang]);

  const focusRow = rows[focus];
  const feature = FEATURES[focus];
  const item =
    focusRow && focusRow.name !== '' && feature
      ? { clip: feature.guide, name: focusRow.name, does: focusRow.does, guide: feature.guide }
      : null;

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_24rem] xl:items-start">
      <div ref={boxRef} className="min-w-0">
        <SpreadsheetGrid<Row>
          ref={gridRef}
          rows={rows}
          columns={columns}
          rowKeyGetter={getRowKey}
          onRowsChange={changeRows}
          onActiveCellChange={(cell: GridCellRef<Row> | null) => {
            if (cell) setFocus(cell.row.id - 1);
          }}
          theme="class"
          height={402}
          showTopBar={false}
          highlightChanges
          localeText={lang === 'en' ? localeTextEn : undefined}
          fillHandle={{
            // 下へ引いたら、その行の機能を返す(名前・説明・ガイドの 3 列とも)。ほかの向きは既定のまま。
            getFillValue: ({ column, rowIndex, direction, defaultValue }) => {
              const feature = FEATURES[rowIndex];
              if (direction !== 'down' || !feature) return defaultValue;
              if (column.key === 'name') return pick(lang, ...feature.name);
              if (column.key === 'does') return pick(lang, ...feature.does);
              if (column.key === 'guide') return feature.guide;
              return defaultValue;
            },
          }}
        />
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-fd-muted-foreground">
          <span className="tabular-nums">
            {pick(lang, `10 行のうち ${filled} 行`, `${filled} of 10 rows`)}
          </span>
          <span>
            {filled < FEATURES.length
              ? pick(
                  lang,
                  '選んだ範囲の右下の四角を下へ引くと、続きが埋まります。',
                  'Drag the square at the bottom right of the selection down to fill in the rest.',
                )
              : pick(lang, '全部埋まりました。セルは書き換えもできます(Ctrl+Z で戻せます)。', 'All filled. You can edit the cells too (Ctrl+Z undoes).')}
          </span>
          <span className="ms-auto flex gap-2">
            {filled < FEATURES.length ? (
              <button
                type="button"
                onClick={() => {
                  changeRows(rowsFor(lang, FEATURES.length));
                  select(FEATURES.length - 1);
                }}
                className="rounded-md border border-(--sheet-line-strong) px-3 py-1 text-xs font-medium text-fd-foreground hover:bg-(--sheet-accent-tint)"
              >
                {pick(lang, '残りを埋める', 'Fill the rest')}
              </button>
            ) : null}
            {filled !== STARTING_ROWS ? (
              <button
                type="button"
                onClick={() => {
                  changeRows(rowsFor(lang, STARTING_ROWS));
                  select(STARTING_ROWS - 1);
                }}
                className="rounded-md border border-(--sheet-line-strong) px-3 py-1 text-xs font-medium text-fd-foreground hover:bg-(--sheet-accent-tint)"
              >
                {pick(lang, `${STARTING_ROWS} 行に戻す`, `Back to ${STARTING_ROWS} rows`)}
              </button>
            ) : null}
          </span>
        </div>
      </div>
    <FeaturePicture lang={lang} item={item} rowNumber={focus + 1} />
    </div>
  );
}