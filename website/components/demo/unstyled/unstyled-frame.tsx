'use client';

// 見た目を一から作るガイド(guides/unstyled)のデモの iframe の中身。style.css の代わりに style.base.css を読み込み、
// 「見た目なしのまま」と「例の見た目(example-theme.css)を足す」を切り替える。style.base.css はページのすべての
// グリッドに効くので、ドキュメントのページに直接置かず、iframe の別ページ(app/ds-frame/unstyled)で動かす。
// ライト / ダークは <html> の dark クラスで決まるので、グリッドは theme="class" で同じクラスに付いてくる。
import { useMemo, useState } from 'react';
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid';
import '@ishibashi0112/spreadsheet-grid/style.base.css';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import './example-theme.css';
import { trDeep } from '@/lib/demo-text';
import type { Lang } from '@/lib/i18n';
import { EN_WORDS, rowsFor, useFrameLang, type Row } from '../design-systems/shared';

const TEXT = {
  ja: {
    modes: '見た目',
    bare: '見た目なしのまま',
    themed: '例の見た目を足す',
    total: '合計',
    negative: '0 以上で入れてください',
    hint: 'セルを選ぶ・ドラッグで範囲を選ぶ・ダブルクリックで直す・見出しの ⋮ でメニュー、を試せます。',
  },
  en: {
    modes: 'Look',
    bare: 'Unstyled',
    themed: 'With the example look',
    total: 'Total',
    negative: 'Enter 0 or more',
    hint: 'Try selecting cells, dragging a range, double-clicking to edit and the ⋮ menu in a header.',
  },
};

function buildColumns(lang: Lang): GridColumn<Row>[] {
  const text = TEXT[lang];
  // 列の名前と状態の名前(チップの色の表のキー)は、英語のページでは英語にする。
  return trDeep(lang, [
    { key: 'name', title: '品目', width: 170, flex: 1, editable: true, filterType: 'text' },
    {
      key: 'qty',
      title: '数量',
      width: 130,
      align: 'right',
      editable: true,
      editor: { type: 'number' },
      filterType: 'number',
      aggFunc: 'sum',
      conditionalFormat: { dataBar: {} },
      validate: ({ value }) => (typeof value === 'number' && value < 0 ? text.negative : true),
    },
    {
      key: 'status',
      title: '状態',
      width: 120,
      filterType: 'set',
      conditionalFormat: {
        chips: { 有効: 'good', 保留: 'warning', 停止: 'critical' },
      },
    },
    { key: 'owner', title: '担当', width: 110, editable: true, filterType: 'set' },
  ] satisfies GridColumn<Row>[], EN_WORDS);
}

export function UnstyledFrame() {
  const lang = useFrameLang();
  // 言語(iframe の URL の ?lang=en)が分かるまで(ハイドレーションまで)描かない。
  if (lang === null) return null;
  return <UnstyledFrameBody lang={lang} />;
}

function UnstyledFrameBody({ lang }: { lang: Lang }) {
  const text = TEXT[lang];
  const [themed, setThemed] = useState(false);
  const columns = useMemo(() => buildColumns(lang), [lang]);
  const [rows, setRows] = useState<Row[]>(() => {
    const initial = rowsFor(lang);
    // エラーの印が見えるように 1 行だけ負の数にする。
    return initial.map((row, index) => (index === 3 ? { ...row, qty: -5 } : row));
  });

  return (
    <div className="flex min-h-screen flex-col gap-3 bg-fd-background p-3 text-fd-foreground">
      <div role="radiogroup" aria-label={text.modes} className="flex flex-wrap items-center gap-1 text-sm">
        {[
          { value: false, label: text.bare },
          { value: true, label: text.themed },
        ].map((option) => (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={themed === option.value}
            className={`rounded-md border px-3 py-1 ${
              themed === option.value ? 'bg-fd-primary text-fd-primary-foreground' : 'bg-transparent hover:bg-fd-accent'
            }`}
            onClick={() => setThemed(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-fd-muted-foreground">{text.hint}</p>
      <SpreadsheetGrid
        rows={rows}
        columns={columns}
        onRowsChange={setRows}
        rowKeyGetter={(row) => row.id}
        height={360}
        enableRowSelection
        enableGlobalFilter
        totalRow={{ label: text.total }}
        className={themed ? 'my-grid' : undefined}
        localeText={lang === 'en' ? localeTextEn : undefined}
        theme="class"
      />
    </div>
  );
}