import type { ReactNode } from 'react';
import Link from 'next/link';
import '@ishibashi0112/spreadsheet-grid/style.css';

export const metadata = { title: 'D3 売上レポート(エージェントの道具の点検)' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ja">
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif' }}>
        <nav style={{ display: 'flex', gap: 12, padding: '8px 16px', borderBottom: '1px solid #ddd' }}>
          <Link href="/">売上(全部入り)</Link>
          <Link href="/?cfg=b">売上(担当者でまとめる)</Link>
          <Link href="/lite">/lite の表</Link>
        </nav>
        <main style={{ padding: 16 }}>{children}</main>
      </body>
    </html>
  );
}