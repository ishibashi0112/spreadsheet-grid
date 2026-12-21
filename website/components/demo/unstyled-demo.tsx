'use client';

// 見た目を一から作るガイド(guides/unstyled)のデモ: style.base.css の表と、その上に例の見た目を足した表。
// 中身は iframe の別ページ(app/ds-frame/unstyled)。style.base.css はページのすべてのグリッドに効くため、
// ドキュメントのページの style.css と混ざらないようにする。
import { useT } from '@/lib/use-lang';

export function UnstyledDemo() {
  const { lang, t } = useT();
  return (
    <iframe
      src={`/ds-frame/unstyled${lang === 'en' ? '?lang=en' : ''}`}
      title={t('style.base.css のグリッド', 'A grid with style.base.css')}
      loading="lazy"
      className="h-[500px] w-full rounded-lg border"
    />
  );
}