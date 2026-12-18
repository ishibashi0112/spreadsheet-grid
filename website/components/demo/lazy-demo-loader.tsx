'use client';

// /lazy のデモは全部入りとは別のビルド(`/lazy`)を読み込むので、ほかのページの JS に入らないよう遅延読み込みにする。
import dynamic from 'next/dynamic';
import { DemoLoading } from './demo-loading';

const LazyDemo = dynamic(() => import('./lazy-demo').then((m) => m.LazyDemo), {
  ssr: false,
  loading: () => <DemoLoading />,
});

export function LazyDemoLoader() {
  return <LazyDemo />;
}