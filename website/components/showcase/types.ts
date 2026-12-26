import type { Lang } from '@/lib/i18n';

/** 見本の部品の props。bare は見た目を外した姿(同じ行と列のまま、CSS と描き方だけを外す)。 */
export type SampleProps = { bare: boolean; lang?: Lang; stage?: number };