// 追加(後から読む入口 段 7): 作った後に機能セットを差し替える仕組みです。入口 `/lazy` だけが createGridEngine の
//   `featureSwap` に渡します(全部入りと /lite は機能セットが変わらないので渡さず、受け口や作り直しのコードを初期 JS に入れない)。
//   - createSwappable: 機能から作るコントローラの受け口(engine/swappable)。
//   - createLiveFeatures: 読んだ時点の機能セットへ渡す受け口(ハンドルが機能の部品を読む)。
//   - createLiveCommands: 使う部品が変わったら作り直すエクスポートと印刷のコマンド(ハンドルが呼ぶ)。
import { createSwappable } from './swappable';
import type { GridCoreFeatures } from './features';
import type { ExportCommands } from './exportCommands';
import type { PrintCommands } from './printCommands';

export type FeatureSwap = {
  createSwappable: typeof createSwappable;
  createLiveFeatures: (read: () => GridCoreFeatures) => GridCoreFeatures;
  createLiveCommands: <T extends object>(
    createExport: () => ExportCommands<T>,
    createPrint: () => PrintCommands,
    partsKey: () => unknown[],
  ) => { exportCommands: ExportCommands<T>; printCommands: PrintCommands };
};

export const featureSwap: FeatureSwap = {
  createSwappable,
  createLiveFeatures: (read) =>
    new Proxy({} as GridCoreFeatures, {
      get: (_target, key) => (read() as Record<PropertyKey, unknown>)[key],
      has: (_target, key) => key in read(),
    }),
  createLiveCommands: <T extends object>(
    createExport: () => ExportCommands<T>,
    createPrint: () => PrintCommands,
    partsKey: () => unknown[],
  ) => {
    let builtKey = partsKey();
    let exportCommands = createExport();
    let printCommands = createPrint();
    const refresh = () => {
      const key = partsKey();
      if (key.every((part, index) => part === builtKey[index])) {
        return;
      }
      builtKey = key;
      exportCommands = createExport();
      printCommands.dispose();
      printCommands = createPrint();
    };
    return {
      exportCommands: {
        exportCsv: (...a) => (refresh(), exportCommands.exportCsv(...a)),
        downloadCsv: (...a) => (refresh(), exportCommands.downloadCsv(...a)),
        getExportData: (...a) => (refresh(), exportCommands.getExportData(...a)),
      },
      printCommands: {
        print: (...a) => (refresh(), printCommands.print(...a)),
        dispose: () => printCommands.dispose(),
      },
    };
  },
};
