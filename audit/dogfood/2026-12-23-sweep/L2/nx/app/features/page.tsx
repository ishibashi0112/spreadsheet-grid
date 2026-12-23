import { makeItems, makeTreeItems } from '@/lib/data';
import { FeaturesGrids } from './FeaturesGrids';

export default function Page() {
  return (
    <div>
      <h1>(b) 最初から後から読む機能を使う表</h1>
      <FeaturesGrids treeRows={makeTreeItems()} flatRows={makeItems(120)} />
    </div>
  );
}
