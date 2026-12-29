// 追加(後から読む入口 段 7): 作った後に機能セットを差し替える仕組みです。入口 `/lazy` だけが createGridEngine の
//   `featureSwap` に渡します(全部入りと /lite は機能セットが変わらないので渡さず、受け口や作り直しのコードを初期 JS に入れない)。
//   - createSwappable: 機能から作るコントローラの受け口(engine/swappable)。
//   - createLiveFeatures: 読んだ時点の機能セットへ渡す受け口(ハンドルが機能の部品を読む)。
//   - createLiveCommands: 使う部品が変わったら作り直すエクスポートと印刷のコマンド(ハンドルが呼ぶ)。
//   - guardHandle: 後から読む機能のメソッドが、その機能を読む前に呼ばれたら開発時に知らせるハンドル(段 9 / D3-02)。
//     検索を読んでいる間の openFind() だけは控えておき、届いたら開きます(2.8.0)。
import { LAZY_FEATURE_METHODS } from '../logic/lazyFeatures';
import { createSwappable } from './swappable';
import type { GridCoreFeatures } from './features';
import type { ExportCommands } from './exportCommands';
import type { PrintCommands } from './printCommands';

// 入口 `/lazy` が、機能が届くまでの間だけシェルに渡す指示です。
export type LazyHostState = {
  // 編集を始めさせない(エディタの機能が届くまで。表示は変えない)。
  editPaused?: boolean | undefined;
  // 検索(と置換)の機能を読んでいる間か(openFind() を控えて、届いたら開く)。
  findPending?: boolean | undefined;
  // 行が無い間に出す骨組みの行の数。
  placeholderRows?: number | undefined;
  // 追加(2026-12-28): フィルターが届いていない(絞り込みが掛かっていれば、表は読み込み中として扱う)。
  filterPending?: boolean | undefined;
  // 追加(2026-12-28): 複数の範囲が届いていない(selectRanges を控える)。
  rangesPending?: boolean | undefined;
};

export type FeatureSwap = {
  createSwappable: typeof createSwappable;
  createLiveFeatures: (read: () => GridCoreFeatures) => GridCoreFeatures;
  createLiveCommands: <T extends object>(
    createExport: () => ExportCommands<T>,
    createPrint: () => PrintCommands,
    partsKey: () => unknown[],
  ) => { exportCommands: ExportCommands<T>; printCommands: PrintCommands };
  guardHandle: <H extends object>(
    handle: H,
    features: object,
    // 今の検索の状態(ハンドルの引数の find)。
    readFind: () => { enabled?: boolean | undefined; pending?: boolean | undefined } | undefined,
    readHost?: () => LazyHostState | undefined,
  ) => GuardedHandle<H>;
};

export type GuardedHandle<H extends object> = {
  handle: H;
  // 控えていた openFind() を、検索が使えるようになっていれば呼びます(シェルが引数を渡し直すたびに呼ぶ)。
  flush: () => void;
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
  // 変更(2.8.0): 検索は待たずに表を描く(ref が最初から使える)ので、描いた直後の openFind() が黙って消えないよう、読んでいる
  //   間に呼ばれた最後の 1 回を控え、届いたら開きます(その前の closeFind() で取り消し)。
  guardHandle: <H extends object>(
    handle: H,
    features: object,
    readFind: () => { enabled?: boolean | undefined; pending?: boolean | undefined } | undefined,
    readHost: () => LazyHostState | undefined = () => undefined,
  ): GuardedHandle<H> => {
    const guarded = { ...handle } as Record<string, unknown>;
    const parts = features as Record<string, unknown>;
    let queuedFind: unknown[] | null = null;
    for (const [feature, methods] of Object.entries(LAZY_FEATURE_METHODS)) {
      for (const method of methods ?? []) {
        const original = guarded[method];
        if (typeof original !== 'function') {
          continue;
        }
        guarded[method] = (...args: unknown[]) => {
          const findPending = feature === 'find' && readFind()?.pending === true;
          if (findPending && method === 'openFind') {
            queuedFind = args;
            return undefined;
          }
          if (method === 'closeFind') {
            queuedFind = null;
          }
          if (parts[feature] === undefined && !(findPending && method === 'closeFind')) {
            warnMethodBeforeLoad(method, feature);
          }
          return (original as (...a: unknown[]) => unknown)(...args);
        };
      }
    }
    // 追加(2026-12-28): 複数の範囲が届く前の selectRanges は、まず最後の範囲だけを選び、届いたら全部を選び直します(その間に
    //   選択が変わっていたら何もしない)。
    type RangesHandle = { selectRanges?: (ranges: readonly unknown[], options?: unknown) => void; getSelectionRanges?: () => unknown };
    const ranges = handle as RangesHandle;
    const readRanges = () => JSON.stringify(ranges.getSelectionRanges?.());
    let queuedRanges: { args: [readonly unknown[], unknown?]; selected: string } | null = null;
    if (ranges.selectRanges !== undefined) {
      guarded.selectRanges = (...args: [readonly unknown[], unknown?]) => {
        queuedRanges = null;
        if (args[0].length < 2 || !readHost()?.rangesPending) {
          ranges.selectRanges?.(...args);
          return;
        }
        ranges.selectRanges?.(args[0].slice(-1), args[1]);
        queuedRanges = { args, selected: readRanges() };
      };
    }
    const flushRanges = () => {
      if (queuedRanges === null || readHost()?.rangesPending) {
        return;
      }
      const { args, selected } = queuedRanges;
      queuedRanges = null;
      if (readRanges() === selected) {
        ranges.selectRanges?.(...args);
      }
    };
    // 追加(2026-12-28): フィルターが届く前に絞り込んだら、件数は「読み込み中」として返します(AI の道具の set_view は、これを見て
    //   件数が決まるのを待つ。待たないと絞り込む前の件数を答える)。
    type CountsHandle = {
      getRowCounts?: () => { loading: boolean };
      getState?: () => { filters: { globalText: string; columnFilters: object; advancedFilter?: unknown } };
    };
    const counts = handle as CountsHandle;
    if (counts.getRowCounts !== undefined) {
      guarded.getRowCounts = () => {
        const result = counts.getRowCounts?.();
        const filters = readHost()?.filterPending ? counts.getState?.().filters : undefined;
        return filters !== undefined &&
          (filters.globalText.trim() !== '' || Object.keys(filters.columnFilters).length > 0 || filters.advancedFilter != null)
          ? { ...result, loading: true }
          : result;
      };
    }
    return {
      handle: guarded as H,
      flush: () => {
        if (queuedRanges !== null) {
          queueMicrotask(flushRanges);
        }
        if (queuedFind === null) {
          return;
        }
        // 引数を渡し直すのはシェルの effect の中なので、状態を書くのは次のマイクロタスクで(ほかの部品も新しい引数を受けた後)。
        queueMicrotask(() => {
          const find = readFind();
          if (queuedFind === null || !find?.enabled || find.pending) {
            return;
          }
          const args = queuedFind;
          queuedFind = null;
          (handle as { openFind?: (...a: unknown[]) => void }).openFind?.(...args);
        });
      },
    };
  },
};