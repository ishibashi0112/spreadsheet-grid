import type { ReactNode } from 'react';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { Nav } from './Nav';

export const metadata = { title: 'next-ssr(/lazy の点検)' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ja">
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif' }}>
        <Nav />
        <main style={{ padding: 16 }}>{children}</main>
      </body>
    </html>
  );
}
