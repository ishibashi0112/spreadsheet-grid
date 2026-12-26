import type { Metadata } from 'next';
import { SamplesPage, samplesMetadata } from '@/components/pages/samples-page';

export const metadata: Metadata = samplesMetadata('ja', 'fun');

export default function Page() {
  return <SamplesPage lang="ja" kind="fun" />;
}