'use client';

// BOM(部品構成表)のデモ: 写して使うテンプレート(packages/bom/templates)の 3 画面を、そのまま並べて行き来する。
//   日本語のページは templates/react、英語のページは templates/react-en。
import { useMemo, useState } from 'react';
import { readBom } from '@ishibashi0112/spreadsheet-grid-bom';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { useT } from '@/lib/use-lang';
import type { Lang } from '@/lib/i18n';
import { BomCompare } from '../../../packages/bom/templates/react/BomCompare';
import { BomExplosion } from '../../../packages/bom/templates/react/BomExplosion';
import { BomWhereUsed } from '../../../packages/bom/templates/react/BomWhereUsed';
import { BomCompare as BomCompareEn } from '../../../packages/bom/templates/react-en/BomCompare';
import { BomExplosion as BomExplosionEn } from '../../../packages/bom/templates/react-en/BomExplosion';
import { BomWhereUsed as BomWhereUsedEn } from '../../../packages/bom/templates/react-en/BomWhereUsed';
import { bomNameOf, makeBomLines } from './bom-demo-data';

type Screen = 'explosion' | 'whereUsed' | 'compare';

const TEMPLATES = {
  ja: { Explosion: BomExplosion, WhereUsed: BomWhereUsed, Compare: BomCompare },
  en: { Explosion: BomExplosionEn, WhereUsed: BomWhereUsedEn, Compare: BomCompareEn },
};
const read = (version: 'before' | 'after', lang: Lang) =>
  readBom(makeBomLines(version, lang), { shape: 'parent', parent: 'parent', code: 'code', qty: 'qty', pos: 'pos', replaces: 'replaces' });

export function BomDemo() {
  const { lang, t } = useT();
  const { Explosion, WhereUsed, Compare } = TEMPLATES[lang];
  const { before, after } = useMemo(() => ({ before: read('before', lang), after: read('after', lang) }), [lang]);
  const [{ screen, code }, setPlace] = useState<{ screen: Screen; code: string }>({ screen: 'explosion', code: 'TF-100' });

  // 画面ごとに選べる品目。正展開と比較は中身のある品目(比較は前と後の両方にあるもの)、逆展開は使われている品目。
  const codesOf = (target: Screen) =>
    [...after.items.values()]
      .filter((item) => (target === 'whereUsed' ? item.usedIn.length > 0 : item.lines.length > 0 && (target === 'explosion' || before.byCode.has(item.code))))
      .map((item) => item.code)
      .sort();
  const open = (target: Screen, wanted: string) => setPlace({ screen: target, code: codesOf(target).includes(wanted) ? wanted : target === 'whereUsed' ? 'A350' : 'TF-100' });
  const openExplosion = (next: string) => open('explosion', next);
  // 比較のタブは、製品から始める(部品を見ていた後に押すと、違いの少ない小さな組立どうしになるため)。
  const openTab = (target: Screen) => open(target, target === 'compare' && !after.byCode.get(code)?.[0]?.isProduct ? 'TF-100' : code);

  const tabs: [Screen, string][] = [
    ['explosion', t('正展開', 'Explosion')],
    ['whereUsed', t('逆展開', 'Where-used')],
    ['compare', t('比較', 'Comparison')],
  ];
  return (
    <div className="not-prose flex flex-col gap-4 rounded-lg border p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {tabs.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={screen === value}
            className="rounded border px-3 py-1 hover:bg-fd-accent aria-pressed:bg-fd-primary aria-pressed:text-fd-primary-foreground"
            onClick={() => openTab(value)}
          >
            {label}
          </button>
        ))}
        <label className="flex items-center gap-2">
          {t('品目', 'Item')}
          <select className="rounded border bg-fd-background px-2 py-1" value={code} onChange={(event) => open(screen, event.target.value)}>
            {codesOf(screen).map((value) => (
              <option key={value} value={value}>
                {value} {bomNameOf(value, lang)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {screen === 'explosion' && <Explosion key={code} bom={after} code={code} onOpenWhereUsed={(next) => open('whereUsed', next)} />}
      {screen === 'whereUsed' && <WhereUsed key={code} bom={after} code={code} onOpenExplosion={openExplosion} />}
      {screen === 'compare' && (
        <Compare
          key={code}
          before={{ bom: before, code, title: t('変更前', 'Before') }}
          after={{ bom: after, code, title: t('変更後', 'After') }}
          onOpenExplosion={openExplosion}
        />
      )}
    </div>
  );
}