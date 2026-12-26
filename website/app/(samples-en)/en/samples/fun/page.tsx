import type { Metadata } from 'next';
import { SamplesPage, samplesMetadata } from '@/components/pages/samples-page';

export const metadata: Metadata = samplesMetadata('en', 'fun');

export default function Page() {
  return <SamplesPage lang="en" kind="fun" />;
}