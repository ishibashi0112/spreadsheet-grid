'use client';

// 追加(2.6.0): カスタムした表を AI に見せるデモ。入口 /ai を読み込むので、ほかのページの JS に入らないよう遅延読み込みにする。
import dynamic from 'next/dynamic';
import { DemoLoading } from './demo-loading';

const AiCustomDemo = dynamic(() => import('./ai-custom-demo').then((m) => m.AiCustomDemo), {
  ssr: false,
  loading: () => <DemoLoading />,
});

export function AiCustomDemoLoader() {
  return <AiCustomDemo />;
}