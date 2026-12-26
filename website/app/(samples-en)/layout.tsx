import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import '../global.css';
import { RootLayoutFor } from '@/components/pages/root-layout';
import { rootMetadata } from '@/lib/seo';

// 見本帳(/en/samples と /en/samples/fun)の一番上のレイアウト。見本の表は見た目なしの CSS(style.base.css)の上に描くので、
// ほかのページの style.css が画面の移動で残って重なると罫線などが戻ってしまう。一番上のレイアウトを分けると、
// 見本帳とほかのページの間はページごと読み直しになり、CSS が混ざらない。
export const metadata: Metadata = rootMetadata('en');

export default function Layout({ children }: { children: ReactNode }) {
  return <RootLayoutFor lang="en">{children}</RootLayoutFor>;
}