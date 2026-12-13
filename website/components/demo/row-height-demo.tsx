'use client';

// 行ごとの高さのデモ(1.20.0): getRowHeight でメモの長さから行の高さを決め、メモの列は wrapText で折り返す。
//   上の固定行(お知らせ)も ctx.pinned で高くする。「30 万行にする」で高さの合計がブラウザの要素の高さの上限を超える表にして、
//   縮めて写しても末尾まで届くこと・キー操作がずれないことを見せる。メモを書き換えると、その行の高さだけが変わる。
import { useCallback, useMemo, useState } from 'react';
import {
  SpreadsheetGrid,
  type GridColumn,
  type GridRowHeightContext,
} from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { useT } from '@/lib/use-lang';
import { pick, type Lang } from '@/lib/i18n';

type Ticket = { id: number; subject: string; owner: string; note: string };

const NOTES_JA = [
  '',
  '見積もりを送付済み。',
  '先方の担当が替わったため、来週の打ち合わせで改めて要件を確認する。',
  '納品物の一部に差し替えが必要。差し替えの範囲は 3 章と付録。先方の確認が取れしだい作業に入り、金曜までに再提出する予定。',
  '請求書の宛名を変更。',
  '問い合わせの内容: ログインできない。パスワードの再発行で解決。同じ内容の問い合わせが今週 3 件目なので、案内の文を見直す。\n担当から一言: 画面の文言も変えたい。',
];
const NOTES_EN = [
  '',
  'Quote sent.',
  'Their contact person changed, so we will confirm the requirements again at next week’s meeting.',
  'Part of the delivery needs replacing: chapter 3 and the appendix. Work starts once they confirm, and we plan to resubmit by Friday.',
  'Changed the addressee on the invoice.',
  'Inquiry: cannot log in. Solved by resetting the password. This is the third such inquiry this week, so we will review the help text.\nNote from the owner: I want to change the screen text too.',
];
const SUBJECTS_JA = ['見積もり', '打ち合わせ', '納品', '請求', '問い合わせ', '契約の更新'];
const SUBJECTS_EN = ['Quote', 'Meeting', 'Delivery', 'Invoice', 'Inquiry', 'Contract renewal'];
const OWNERS_JA = ['佐藤', '鈴木', '高橋', '田中', '伊藤'];
const OWNERS_EN = ['Sato', 'Suzuki', 'Takahashi', 'Tanaka', 'Ito'];

const SMALL = 40;
const LARGE = 300_000;

// 値は番号から決める(開くたびに変わらないように)。
const buildRows = (lang: Lang, count: number): Ticket[] => {
  const notes = lang === 'en' ? NOTES_EN : NOTES_JA;
  const subjects = lang === 'en' ? SUBJECTS_EN : SUBJECTS_JA;
  const owners = lang === 'en' ? OWNERS_EN : OWNERS_JA;
  const rows: Ticket[] = new Array(count);
  for (let i = 0; i < count; i += 1) {
    rows[i] = {
      id: i + 1,
      subject: subjects[i % subjects.length] ?? '',
      owner: owners[(i * 7) % owners.length] ?? '',
      note: notes[(i * 5 + (i >> 3)) % notes.length] ?? '',
    };
  }
  return rows;
};

// メモの長さで高さを決める(短いメモは rowHeight のまま = undefined)。
const heightOf = (note: string): number | undefined => {
  const lines = note.split('\n').length - 1;
  const length = note.length + lines * 30;
  if (length > 80) return 96;
  if (length > 30) return 60;
  return undefined;
};

// 大きな表では行のキーの関数を描くたびに作らない(並びを作り直さないように)。
const rowKeyOf = (row: Ticket) => row.id;

const ROW_HEIGHT = 36;
const MAX_BODY_PX = 15_000_000;

