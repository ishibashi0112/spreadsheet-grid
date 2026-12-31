'use client';

// 追加(2026-12-31): トップの「操作は表に任せて、見た目と部品は自分のものに」の区画。見た目なし(unstyled)から作れることと、
//   部品を自分のコンポーネントに差し替えられることを、同じ表の 4 つの状態で見せる(ユーザーが選んだ見本の案 A)。
//   表は iframe の別ページ(app/ds-frame/look・look-base)。style.css と style.base.css はどちらもページのすべての
//   グリッドに効くので、トップのほかの表と混ぜない。iframe は初めて選んだときに置き、その後は隠すだけにする
//   (選び直しても、試した編集が残る)。
//   「すべて差し替えられる」とは書かない(標準のフィルター画面・ツールパネル・ツールチップの中身は差し替えられない)。
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { useFramework } from '@/lib/framework';
import type { Framework } from '@/lib/framework-names';
import { withLang, type Lang } from '@/lib/i18n';

export type LookMode = 'standard' | 'parts' | 'bare' | 'own';

const MODES: readonly LookMode[] = ['standard', 'parts', 'bare', 'own'];
const FRAME: Record<LookMode, string> = {
  standard: '/ds-frame/look',
  parts: '/ds-frame/look',
  bare: '/ds-frame/look-base',
  own: '/ds-frame/look-base',
};

type ModeText = { label: string; body: string; links: { label: string; href: string }[] };

const TEXT: Record<
  Lang,
  { heading: string; lead: string; modes: string; frame: (label: string) => string; kept: string; keptBody: string; mode: Record<LookMode, ModeText> }
> = {
  ja: {
    heading: '操作は表に任せて、見た目と部品は自分のものに',
    lead: '既定のままでも、部品だけ差し替えても、見た目なし(unstyled)から作っても、同じ表です。',
    modes: '見た目と部品',
    frame: (label) => `見本の表(${label})`,
    kept: 'どれを選んでも、表の操作は変わりません。',
    keptBody: 'キー操作、日本語入力、コピーと貼り付け、入力の検査、元に戻す、100 万行のスクロールは表が受け持ちます。',
    mode: {
      standard: {
        label: '既定のまま',
        body: 'CSS を 1 つ読み込めば、そのまま使えます。色だけ変えるときは CSS 変数で。',
        links: [
          { label: '色を変える', href: '/docs/guides/theming' },
          { label: 'デザインシステムに合わせる', href: '/docs/guides/design-systems' },
        ],
      },
      parts: {
        label: '部品を差し替える',
        body: 'セル、見出し、候補、カレンダー、メニュー、バーを、自分のコンポーネントで描けます。必要な所だけで構いません。',
        links: [
          { label: 'セルとバーを描く', href: '/docs/guides/customization' },
          { label: 'メニューやカレンダーを描く', href: '/docs/guides/popup-slots' },
        ],
      },
      bare: {
        label: '見た目なし',
        body: '線も文字の飾りも付いていない表から始められます。選択の枠やエラーの印は残るので、この状態でも操作できます。',
        links: [{ label: '見た目を一から作る(unstyled)', href: '/docs/guides/unstyled' }],
      },
      own: {
        label: '見た目も部品も自分の',
        body: '見た目なしの上に自分の CSS を書き、部品も差し替えた例です。',
        links: [
          { label: '見た目を一から作る(unstyled)', href: '/docs/guides/unstyled' },
          { label: 'どの手段を選ぶか', href: '/docs/guides/customization#どの手段を選ぶか' },
        ],
      },
    },
  },
  en: {
    heading: 'The grid handles the interaction. The look and the parts are yours.',
    lead: 'Keep the defaults, swap only some parts, or start unstyled: it is the same grid.',
    modes: 'Look and parts',
    frame: (label) => `Sample grid (${label})`,
    kept: 'Whichever you choose, the grid works the same way.',
    keptBody: 'It takes care of keyboard control, IME input, copy and paste, validation, undo, and scrolling through a million rows.',
    mode: {
      standard: {
        label: 'Defaults',
        body: 'Import one CSS file and it is ready to use. To change only the colors, set CSS variables.',
        links: [
          { label: 'Change the colors', href: '/docs/guides/theming' },
          { label: 'Match a design system', href: '/docs/guides/design-systems' },
        ],
      },
      parts: {
        label: 'Swap parts',
        body: 'Draw cells, headers, options, calendars, menus and bars with your own components. Swap only the ones you need.',
        links: [
          { label: 'Draw cells and bars', href: '/docs/guides/customization' },
          { label: 'Draw menus and calendars', href: '/docs/guides/popup-slots' },
        ],
      },
      bare: {
        label: 'Unstyled',
        body: 'Start from a grid with no lines and no text styling. The selection frame and error marks stay, so it is usable as it is.',
        links: [{ label: 'Build the look from scratch (unstyled)', href: '/docs/guides/unstyled' }],
      },
      own: {
        label: 'Your look and parts',
        body: 'An example with custom CSS on top of the unstyled grid, and swapped parts.',
        links: [
          { label: 'Build the look from scratch (unstyled)', href: '/docs/guides/unstyled' },
          { label: 'Which to choose', href: '/docs/guides/customization#which-to-choose' },
        ],
      },
    },
  },
};

