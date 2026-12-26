import type { Metadata } from 'next';
import { SamplesPage, samplesMetadata } from '@/components/pages/samples-page';

export const metadata: Metadata = samplesMetadata('ja', 'work');

export default function Page() {
  return <SamplesPage lang="ja" kind="work" />;
}