export function RowHeightDemo() {
  const { lang, t } = useT();
  const [count, setCount] = useState(SMALL);
  const [rows, setRows] = useState<Ticket[]>(() => buildRows(lang, SMALL));
  const [byNote, setByNote] = useState(true);
  const [wrap, setWrap] = useState(true);

  const columns = useMemo<GridColumn<Ticket>[]>(
    () => [
      { key: 'id', title: pick(lang, '番号', 'No.'), width: 90, align: 'right' },
      { key: 'subject', title: pick(lang, '件名', 'Subject'), width: 130, editor: { type: 'text' } },
      { key: 'owner', title: pick(lang, '担当', 'Owner'), width: 100, editor: { type: 'text' } },
      {
        key: 'note',
        title: pick(lang, 'メモ', 'Note'),
        width: 340,
        wrapText: wrap,
        editor: { type: 'text', multiline: true },
      },
    ],
    [lang, wrap],
  );

  // 行のオブジェクトの外の値(byNote)で変わるので、useCallback の依存に入れる(変えるとすべての行を引き直す)。
  const getRowHeight = useCallback(
    (row: Ticket, ctx: GridRowHeightContext) => {
      if (ctx.pinned === 'top') return 60;
      return byNote ? heightOf(row.note) : undefined;
    },
    [byNote],
  );

  const pinnedTopRows = useMemo<Ticket[]>(
    () => [
      {
        id: 0,
        subject: pick(lang, 'お知らせ', 'Notice'),
        owner: '—',
        note: pick(
          lang,
          '固定行の高さも getRowHeight で決めます(ctx.pinned が "top")。メモの列は wrapText で折り返します。',
          'Pinned row heights come from getRowHeight too (ctx.pinned is "top"). The note column wraps with wrapText.',
        ),
      },
    ],
    [lang],
  );

  // 高さの合計(論理の本体の高さ)。15,000,000px を超えると、グリッドはスクロールの位置を縮めて写す。
  const totalHeight = useMemo(() => {
    let total = 0;
    for (const row of rows) total += (byNote ? heightOf(row.note) : undefined) ?? ROW_HEIGHT;
    return total;
  }, [rows, byNote]);

  const switchCount = (next: number) => {
    setCount(next);
    setRows(buildRows(lang, next));
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={byNote} onChange={(event) => setByNote(event.target.checked)} />
          {t('メモの長さで行を高くする(getRowHeight)', 'Make rows taller by note length (getRowHeight)')}
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={wrap} onChange={(event) => setWrap(event.target.checked)} />
          {t('メモを折り返す(wrapText)', 'Wrap the notes (wrapText)')}
        </label>
        <button
          type="button"
          className="rounded-md border px-2 py-1 hover:bg-fd-accent"
          onClick={() => switchCount(count === SMALL ? LARGE : SMALL)}
        >
          {count === SMALL ? t('30 万行にする', 'Use 300,000 rows') : t('40 行に戻す', 'Back to 40 rows')}
        </button>
      </div>
      <SpreadsheetGrid
        rows={rows}
        onRowsChange={setRows}
        columns={columns}
        localeText={lang === 'en' ? localeTextEn : undefined}
        rowKeyGetter={rowKeyOf}
        rowHeight={ROW_HEIGHT}
        getRowHeight={getRowHeight}
        pinnedTopRows={pinnedTopRows}
        height={380}
        theme="class"
      />
      <div className="text-sm text-fd-muted-foreground">
        {t(
          `${rows.length.toLocaleString()} 行・高さの合計 ${totalHeight.toLocaleString()}px`,
          `${rows.length.toLocaleString()} rows, total height ${totalHeight.toLocaleString()}px`,
        )}
        {totalHeight > MAX_BODY_PX
          ? t(
              '(15,000,000px を超えるので、スクロールの位置を縮めて写しています。Ctrl+End で最後の行へ届きます)',
              ' (over 15,000,000px, so the scroll position is scaled down. Ctrl+End reaches the last row)',
            )
          : t('(メモを書き換えると、その行の高さだけが変わります)', ' (edit a note and only that row’s height changes)')}
      </div>
    </div>
  );
}