// 見た目を一から作るガイド(guides/unstyled)のデモの iframe の中身。style.base.css をこのページだけに閉じ込める。
import type { Metadata } from 'next';
import { UnstyledFrame } from '@/components/demo/unstyled/unstyled-frame';

export const metadata: Metadata = { title: 'style.base.css のグリッド', robots: { index: false, follow: false } };

export default function Page() {
  return <UnstyledFrame />;
}