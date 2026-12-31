// トップの「操作は表に任せて、見た目と部品は自分のものに」の iframe の中身(style.css の表)。
import type { Metadata } from 'next';
import { LookStandard } from '@/components/demo/look/look-standard';

export const metadata: Metadata = { title: '見た目と部品の見本(style.css)', robots: { index: false, follow: false } };

export default function Page() {
  return <LookStandard />;
}