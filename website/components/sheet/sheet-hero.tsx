'use client';

// 試作(A シート): トップの最初の画面を 1 枚のシートに見立てる。
//   上に数式バー(名前のボックス + fx)、その下に列の文字 A〜F、左に行番号。1 行目が見出し、2 行目が説明、
//   3 行目がはじめる / StackBlitz / インストール。どのセルも A〜F を結合した 1 つのセルなので、中に縦の線は引かない。
//   セル(か行番号)を押すとそのセルを選び、選んだ枠が滑って移り、数式バーにその中身が出る。
//   最初の 1 回だけ、数式バーに見出しを打ち込む(視差効果を減らす設定では打たずに全部出す)。
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { FormulaBar } from '@/components/sheet/formula-bar';
import { cn } from '@/lib/cn';
import { useFramework } from '@/lib/framework';
import { pick, type Lang } from '@/lib/i18n';

const COLUMNS = ['A', 'B', 'C', 'D', 'E', 'F'];
const INSTALL = {
  react: 'npm install @ishibashi0112/spreadsheet-grid',
  solid: 'npm install @ishibashi0112/spreadsheet-grid-solid',
} as const;
const TYPED_KEY = 'ssg-sheet-hero-typed';

export function SheetHero({
  lang,
  heading,
  lead,
  actions,
}: {
  lang: Lang;
  heading: [string, string];
  lead: string;
  actions: ReactNode;
}) {
  const framework = useFramework();
  const headingText = heading.join(lang === 'en' ? ' ' : '');
  const [selected, setSelected] = useState(0);
  // 打ち込みの進み(null = 打ち込まない / 打ち終えた)。サーバーと最初の描画は全部の文字を出す。
  const [typed, setTyped] = useState<number | null>(null);
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<{ top: number; height: number; moved: boolean } | null>(null);

  const cells = [
    { text: headingText, mono: false },
    { text: lead, mono: false },
    { text: INSTALL[framework], mono: true },
  ];

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    try {
      if (sessionStorage.getItem(TYPED_KEY)) return;
      sessionStorage.setItem(TYPED_KEY, '1');
    } catch {
      // 保存できないブラウザでは毎回打つ。
    }
    const chars = Array.from(headingText);
    let count = 0;
    setTyped(0);
    const timer = window.setInterval(() => {
      count += 1;
      if (count > chars.length) {
        window.clearInterval(timer);
        setTyped(null);
        return;
      }
      setTyped(count);
    }, 55);
    return () => window.clearInterval(timer);
  }, [headingText]);

  // 選んだセルの枠の位置(行の高さが変わる = 幅が変わる・フォントが読めたときも合わせ直す)。
  useLayoutEffect(() => {
    const row = rowRefs.current[selected];
    const body = bodyRef.current;
    if (!row || !body) return;
    const place = () =>
      setFrame((prev) => ({ top: row.offsetTop, height: row.offsetHeight, moved: prev !== null }));
    place();
    const observer = new ResizeObserver(place);
    observer.observe(body);
    return () => observer.disconnect();
  }, [selected]);

  const current = cells[selected] ?? cells[0];
  const formulaText =
    selected === 0 && typed !== null ? Array.from(headingText).slice(0, typed).join('') : current.text;

  return (
    <div className="sheet-hero overflow-hidden rounded-lg border border-(--sheet-line-strong) bg-(--sheet-cell) shadow-[0_1px_0_var(--sheet-line)]">
      <FormulaBar
        lang={lang}
        className="border-b border-(--sheet-line-strong) bg-(--sheet-head) p-1.5"
        formula={{
          name: `A${selected + 1}`,
          text: formulaText,
          mono: current.mono,
          caret: selected === 0 && typed !== null,
        }}
      />
      {/* 列の文字。選んだセルは A〜F の結合なので、どれも選んだ色にする。 */}
      <div aria-hidden className="flex border-b border-(--sheet-line-strong) bg-(--sheet-head) text-[11px] text-(--sheet-muted)">
        <div className="w-10 flex-none border-e border-(--sheet-line-strong) sm:w-14" />
        {COLUMNS.map((letter) => (
          <div
            key={letter}
            className="flex-1 border-e border-(--sheet-line) py-1 text-center font-medium text-(--sheet-accent-strong) last:border-e-0"
          >
            {letter}
          </div>
        ))}
      </div>
      <div ref={bodyRef} className="relative">
        {[
          <h1
            key="heading"
            className="text-[2rem] font-bold leading-[1.2] tracking-tight sm:text-5xl sm:leading-[1.15]"
          >
            <span className="inline-block">{heading[0]}</span>
            {lang === 'en' ? ' ' : null}
            <span className="inline-block">{heading[1]}</span>
          </h1>,
          <p key="lead" className="max-w-[40em] text-[15px] leading-[1.9] text-fd-muted-foreground">
            {lead}
          </p>,
          <div key="actions" className="[&>div:first-child]:mt-0">
            {actions}
          </div>,
        ].map((content, index) => (
          <div
            key={index}
            ref={(node) => {
              rowRefs.current[index] = node;
            }}
            className="flex border-b border-(--sheet-line) last:border-b-0"
            onPointerDown={(event) => {
              // ボタンやリンクを押したときも、そのセルを選んだことにする(押した操作はそのまま)。
              if (event.button === 0) setSelected(index);
            }}
          >
            <button
              type="button"
              aria-label={pick(lang, `${index + 1} 行目を選ぶ`, `Select row ${index + 1}`)}
              aria-pressed={selected === index}
              onClick={() => setSelected(index)}
              className={cn(
                'flex w-10 flex-none items-center justify-center border-e border-(--sheet-line-strong) text-[11px] tabular-nums transition-colors sm:w-14',
                selected === index
                  ? 'bg-(--sheet-accent-tint) font-bold text-(--sheet-accent-strong)'
                  : 'bg-(--sheet-head) text-(--sheet-muted) hover:text-fd-foreground',
              )}
            >
              {index + 1}
            </button>
            <div className={cn('min-w-0 flex-1 px-4 sm:px-6', index === 0 ? 'pb-4 pt-6 sm:pt-8' : 'py-4')}>
              {content}
            </div>
          </div>
        ))}
        {frame ? (
          <div
            aria-hidden
            className={cn(
              'sheet-hero-frame pointer-events-none absolute end-1.5 start-10 border-2 border-(--sheet-accent) sm:start-14',
              frame.moved ? 'transition-[top,height] duration-200 ease-out motion-reduce:transition-none' : '',
            )}
            // 最後の行では右下の四角が枠の外で切れないよう、枠の下を少し上げる。
            style={{ top: frame.top - 1, height: frame.height + 1 - (selected === 2 ? 5 : 0) }}
          >
            <span className="absolute -bottom-[4px] -end-[4px] size-[7px] border border-(--sheet-cell) bg-(--sheet-accent)" />
          </div>
        ) : null}
      </div>
    </div>
  );
}