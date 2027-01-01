import type { Metadata } from 'next';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import { baseOptions } from '@/lib/layout.shared';
import { FunGallery, WorkGallery } from '@/components/showcase/gallery';
import { pick, type Lang } from '@/lib/i18n';
import { languageAlternates } from '@/lib/seo';
import { TRANSLATED_APP_PAGES } from '@/lib/translated-pages';

type Kind = 'work' | 'fun';

// 見本の書体。日本語の書体は大きいので、見本帳のページだけで読む(Google Fonts は使う文字の分だけを取りに行く)。
const FONTS: Record<Kind, string> = {
  work: 'family=BIZ+UDPGothic:wght@400;700&family=BIZ+UDPMincho:wght@400;700',
  fun: 'family=Zen+Kaku+Gothic+New:wght@400;500;700;900&family=Barlow+Condensed:ital,wght@0,600;1,600;1,700;1,800&family=Klee+One:wght@400;600&family=Shippori+Mincho:wght@500;700&family=DotGothic16&family=Syne:wght@600;700;800&family=Oswald:wght@500;600&family=Jost:wght@500;600;700&family=Yuji+Syuku&family=Yusei+Magic&family=BIZ+UDPGothic:wght@400;700&family=BIZ+UDPMincho:wght@400;700',
};

export function samplesMetadata(lang: Lang, kind: Kind): Metadata {
  return kind === 'work'
    ? {
        title: pick(lang, '仕事で使う表の見本', 'Table samples for work'),
        description: pick(
          lang,
          '受注一覧・シフト表・在庫と発注・見積書・予算と実績・権限の設定・稼働の監視。SpreadsheetGrid に見た目を書いて作った、仕事の画面の表の見本。その場で操作でき、CSS も見られます。',
          'Orders, shift schedule, stock, quotation, budget, permissions and service monitoring: work tables styled on top of SpreadsheetGrid. Use them live and read their CSS.',
        ),
        alternates: languageAlternates('/samples', lang, TRANSLATED_APP_PAGES.samples),
      }
    : {
        title: pick(lang, '遊びの表の見本', 'Playful table samples'),
        description: pick(
          lang,
          '元素周期表・リバーシ・刺しゅうの図案・お品書き・リズムマシンなど、SpreadsheetGrid で作った遊びの表 15 個。どれも本物の表で、その場で操作できます。',
          'A periodic table, reversi, cross-stitch, a menu board, a rhythm machine and more: 15 playful tables built with SpreadsheetGrid, all live.',
        ),
        alternates: languageAlternates('/samples/fun', lang, TRANSLATED_APP_PAGES.samples),
      };
}

export function SamplesPage({ lang, kind }: { lang: Lang; kind: Kind }) {
  return (
    <HomeLayout {...baseOptions(lang)}>
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?${FONTS[kind]}&display=swap`} precedence="default" />
      {kind === 'work' ? <WorkGallery lang={lang} /> : <FunGallery lang={lang} />}
    </HomeLayout>
  );
}