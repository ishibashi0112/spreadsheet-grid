'use client';

// 試作(A シート): 画面の下に固定する、表計算のシートの見出しに見立てたサイトの節(トップ / はじめる / ガイド / API /
// プレイグラウンド / テーマビルダー)。右は状態のバー(版と、もう片方の言語へのリンク)。
import Link from 'next/link';
import { useLayoutEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';
import { langOfPath, pick, stripLang, withLang } from '@/lib/i18n';

type Tab = { id: string; label: [string, string]; href: string };

const TABS: Tab[] = [
  { id: 'top', label: ['トップ', 'Home'], href: '/' },
  { id: 'start', label: ['はじめる', 'Get started'], href: '/docs' },
  { id: 'guides', label: ['ガイド', 'Guides'], href: '/docs/guides/keyboard' },
  { id: 'api', label: ['API', 'API'], href: '/docs/api/props' },
  { id: 'playground', label: ['プレイグラウンド', 'Playground'], href: '/playground' },
  { id: 'theme', label: ['テーマビルダー', 'Theme builder'], href: '/theme-builder' },
];

function activeTab(path: string): string | null {
  if (path === '/') return 'top';
  if (path.startsWith('/docs/guides')) return 'guides';
  if (path.startsWith('/docs/api')) return 'api';
  if (path === '/docs' || path.startsWith('/docs/')) return 'start';
  if (path.startsWith('/playground')) return 'playground';
  if (path.startsWith('/theme-builder')) return 'theme';
  return null;
}

export function SheetTabs({ version }: { version: string }) {
  const pathname = usePathname();
  const lang = langOfPath(pathname);
  const path = stripLang(pathname);
  const active = activeTab(path);
  const other = lang === 'ja' ? 'en' : 'ja';
  // 選んでいるシートの下線は 1 本で、シートを替えると横へ滑る(最初の 1 回は動かさずに置く)。
  const listRef = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState<{ left: number; width: number; moved: boolean } | null>(null);
  useLayoutEffect(() => {
    const list = listRef.current;
    const link = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !link) {
      setBar(null);
      return;
    }
    const place = () =>
      setBar((prev) => ({ left: link.offsetLeft, width: link.offsetWidth, moved: prev !== null }));
    place();
    const observer = new ResizeObserver(place);
    observer.observe(link);
    return () => observer.disconnect();
  }, [active, lang]);

  return (
    <nav
      aria-label={pick(lang, 'サイトの節', 'Site sections')}
      className="sheet-tabs fixed inset-x-0 bottom-0 z-30 flex h-(--sheet-tabs-h) items-stretch border-t border-(--sheet-line-strong) bg-(--sheet-head) text-[13px] print:hidden"
    >
      <div ref={listRef} className="relative flex min-w-0 flex-1 items-stretch overflow-x-auto [scrollbar-width:none]">
        {TABS.map((tab) => {
          const current = tab.id === active;
          return (
            <Link
              key={tab.id}
              href={withLang(lang, tab.href)}
              aria-current={current ? 'page' : undefined}
              className={cn(
                'flex flex-none items-center whitespace-nowrap border-e border-(--sheet-line) px-4 transition-colors',
                current
                  ? 'bg-(--sheet-cell) font-bold text-(--sheet-accent-strong)'
                  : 'text-fd-muted-foreground hover:bg-(--sheet-cell) hover:text-fd-foreground',
              )}
            >
              {pick(lang, tab.label[0], tab.label[1])}
            </Link>
          );
        })}
        {bar ? (
          <span
            aria-hidden
            className={cn(
              'pointer-events-none absolute bottom-0 h-0.5 bg-(--sheet-accent)',
              bar.moved ? 'transition-[left,width] duration-200 ease-out motion-reduce:transition-none' : '',
            )}
            style={{ left: bar.left, width: bar.width }}
          />
        ) : null}
      </div>
      <div className="hidden flex-none items-center gap-4 px-4 text-xs tabular-nums text-(--sheet-muted) sm:flex">
        <span>v{version}</span>
        <Link
          href={withLang(other, path)}
          hrefLang={other}
          lang={other}
          className="hover:text-fd-foreground hover:underline"
        >
          {other === 'en' ? 'English' : '日本語'}
        </Link>
      </div>
    </nav>
  );
}