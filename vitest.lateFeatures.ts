// 追加(後から読む機能): `pnpm run test:late` のときだけ読む設定です。全部入りの SpreadsheetGrid を、最初はフックの機能
//   だけで描き、描いた後に全部の機能へ切り替える版に差し替えて、テストを丸ごと回します(エンジンの部品の差し替え
//   = engine.setFeatures の後に、前の部品のままの所が残っていないかを探すため)。切り替えの時点は SSG_LATE_FEATURES
//   で選びます: 'layout' = レイアウト effect(描く前)、'passive' = passive effect(描いた後)。
//   追加(後から読む入口 段 2): 'lazy' = 入口 `/lazy` の SpreadsheetGrid(すべての機能を先に読んでおく)。props から要る機能を
//   決める判定(core logic/lazyFeatures の resolveNeededLazyFeatures)が、全部入りのテストが使う機能を漏らしていないかを探します
//   (漏れていればその機能の無い表で描かれて落ちる)。
//   SKIP の 2 つは vi.resetModules() で SpreadsheetGrid を読み直して、読み込みの仕組みそのもの(ポップオーバーの部品の
//   遅延読み込み・React 18 の forwardRef)を確かめるテストです。差し替えた版は読み直しても前のモジュールを指したままなので
//   外します(機能の差し替えとは関係が無い)。
//   'lazy' では、初めから絞り込みのある表をサーバーで描くテストも外します(/lazy はサーバーでは骨組みを描く仕様で、
//   先に読んでも同じ。lazyDefaults.integration.test.tsx の「初めから絞り込みのある表」で確かめる)。
import { expect, vi } from 'vitest';

// lazy.integration.test.tsx は全部入りと /lazy を並べて比べるので外します。
const SKIP = [
  'SpreadsheetGrid.lazyPopups.integration.test.tsx',
  'withRefProp.test.tsx',
  'lazy.integration.test.tsx',
  ...(process.env.SSG_LATE_FEATURES === 'lazy' ? ['SpreadsheetGrid.initialState.ssr.test.tsx'] : []),
];
const testPath = expect.getState().testPath ?? '';
if (process.env.SSG_LATE_FEATURES === 'lazy' && !SKIP.some((name) => testPath.endsWith(name))) {
  vi.doMock('./packages/react/src/SpreadsheetGrid', async () => {
    const { LazySpreadsheetGrid } = await import('./packages/react/src/lazySpreadsheetGrid');
    const { preloadGridFeatures } = await import('./packages/react/src/lazyFeatureLoader');
    await preloadGridFeatures();
    return { SpreadsheetGrid: LazySpreadsheetGrid };
  });
} else if (!SKIP.some((name) => testPath.endsWith(name))) {
  vi.doMock('./packages/react/src/SpreadsheetGrid', async () => {
    const { createElement, useEffect, useState } = await import('react');
    const { useGridShell } = await import('./packages/react/src/GridShell');
    const { fullGridFeatures } = await import('./packages/react/src/features/full');
    const { staticBaseParts } = await import('./packages/react/src/baseParts');
    const { useIsomorphicLayoutEffect } = await import('./packages/react/src/hooks/useController');
    const { withRefProp } = await import('./packages/react/src/withRefProp');
    const { featureSwap } = await import('./packages/core/src/engine/featureSwap');
    type Features = typeof fullGridFeatures;
    const hookOnly = {
      fillHandle: fullGridFeatures.fillHandle,
      columnReorder: fullGridFeatures.columnReorder,
      rowDrag: fullGridFeatures.rowDrag,
      columnAutosize: fullGridFeatures.columnAutosize,
      contextMenu: fullGridFeatures.contextMenu,
      selectionAggregates: fullGridFeatures.selectionAggregates,
      columnMenu: fullGridFeatures.columnMenu,
      toolPanel: fullGridFeatures.toolPanel,
      filtering: fullGridFeatures.filtering,
      serverSide: fullGridFeatures.serverSide,
    } as Features;
    const useSwitchEffect = process.env.SSG_LATE_FEATURES === 'passive' ? useEffect : useIsomorphicLayoutEffect;
    function Shell(props: Parameters<typeof useGridShell>[0] & { features: Features }) {
      return useGridShell(props, props.features, staticBaseParts, featureSwap);
    }
    function LateSpreadsheetGrid(props: Parameters<typeof useGridShell>[0]) {
      const [features, setFeatures] = useState<Features>(hookOnly);
      useSwitchEffect(() => {
        if (features !== fullGridFeatures) {
          setFeatures(fullGridFeatures);
        }
      }, [features]);
      return createElement(Shell, { ...props, features });
    }
    return { SpreadsheetGrid: withRefProp(LateSpreadsheetGrid) };
  });
}