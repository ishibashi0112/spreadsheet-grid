'use client';

// 追加(2026-12-27 /lite を見つけやすく): トップの「必要な機能だけを足していく」の区画。
//   選んだフレームワーク(lib/framework)で、大きさの数字とコードが替わる。Solid 版には /lite の入口が無く、同じ入口の
//   createSpreadsheetGrid を使うので、文も分ける。
//   コードは色付けをサーバーで済ませたものを受け取る(ここで shiki を読み込まない)。
//   大きさ: SpreadsheetGrid は scripts/measure-size.mjs、ほかの表は docs/audits/2026-12-27-size-compare/measure.mjs の値。
//   片方だけ直すと比べられなくなるので、数字を直すときはガイド guides/lite の表と一緒に直す。
import Link from 'next/link';
import type { ReactNode } from 'react';
import { useFramework } from '@/lib/framework';
import type { Framework } from '@/lib/framework-names';
import { withLang, type Lang } from '@/lib/i18n';

type Bar = { label: string; kb: number };

const OWN_KB: Record<Framework, { lite: number; standard: number; lazy: number; full: number }> = {
  react: { lite: 142, standard: 176, lazy: 202, full: 320 },
  solid: { lite: 154, standard: 195, lazy: 220, full: 348 },
};

// 小さい順。無料版と有料版で入っている機能が違うので、版の名前まで出す。
const OTHERS: Bar[] = [
  { label: 'MUI X Community', kb: 240 },
  { label: 'MUI X Premium', kb: 339 },
  { label: 'AG Grid Community', kb: 377 },
  { label: 'Handsontable', kb: 693 },
  { label: 'AG Grid Enterprise', kb: 822 },
];
const MAX_KB = Math.max(...OTHERS.map((bar) => bar.kb));

const TEXT = {
  ja: {
    heading: '必要な機能だけを、足していけます',
    lead: (kb: number) =>
      `使う機能だけを選んで、自分の表を組み立てられます。機能を足さない約 ${kb}KB の状態でも、100 万行の表示・固定列・選択・編集・コピー・元に戻す・ソートが動きます。検索やツリーデータ、サーバーからの取得は、使う分だけ足してください。`,
    tryIt: '機能を選んで試す',
    lazy: (kb: number) => `書き方を変えずに小さくする(/lazy、約 ${kb}KB から)`,
    perFeature: '機能ごとの大きさ',
    chart: '最初に読む JS の大きさ',
    own: 'SpreadsheetGrid',
    others: 'ほかの高機能な表',
    lite: '機能なし',
    standard: 'よく使う機能入り',
    full: '全部入り',
    note: 'gzip 後の大きさで、React と solid-js は含みません。2026-12-27 に AG Grid 37.0 / MUI X 9.20 / Handsontable 19.0 を同じ条件で測りました。ほかの表は、それぞれの版の機能をすべて入れた大きさです。入っている機能は表ごとに違い、AG Grid と Handsontable も部品を選ぶと小さくなります。',
    solidNote: 'ほかの表は React 用の大きさです。',
    detail: '測り方と内訳',
    detailHash: '#ほかの表と比べる',
    tryHash: '#試してみる',
  },
  en: {
    heading: 'Start small and add only what you need',
    lead: (kb: number) =>
      `Build your own grid from just the features you use. With none added, at about ${kb}KB, you already get a million rows, pinned columns, selection, editing, copy and paste, undo and sorting. Add find, tree data or server-side rows only where you need them.`,
    tryIt: 'Pick features and try it',
    lazy: (kb: number) => `Make it smaller without changing your code (/lazy, from about ${kb}KB)`,
    perFeature: 'Size per feature',
    chart: 'JS loaded up front',
    own: 'SpreadsheetGrid',
    others: 'Other full-featured grids',
    lite: 'No extra features',
    standard: 'Common features',
    full: 'Everything',
    note: 'Sizes are gzipped and exclude React and solid-js. AG Grid 37.0, MUI X 9.20 and Handsontable 19.0 were measured the same way on 2026-12-27, each with everything in its edition included. Features differ by grid, and AG Grid and Handsontable also get smaller when you pick modules.',
    solidNote: 'The other grids are measured for React.',
    detail: 'How we measured',
    detailHash: '#how-it-compares-with-other-grids',
    tryHash: '#try-it',
  },
} satisfies Record<Lang, unknown>;

