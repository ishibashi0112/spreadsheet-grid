'use client';

// 追加(2026-12-27 /lite を見つけやすく): トップの「大きさは、使う機能で選べます」の区画。
//   変更(2026-12-28): 書き方を変えずに済む /lazy と、いちばん小さい /lite を並べる。
//   選んだフレームワーク(lib/framework)で、大きさの数字とコードが替わる。Solid 版には /lite の入口が無く、全部入りと
//   同じ入口の createSpreadsheetGrid を使うので、名前も分ける。
//   コードは色付けをサーバーで済ませたものを受け取る(ここで shiki を読み込まない)。
//   大きさ: SpreadsheetGrid は scripts/measure-size.mjs、ほかの表は docs/audits/2026-12-27-size-compare/measure.mjs の値。
//   片方だけ直すと比べられなくなるので、数字を直すときはガイド guides/lite の表と一緒に直す。
import Link from 'next/link';
import type { ReactNode } from 'react';
import { useFramework } from '@/lib/framework';
import type { Framework } from '@/lib/framework-names';
import { withLang, type Lang } from '@/lib/i18n';

type Bar = { label: string; kb: number };

// lazy は表が出るまでに読む分、lazyAll は書かなくても効く 9 つの機能を裏で読み終えたときの合計。
const OWN_KB: Record<Framework, { lite: number; standard: number; lazy: number; lazyAll: number; full: number }> = {
  react: { lite: 142, standard: 176, lazy: 169, lazyAll: 206, full: 320 },
  solid: { lite: 154, standard: 195, lazy: 184, lazyAll: 226, full: 348 },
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

// /lite の呼び名。Solid 版は入口が分かれていないので、関数の名前で呼ぶ。
const LITE_NAME: Record<Framework, string> = { react: '/lite', solid: 'createSpreadsheetGrid' };

const TEXT = {
  ja: {
    heading: '大きさは、使う機能で選べます',
    lead: (kb: number) =>
      `全機能入りの SpreadsheetGrid は、最初に読む JS が約 ${kb}KB です。使う機能だけにして小さくする方法が 2 つあります。props は同じなので、あとから替えられます。`,
    from: (kb: number) => `約 ${kb}KB から`,
    lazyTitle: '書き方はそのまま、自動で小さく',
    lazyBody:
      '機能の登録は要りません。先に表を出して、フィルターや列メニューは裏で読みます。検索やツリーデータなどは、props に書いた表だけが読みます。',
    lazyLink: '読み込むようすを試す',
    lazyGuide: '/lazy の使い方',
    liteTitle: '機能を自分で選んで、いちばん小さく',
    liteBody:
      '機能を足さなくても、100 万行の表示・固定列・選択・編集・コピー・元に戻す・ソートが動きます。ほかは使う分だけ登録します。',
    liteLink: '機能を選んで試す',
    perFeature: '機能ごとの大きさ',
    chart: '最初に読む JS の大きさ',
    own: 'SpreadsheetGrid',
    others: 'ほかの高機能な表',
    lite: '機能なし',
    standard: 'よく使う機能入り',
    lazy: '/lazy',
    full: '全部入り',
    note: 'gzip 後の大きさで、React と solid-js は含みません。2026-12-27 に AG Grid 37.0 / MUI X 9.20 / Handsontable 19.0 を同じ条件で測りました。ほかの表は、それぞれの版の機能をすべて入れた大きさです。入っている機能は表ごとに違い、AG Grid と Handsontable も部品を選ぶと小さくなります。',
    lazyNote: (kb: number) => `/lazy は表が出るまでに読む大きさで、裏で読む分まで含めると約 ${kb}KB です。`,
    solidNote: 'ほかの表は React 用の大きさです。',
    detail: '測り方と内訳',
    detailHash: '#ほかの表と比べる',
    tryHash: '#試してみる',
  },
  en: {
    heading: 'Choose the size to match the features you use',
    lead: (kb: number) =>
      `SpreadsheetGrid with every feature loads about ${kb}KB of JS up front. There are two ways to ship only what you use. The props are the same, so you can switch later.`,
    from: (kb: number) => `from about ${kb}KB`,
    lazyTitle: 'Same code, smaller by itself',
    lazyBody:
      'No features to register. The table appears first, then filters and the column menu load in the background. Things like find or tree data load only for grids whose props use them.',
    lazyLink: 'Watch it load',
    lazyGuide: 'How to use /lazy',
    liteTitle: 'Pick the features yourself for the smallest size',
    liteBody:
      'With no features added you already get a million rows, pinned columns, selection, editing, copy and paste, undo and sorting. Register the rest only where you need it.',
    liteLink: 'Pick features and try it',
    perFeature: 'Size per feature',
    chart: 'JS loaded up front',
    own: 'SpreadsheetGrid',
    others: 'Other full-featured grids',
    lite: 'No extra features',
    standard: 'Common features',
    lazy: '/lazy',
    full: 'Everything',
    note: 'Sizes are gzipped and exclude React and solid-js. AG Grid 37.0, MUI X 9.20 and Handsontable 19.0 were measured the same way on 2026-12-27, each with everything in its edition included. Features differ by grid, and AG Grid and Handsontable also get smaller when you pick modules.',
    lazyNote: (kb: number) =>
      `The /lazy figure is what loads before the table appears; it is about ${kb}KB with the features loaded in the background.`,
    solidNote: 'The other grids are measured for React.',
    detail: 'How we measured',
    detailHash: '#how-it-compares-with-other-grids',
    tryHash: '#try-it',
  },
} satisfies Record<Lang, unknown>;

function BarList({ title, bars, own }: { title: string; bars: Bar[]; own?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-fd-muted-foreground">{title}</p>
      <ul className="mt-2 space-y-2">
        {bars.map((bar) => (
          <li key={bar.label} className="grid gap-x-3 gap-y-0.5 text-sm sm:grid-cols-[11rem_1fr] sm:items-center">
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

function Way({
  name,
  size,
  title,
  body,
  code,
  children,
}: {
  name: string;
  size: string;
  title: string;
  body: string;
  code: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col rounded-xl border border-fd-border p-4 sm:p-5">
      <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs">
        <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">{name}</span>
        <span className="tabular-nums text-fd-muted-foreground">{size}</span>
      </p>
      <h3 className="mt-1 text-sm font-semibold">{title}</h3>
      <p className="mt-1 text-sm leading-relaxed text-fd-muted-foreground">{body}</p>
      <div className="mt-4 mb-4 [&>figure]:my-0">{code}</div>
      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">{children}</div>
    </div>
  );
}

const PRIMARY_LINK = 'rounded-lg border px-4 py-2 font-semibold hover:bg-fd-accent';
const SUB_LINK = 'text-fd-muted-foreground underline underline-offset-4 hover:text-fd-foreground';

export function PickFeatures({
  lang,
  lazyCode,
  liteCode,
}: {
  lang: Lang;
  lazyCode: Record<Framework, ReactNode>;
  liteCode: Record<Framework, ReactNode>;
}) {
  const framework = useFramework();
  const text = TEXT[lang];
  const kb = OWN_KB[framework];
  const lazyGuide = withLang(lang, '/docs/guides/lazy');
  const liteGuide = withLang(lang, '/docs/guides/lite');
  return (
    <section className="border-t" aria-labelledby="pick-features-heading">
      <div className="mx-auto w-full max-w-6xl px-6 py-10">
        <h2 id="pick-features-heading" className="text-lg font-semibold">
          {text.heading}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-fd-muted-foreground">{text.lead(kb.full)}</p>
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <Way name="/lazy" size={text.from(kb.lazy)} title={text.lazyTitle} body={text.lazyBody} code={lazyCode[framework]}>
            <Link href={lazyGuide + text.tryHash} className={PRIMARY_LINK}>
              {text.lazyLink}
            </Link>
            <Link href={lazyGuide} className={SUB_LINK}>
              {text.lazyGuide}
            </Link>
          </Way>
          <Way
            name={LITE_NAME[framework]}
            size={text.from(kb.lite)}
            title={text.liteTitle}
            body={text.liteBody}
            code={liteCode[framework]}
          >
            <Link href={liteGuide + text.tryHash} className={PRIMARY_LINK}>
              {text.liteLink}
            </Link>
            <Link href={withLang(lang, '/docs/api/lite')} className={SUB_LINK}>
              {text.perFeature}
            </Link>
          </Way>
        </div>
        <h3 className="mt-8 text-sm font-semibold">{text.chart}</h3>
        <div className="mt-3 grid gap-x-12 gap-y-5 lg:grid-cols-2">
          <BarList
            own
            title={text.own}
            bars={[
              { label: framework === 'react' ? `/lite ${text.lite}` : text.lite, kb: kb.lite },
              { label: text.lazy, kb: kb.lazy },
              { label: framework === 'react' ? `/lite ${text.standard}` : text.standard, kb: kb.standard },
              { label: text.full, kb: kb.full },
            ]}
          />
          <BarList title={text.others} bars={OTHERS} />
        </div>
        <p className="mt-4 text-xs leading-relaxed text-fd-muted-foreground">
          {text.lazyNote(kb.lazyAll)}
          {lang === 'en' ? ' ' : ''}
          {text.note}
          {lang === 'en' ? ' ' : ''}
          {framework === 'solid' ? text.solidNote + (lang === 'en' ? ' ' : '') : ''}
          <Link href={liteGuide + text.detailHash} className="underline underline-offset-4 hover:text-fd-foreground">
            {text.detail}
          </Link>
        </p>
      </div>
    </section>
  );
}