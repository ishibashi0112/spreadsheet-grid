// 追加(後から読む入口 段 7): 作った後に機能セットを差し替える仕組みです。入口 `/lazy` だけが createGridEngine の
//   `featureSwap` に渡します(全部入りと /lite は機能セットが変わらないので渡さず、受け口や作り直しのコードを初期 JS に入れない)。
//   - createSwappable: 機能から作るコントローラの受け口(engine/swappable)。
//   - createLiveFeatures: 読んだ時点の機能セットへ渡す受け口(ハンドルが機能の部品を読む)。
//   - createLiveCommands: 使う部品が変わったら作り直すエクスポートと印刷のコマンド(ハンドルが呼ぶ)。
//   - guardHandle: 後から読む機能のメソッドが、その機能を読む前に呼ばれたら開発時に知らせるハンドル(段 9 / D3-02)。
import { LAZY_FEATURE_METHODS } from '../logic/lazyFeatures';
import { createSwappable } from './swappable';
import type { GridCoreFeatures } from './features';
import type { ExportCommands } from './exportCommands';
import type { PrintCommands } from './printCommands';

// 入口 `/lazy` が、機能が届くまでの間だけシェルに渡す指示です。
export type LazyHostState = {
  // 編集を始めさせない(エディタの機能が届くまで。表示は変えない)。
  editPaused?: boolean | undefined;
  // 行が無い間に出す骨組みの行の数。
  placeholderRows?: number | undefined;
};

export type FeatureSwap = {
  createSwappable: typeof createSwappable;
  createLiveFeatures: (read: () => GridCoreFeatures) => GridCoreFeatures;
  createLiveCommands: <T extends object>(
    createExport: () => ExportCommands<T>,
    createPrint: () => PrintCommands,
    partsKey: () => unknown[],
  ) => { exportCommands: ExportCommands<T>; printCommands: PrintCommands };
  guardHandle: <H extends object>(handle: H, features: object) => H;
};

// 型だけの宣言です(利用側のバンドラが process.env.NODE_ENV を文字列へ置き換える。logic/featureWarnings と同じ)。
declare const process: { env: { NODE_ENV?: string } };

const warnedMethods = new Set<string>();
// 追加(段 9 / D3-02): props に機能を足した直後に、その機能のメソッドを呼ぶと何もしない(読み終わるまで機能が無い)ことを、
//   開発時に 1 つのメソッドにつき 1 回知らせます(呼んだ結果は機能が無いときと同じ)。
const warnMethodBeforeLoad = (method: string, feature: string) => {
  if (process.env.NODE_ENV === 'production' || warnedMethods.has(method)) {
    return;
  }
  warnedMethods.add(method);
  console.warn(
    `[spreadsheet-grid] \`${method}()\` が呼ばれましたが、機能 \`${feature}\` をまだ読み込んでいないため、機能が無いときと同じに` +
      `しか動きません(/lazy の表は props が使う機能を後から読み込みます)。props に足した直後に呼ぶときは、先に ` +
      `\`await preloadGridFeatures(['${feature}'])\` で読み込んでください。\n` +
      `[spreadsheet-grid] \`${method}()\` was called before the feature \`${feature}\` was loaded, so it behaves as if the ` +
      `feature were missing (/lazy grids load the features their props use later). To call it right after adding the ` +
      `prop, load it first with \`await preloadGridFeatures(['${feature}'])\`.`,
  );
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
  // features はエンジンの今の機能セットを読む受け口(createLiveFeatures)。読んだ機能はそのまま呼びます。
  guardHandle: <H extends object>(handle: H, features: object): H => {
    const guarded = { ...handle } as Record<string, unknown>;
    const parts = features as Record<string, unknown>;
    for (const [feature, methods] of Object.entries(LAZY_FEATURE_METHODS)) {
      for (const method of methods ?? []) {
        const original = guarded[method];
        if (typeof original !== 'function') {
          continue;
        }
        guarded[method] = (...args: unknown[]) => {
          if (parts[feature] === undefined) {
            warnMethodBeforeLoad(method, feature);
          }
          return (original as (...a: unknown[]) => unknown)(...args);
        };
      }
    }
    return guarded as H;
  },
};