export function LookParts({ lang, code }: { lang: Lang; code: Record<LookMode, Record<Framework, ReactNode>> }) {
  const framework = useFramework();
  const text = TEXT[lang];
  const [mode, setMode] = useState<LookMode>('parts');
  const [opened, setOpened] = useState<readonly LookMode[]>(['parts']);
  const current = text.mode[mode];
  const choose = (next: LookMode) => {
    setMode(next);
    setOpened((prev) => (prev.includes(next) ? prev : [...prev, next]));
  };
  return (
    <section className="border-t" aria-labelledby="look-parts-heading">
      <div className="mx-auto w-full max-w-6xl px-6 py-10">
        <h2 id="look-parts-heading" className="text-lg font-semibold">
          {text.heading}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-fd-muted-foreground">{text.lead}</p>
        <div role="group" aria-label={text.modes} className="mt-5 flex flex-wrap gap-2">
          {MODES.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={mode === item}
              onClick={() => choose(item)}
              className={
                'min-h-10 rounded-full border px-4 text-sm ' +
                (mode === item
                  ? 'border-emerald-700 bg-emerald-700 font-semibold text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-emerald-950'
                  : 'border-fd-border hover:bg-fd-accent')
              }
            >
              {text.mode[item].label}
            </button>
          ))}
        </div>
        <div className="mt-4 h-[412px]">
          {opened.map((item) => (
            <iframe
              key={item}
              src={`${FRAME[item]}?mode=${item}${lang === 'en' ? '&lang=en' : ''}`}
              title={text.frame(text.mode[item].label)}
              loading="lazy"
              hidden={mode !== item}
              className="h-full w-full"
            />
          ))}
        </div>
        <div className="mt-4 grid gap-x-10 gap-y-4 lg:grid-cols-2">
          <div className="min-w-0">
            <p className="text-sm leading-relaxed">{current.body}</p>
            <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {current.links.map((link) => (
                <Link
                  key={link.href}
                  href={withLang(lang, link.href)}
                  className="font-semibold text-emerald-700 underline-offset-4 hover:underline dark:text-emerald-400"
                >
                  {link.label}
                </Link>
              ))}
            </p>
            <p className="mt-5 border-t border-fd-border pt-4 text-sm leading-relaxed text-fd-muted-foreground">
              <strong className="font-semibold text-fd-foreground">{text.kept}</strong>
              {lang === 'en' ? ' ' : ''}
              {text.keptBody}
            </p>
          </div>
          <div className="min-w-0 [&>figure]:my-0">{code[mode][framework]}</div>
        </div>
      </div>
    </section>
  );
}