import { makeItems } from '@/lib/data';
import { PlainGrid } from './PlainGrid';

export default function Page() {
  return (
    <div>
      <h1>(a) 後から読む機能を使わない表</h1>
      <PlainGrid initialRows={makeItems(200)} />
    </div>
  );
}
