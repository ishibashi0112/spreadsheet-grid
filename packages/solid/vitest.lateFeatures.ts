// 追加(後から読む入口 段 5): `pnpm --filter ./packages/solid run test:late` のときだけ読む設定です(React 版のルートの
//   vitest.lateFeatures.ts と同じ考え)。全部入りの SpreadsheetGrid を、最初は入口 `/lazy` が最初から入れておく機能だけで
//   (書かなくても効く 6 つの機能は、/lazy と同じ「届くまでの器」= features/lazyHosts で)描き、描き終わったときに全部の機能へ
//   差し替える版に替えて、テストを丸ごと回します(機能の差し替え = シェルの featureOf /
//   featurePart / featureView と core engine.setFeatures の後に、前の部品のままの所が残っていないかを探すため)。
//   差し替えはシェルの機能の出どころ(GridFeatureSource)で渡し、描き終わったとき(onGridMounted)に 1 回で受けます。
//   SKIP は読み込みの仕組みそのもの(vi.resetModules で読み直す)を確かめるテストです(差し替えた版は読み直しても前のモジュールを
//   指したままなので外す。機能の差し替えとは関係が無い)。
//   追加(後から読む入口 段 6): SSG_LATE_FEATURES=lazy のときは、全部入りの SpreadsheetGrid を入口 `/lazy` の SpreadsheetGrid
//   (すべての機能を先に読んでおく)に替えて回します(React 版の 'lazy' と同じ)。props から要る機能を決める判定(core
//   logic/lazyFeatures の resolveNeededLazyFeatures)が全部入りのテストが使う機能を漏らしていないか、入口の props の重ね方
//   (merge)が全部入りと違う動きをしていないかを探します。lazy.test.tsx は全部入りと /lazy を並べて比べるので外します。
import { expect, vi } from 'vitest';
import type { GridFeatureSource } from './src/primitives/featureSource';

const mode = process.env.SSG_LATE_FEATURES;
const SKIP = mode === 'lazy' ? ['lazyPopups.test.tsx', 'lazy.test.tsx'] : ['lazyPopups.test.tsx'];
const testPath = expect.getState().testPath ?? '';
if (mode === 'lazy' && !SKIP.some((name) => testPath.endsWith(name))) {
  vi.doMock('./src/fullGrid', async () => {
    const { LazySpreadsheetGrid } = await import('./src/lazySpreadsheetGrid');
    const { preloadGridFeatures } = await import('./src/lazyFeatureLoader');
    await preloadGridFeatures();
    return { SpreadsheetGrid: LazySpreadsheetGrid };
  });
} else if (!SKIP.some((name) => testPath.endsWith(name))) {
  vi.doMock('./src/fullGrid', async () => {
    const { GridShell } = await import('./src/SpreadsheetGrid');
    const { fullGridFeatures } = await import('./src/features/full');
    const { createUnregisteredFeatureWarnings, withMethodWarningFeatures } = await import('./src/devWarnings');
    const { LAZY_FEATURE_NAMES } = await import('@ishibashi0112/spreadsheet-grid-core/internal/logic/lazyFeatures');
    const { createLazyHosts } = await import('./src/features/lazyHosts');
    const { staticBaseParts } = await import('./src/baseParts');
    const { createSignal, onSettled } = await import('solid-js');
    const { featureSwap } = await import('@ishibashi0112/spreadsheet-grid-core/internal/engine/featureSwap');
    type Features = Parameters<typeof GridShell>[1];
    type Props = Parameters<typeof GridShell>[0];
    const full = withMethodWarningFeatures(fullGridFeatures as unknown as Features);
    const lazyNames = new Set<string>(LAZY_FEATURE_NAMES);
    const initial = Object.fromEntries(Object.entries(full).filter(([name]) => !lazyNames.has(name))) as Features;
    function LateSpreadsheetGrid(props: Props) {
      createUnregisteredFeatureWarnings(props, full);
      // 器の中身(シェルが最初に 1 回だけ部品を読む 6 つの機能)は、描き終わったときに届く。
      const [arrived, setArrived] = createSignal(false);
      const hosts = createLazyHosts(
        (name) => (arrived() ? full[name] : undefined),
        () => false,
      );
      onSettled(() => {
        setArrived(true);
      });
      const { createColumnFilterStage, createDateRolloverStore, resolveRelativeDateFilterKey } = full.filtering!;
      const late = {
        ...full,
        ...hosts,
        filtering: { ...hosts.filtering, createColumnFilterStage, createDateRolloverStore, resolveRelativeDateFilterKey },
      } as Features;
      // 描き終わったときには全部の機能がそろっている出どころ(読み込みを待たない形。最初の描画は最初からの機能と器だけ)。
      //   読み込み中の機能は無いので、編集の開始も openFind() も待たせない。
      const source: GridFeatureSource = {
        featureSwap,
        getSnapshot: () => late,
        subscribe: () => () => {},
        findPending: () => false,
        filterPending: () => false,
        rangesPending: () => false,
      };
      return GridShell(props, { ...initial, ...hosts } as Features, staticBaseParts, source);
    }
    return { SpreadsheetGrid: LateSpreadsheetGrid };
  });
}