import type { ReactNode } from 'react';
import Link from 'next/link';
import '@ishibashi0112/spreadsheet-grid/style.css';

export const metadata = { title: 'D3 メモ・行の追加と削除の道具の点検' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ja">
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif' }}>
        <nav style={{ display: 'flex', gap: 12, padding: '8px 16px', borderBottom: '1px solid #ddd' }}>
          <Link href="/lite">/lite(メモなし)</Link>
          <Link href="/lite-notes">/lite(メモあり)</Link>
          <Link href="/unkeyed">行のキーなし</Link>
          <Link href="/grouped">グループと展開行</Link>
        </nav>
        <main style={{ padding: 16 }}>{children}</main>
      </body>
    </html>
  );
}