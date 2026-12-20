import Link from 'next/link';

export default function Page() {
  return (
    <div>
      <h1 style={{ fontSize: 20 }}>メモ・行の追加と削除の道具(2.2.0)の点検</h1>
      <ul>
        <li>
          <Link href="/lite">/lite(メモと右クリックの部品なし)</Link>
        </li>
        <li>
          <Link href="/lite-notes">/lite(メモ・標準の右クリック・変更の追跡あり)</Link>
        </li>
        <li>
          <Link href="/unkeyed">行のキーの無い表</Link>
        </li>
        <li>
          <Link href="/grouped">行グルーピングの表と展開行の表</Link>
        </li>
      </ul>
    </div>
  );
}