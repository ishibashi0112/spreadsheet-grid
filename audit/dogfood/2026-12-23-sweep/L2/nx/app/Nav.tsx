'use client';

import Link from 'next/link';
import { preloadGridFeatures } from '@ishibashi0112/spreadsheet-grid/lazy';

// 表のある画面へ移る前(リンクにポインターが乗ったとき)に読んでおく(ドキュメントの例のとおり)
function preloadFeaturesPage() {
  preloadGridFeatures(['pagination', 'treeData', 'totalRow', 'columnGroups']).catch(() => {
    // 失敗しても、表を描くときに読み直す
  });
}

export function Nav() {
  return (
    <nav style={{ display: 'flex', gap: 16, padding: '8px 16px', borderBottom: '1px solid #ddd' }}>
      <Link href="/">トップ</Link>
      <Link href="/plain" id="nav-plain">(a) 機能なし</Link>
      <Link href="/features" id="nav-features" onPointerEnter={process.env.NEXT_PUBLIC_PRELOAD_ON_HOVER === '1' ? preloadFeaturesPage : undefined}>
        (b) 後から読む機能
      </Link>
      <Link href="/orders" id="nav-orders">受注</Link>
      <Link href="/add-later" id="nav-add-later">(c) 後から足す</Link>
    </nav>
  );
}
