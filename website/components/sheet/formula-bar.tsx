'use client';

// 試作(A シート): 表計算の数式バーに見立てた、ページの場所とリンクの欄。
//   左の「名前のボックス」に短い名前、fx の欄に中身。ドキュメントのページでは、ふだんはページの場所
//   (ガイド › 編集 › フィルハンドル)を出し、見出しを押すとその見出しへのリンク(=HYPERLINK("…#見出し"))と
//   「リンクをコピー」を出す。API の props の表では、選んだ行の名前と説明を出す(lib/sheet-store)。
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';
import { pick, type Lang } from '@/lib/i18n';
import { setSheetFormula, useSheetFormula, type SheetFormula } from '@/lib/sheet-store';
import { InlineMarkdown } from '@/components/sheet/inline-md';

export function FormulaBar({
  lang,
  formula,
  className,
}: {
  lang: Lang;
  formula: SheetFormula;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const detail = formula.detail;

  useEffect(() => {
    setCopied(false);
    setOpen(false);
  }, [formula]);

  return (
    <div className={cn('sheet-formula-bar not-prose relative', className)}>
      <div className="flex min-w-0 items-stretch overflow-hidden rounded-md border border-(--sheet-line-strong) bg-(--sheet-cell) text-[13px]">
        <output
          aria-label={pick(lang, '名前のボックス', 'Name box')}
          className="flex max-w-[40%] flex-none items-center truncate border-e border-(--sheet-line-strong) px-2.5 py-1.5 font-medium tabular-nums"
        >
          {formula.name}
        </output>
        <span aria-hidden className="flex flex-none items-center border-e border-(--sheet-line) px-2.5 italic text-(--sheet-muted)">
          fx
        </span>
        <output
          aria-label={pick(lang, '数式バー', 'Formula bar')}
          className={cn(
            'flex min-w-0 flex-1 items-center px-2.5 py-1.5',
            formula.mono ? 'font-mono text-[12.5px]' : '',
          )}
        >
          {/* 選んだセルが替わったら中身を短くフェードで入れ替える(global.css の .sheet-fx-text)。 */}
          <span key={formula.name} className="sheet-fx-text truncate">
            {formula.text}
            {formula.caret ? <span aria-hidden className="sheet-fx-caret" /> : null}
          </span>
        </output>
        {detail ? (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            className="flex-none border-s border-(--sheet-line) bg-(--sheet-head) px-3 text-xs font-medium text-(--sheet-accent-strong) hover:bg-(--sheet-accent-tint)"
          >
            {open ? pick(lang, '閉じる', 'Close') : pick(lang, '全文', 'Full text')}
          </button>
        ) : null}
        {formula.copyUrl ? (
          <button
            type="button"
            onClick={() => {
              const url = formula.copyUrl;
              if (!url) return;
              navigator.clipboard.writeText(url).then(() => {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              });
            }}
            className="flex-none border-s border-(--sheet-line) bg-(--sheet-head) px-3 text-xs font-medium text-(--sheet-accent-strong) hover:bg-(--sheet-accent-tint)"
          >
            {copied ? pick(lang, 'コピーしました', 'Copied') : pick(lang, 'リンクをコピー', 'Copy link')}
          </button>
        ) : null}
      </div>
      {detail && open ? (
        <div className="sheet-formula-detail absolute inset-x-1 top-full z-20 mt-1 max-h-[40vh] overflow-auto rounded-md border shadow-[0_6px_20px_rgb(0_0_0/0.12)] border-(--sheet-line-strong) bg-(--sheet-cell) px-3 py-2 text-[13px] leading-relaxed [&_code]:rounded [&_code]:bg-(--sheet-band) [&_code]:px-1 [&_code]:font-mono [&_code]:text-[12px] [&_a]:text-(--sheet-accent-strong) [&_a]:underline">
          <InlineMarkdown source={detail} />
        </div>
      ) : null}
    </div>
  );
}

const HEADING_SELECTOR = '#nd-page .prose > h2[id], #nd-page .prose > h3[id]';

function headingRowNumber(target: Element): number {
  const all = Array.from(document.querySelectorAll(HEADING_SELECTOR));
  // ページの名前(h1)を 1 行目、本文の最初の見出しを 2 行目と数える(global.css のカウンターと同じ)。
  return all.indexOf(target) + 2;
}

/** ドキュメントのページの上の数式バー。見出しの選択と URL の # を見張る。 */
export function DocsFormulaBar({
  lang,
  name,
  location,
  pageUrl,
}: {
  lang: Lang;
  /** ページの短い名前(URL の最後の部分)。 */
  name: string;
  /** ページの場所(ガイド › 編集 › フィルハンドル)。 */
  location: string;
  /** ページの絶対 URL(# の前)。 */
  pageUrl: string;
}) {
  const pathname = usePathname();
  const formula = useSheetFormula();

  useEffect(() => {
    let selected: Element | null = null;

    const select = (heading: Element | null) => {
      selected?.removeAttribute('data-sheet-selected');
      selected = heading;
      if (!heading) {
        setSheetFormula(null);
        return;
      }
      heading.setAttribute('data-sheet-selected', '');
      const url = `${pageUrl}#${heading.id}`;
      setSheetFormula({
        name: pick(lang, `${headingRowNumber(heading)} 行目`, `Row ${headingRowNumber(heading)}`),
        text: `=HYPERLINK("${url}")`,
        mono: true,
        copyUrl: url,
      });
    };

    const fromHash = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      const heading = document.getElementById(id);
      if (heading?.matches(HEADING_SELECTOR)) select(heading);
    };

    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const heading = event.target.closest(HEADING_SELECTOR);
      if (heading) select(heading);
    };

    setSheetFormula(null);
    fromHash();
    document.addEventListener('click', onClick);
    window.addEventListener('hashchange', fromHash);
    return () => {
      document.removeEventListener('click', onClick);
      window.removeEventListener('hashchange', fromHash);
      selected?.removeAttribute('data-sheet-selected');
      setSheetFormula(null);
    };
  }, [lang, pageUrl, pathname]);

  return (
    <FormulaBar
      lang={lang}
      formula={formula ?? { name, text: location }}
      className="z-20 -mx-1 bg-fd-background px-1 pb-2 pt-1 md:sticky md:top-0"
    />
  );
}