function BarList({ title, bars, own }: { title: string; bars: Bar[]; own?: boolean }) {
  return (
    <div className="mt-4">
      <p className="text-xs font-medium text-fd-muted-foreground">{title}</p>
      <ul className="mt-2 space-y-2">
        {bars.map((bar) => (
          <li key={bar.label} className="grid gap-x-3 gap-y-0.5 text-sm sm:grid-cols-[9.5rem_1fr] sm:items-center">
            <span className={own ? 'font-medium' : 'text-fd-muted-foreground'}>{bar.label}</span>
            <span className="flex items-center gap-2">
              <span
                aria-hidden
                className={
                  'h-3 shrink-0 rounded-r transition-[width] duration-300 motion-reduce:transition-none ' +
                  (own ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-fd-muted-foreground/40 dark:bg-fd-muted-foreground/60')
                }
                // 右の数字(最大 5 文字ほど)の場所を除いた幅に、いちばん大きい表が収まるようにする
                style={{ width: `calc((100% - 4rem) * ${(bar.kb / MAX_KB).toFixed(4)})` }}
              />
              <span className={'tabular-nums whitespace-nowrap ' + (own ? 'font-medium' : 'text-fd-muted-foreground')}>{bar.kb}KB</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PickFeatures({ lang, code }: { lang: Lang; code: Record<Framework, ReactNode> }) {
  const framework = useFramework();
  const text = TEXT[lang];
  const kb = OWN_KB[framework];
  const guide = withLang(lang, '/docs/guides/lite');
  return (
    <section className="border-t" aria-labelledby="pick-features-heading">
      <div className="mx-auto grid w-full max-w-6xl gap-x-12 gap-y-8 px-6 py-10 lg:grid-cols-2">
        <div className="min-w-0">
          <h2 id="pick-features-heading" className="text-lg font-semibold">
            {text.heading}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-fd-muted-foreground">{text.lead(kb.lite)}</p>
          <div className="my-5 [&>figure]:my-0">{code[framework]}</div>
          <div className="flex flex-col items-start gap-3 text-sm">
            <Link href={guide + text.tryHash} className="rounded-lg border px-4 py-2 font-semibold hover:bg-fd-accent">
              {text.tryIt}
            </Link>
            <Link
              href={withLang(lang, '/docs/guides/lazy')}
              className="text-fd-muted-foreground underline underline-offset-4 hover:text-fd-foreground"
            >
              {text.lazy(kb.lazy)}
            </Link>
            <Link
              href={withLang(lang, '/docs/api/lite')}
              className="text-fd-muted-foreground underline underline-offset-4 hover:text-fd-foreground"
            >
              {text.perFeature}
            </Link>
          </div>
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">{text.chart}</h3>
          <BarList
            own
            title={text.own}
            bars={[
              { label: text.lite, kb: kb.lite },
              { label: text.standard, kb: kb.standard },
              { label: text.full, kb: kb.full },
            ]}
          />
          <BarList title={text.others} bars={OTHERS} />
          <p className="mt-4 text-xs leading-relaxed text-fd-muted-foreground">
            {text.note}
            {lang === 'en' ? ' ' : ''}
            {framework === 'solid' ? text.solidNote + (lang === 'en' ? ' ' : '') : ''}
            <Link href={guide + text.detailHash} className="underline underline-offset-4 hover:text-fd-foreground">
              {text.detail}
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}