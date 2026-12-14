'use client';

// 試作(A シート): 「できること」の表の隣の、動画が入ったセル(=IMAGE の形)。アクティブセルの行(か、いま埋まった行)の機能を、
//   実物の表を録画した短い動画で見せる。動画は見えている間だけ、1 本だけ流す(preload="none" なので開くまで読まない)。
//   視差効果を減らす設定では止めた形(ポスター)で始め、「再生」で流す。ずっと繰り返すので「一時停止」をいつも置く。
//   動画はライトとダークの 2 本ずつ(<html> の dark クラスで選ぶ。public/clips/<名前>-dark.mp4)。
import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { pick, withLang, type Lang } from '@/lib/i18n';

export type FeaturePictureItem = {
  /** 動画の名前(public/clips/<clip>.mp4 と .webp) */
  clip: string;
  name: string;
  does: string;
  guide: string;
} | null;

// <html> に dark クラスが付いているか(サイトのテーマの切り替えに付いていく)。
function subscribeHtmlClass(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => observer.disconnect();
}
const useHtmlDark = () =>
  useSyncExternalStore(
    subscribeHtmlClass,
    () => document.documentElement.classList.contains('dark'),
    () => false,
  );

export function FeaturePicture({ lang, item, rowNumber }: { lang: Lang; item: FeaturePictureItem; rowNumber: number }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [inView, setInView] = useState(false);
  // 押して止めたか(視差効果を減らす設定では止めた形で始める)。
  const [paused, setPaused] = useState<boolean | null>(null);
  const stopped = paused ?? false;
  const dark = useHtmlDark();

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPaused(true);
    const box = boxRef.current;
    if (!box) return;
    const observer = new IntersectionObserver((entries) => setInView(entries.some((entry) => entry.isIntersecting)), {
      threshold: 0.35,
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const clip = item ? (dark ? `${item.clip}-dark` : item.clip) : undefined;
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (inView && !stopped) video.play().catch(() => {});
    else video.pause();
  }, [clip, inView, stopped]);

  return (
    <div
      ref={boxRef}
      className="flex flex-col overflow-hidden rounded-md border border-(--sheet-line-strong) bg-(--sheet-cell) dark:bg-fd-card md:max-xl:grid md:max-xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]"
    >
      <div className="flex h-9 items-center gap-2 border-b border-(--sheet-line-strong) bg-(--sheet-head) px-2 text-xs dark:bg-fd-muted md:max-xl:col-span-2">
        <span className="shrink-0 rounded-sm border border-(--sheet-line-strong) bg-(--sheet-cell) px-1.5 py-0.5 font-medium tabular-nums text-(--sheet-muted) dark:bg-fd-card">
          {pick(lang, `${rowNumber} 行目`, `Row ${rowNumber}`)}
        </span>
        <span className="min-w-0 truncate font-mono text-(--sheet-muted)">
          {item ? `=IMAGE("/clips/${item.clip}.mp4")` : '='}
        </span>
        {item ? (
          <button
            type="button"
            onClick={() => setPaused(!stopped)}
            aria-pressed={stopped}
            className="ms-auto shrink-0 rounded-sm border border-(--sheet-line-strong) bg-(--sheet-cell) px-2 py-0.5 font-medium text-fd-foreground hover:bg-(--sheet-accent-tint) dark:bg-fd-card"
          >
            {stopped ? pick(lang, '再生', 'Play') : pick(lang, '一時停止', 'Pause')}
          </button>
        ) : null}
      </div>
      <div className="relative aspect-[760/428] w-full bg-(--sheet-band) md:max-xl:border-e md:max-xl:border-(--sheet-line)">
        {item ? (
          <video
            key={clip}
            ref={videoRef}
            className="sheet-picture absolute inset-0 size-full object-cover"
            src={`/clips/${clip}.mp4`}
            poster={`/clips/${clip}.webp`}
            width={760}
            height={428}
            muted
            loop
            playsInline
            preload="none"
            aria-label={pick(lang, `${item.name}の動き(実物の表を録画したもの)`, `${item.name} in motion (a recording of the real grid)`)}
          />
        ) : (
          <p className="absolute inset-0 grid place-items-center px-6 text-center text-sm leading-relaxed text-(--sheet-muted)">
            {pick(
              lang,
              'この行はまだ空です。表の右下の四角を下へ引くと埋まり、ここに動きが入ります。',
              'This row is still empty. Drag the square at the bottom right of the table down to fill it, and its motion appears here.',
            )}
          </p>
        )}
      </div>
      {item ? (
        <div key={item.clip} className="sheet-picture flex flex-col gap-1.5 px-3 py-3 text-sm">
          <p className="font-bold">{item.name}</p>
          <p className="leading-relaxed text-fd-muted-foreground">{item.does}</p>
          <Link
            href={withLang(lang, `/docs/guides/${item.guide}`)}
            className="w-fit font-medium text-(--sheet-accent-strong) underline underline-offset-2"
          >
            {pick(lang, 'ガイドを読む', 'Read the guide')}
          </Link>
        </div>
      ) : null}
    </div>
  );
}