// トップの「操作は表に任せて、見た目と部品は自分のものに」の iframe の中身(style.base.css の表)。
import type { Metadata } from 'next';
import { LookBase } from '@/components/demo/look/look-base';

export const metadata: Metadata = { title: '見た目と部品の見本(style.base.css)', robots: { index: false, follow: false } };

export default function Page() {
  return <LookBase />;
}