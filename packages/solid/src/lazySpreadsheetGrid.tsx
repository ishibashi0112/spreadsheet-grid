// 追加(後から読む入口 段 6): 入口 `/lazy` の SpreadsheetGrid です(React 版の lazySpreadsheetGrid.tsx と同じ使い方)。全部入りと
//   同じ props・ハンドル・型で書けて、props が使う機能だけを表が自分で後から読み込みます(使わない機能のコードは読まない)。
//   - 最初から入れておく機能: エクスポートだけです(exportCsv() / getExportData() は同期で返すため)。変更(/lazy の初回を軽くする
//     2026-12-28): 書かなくても効くほかの 9 つ(フィルター・列メニュー・ツールパネル・列幅の自動調整・列の並べ替え・Excel のキー・
//     複数の範囲・動き・選択範囲の集計)も後から読みます。表は待たずに描き、届くまでは features/lazyHosts の器が入口の場所を取って
//     操作を控えます。
//   - 後から読む機能(core logic/lazyFeatures の LAZY_FEATURE_NAMES): props から要るものを決め(resolveNeededLazyFeatures)、
//     機能ごとのファイルを動的 import で読みます。最初の描画に効く機能が足りなければ(2.8.0 から。
//     操作したときに初めて効く機能は待たずに描く = resolveLazyFeatureWait)、読めるまで読み込み中の骨組み(1.15.0 の loading と
//     同じ見た目。行も通知も無く、操作もできない)を出し、そろったら本物の表を新しく作ります(ハンドルの ref はそれまで渡さない)。
//     表ができた後に props で増えた機能は、表を作り直さずに後から差し込みます(段 5 のシェルの GridFeatureSource)。届くまで
//     loading を立てます(編集を止める)。
//   - ハンドルの print() は呼ばれたときに印刷の機能を読みます(印刷の機能は約 16KB で、使う表は少ないため)。
//   - 読み込みに失敗した機能は 1 秒後に 1 回読み直し、それでも読めなければ console.error と onFeatureLoadError で知らせ、その表ではその機能なしで描きます(createSpreadsheetGrid で外したときと同じ)。
//     変更(2.7.1 / L1-01・L2-01): 無いと書く値の意味が変わる機能なら読み取り専用に、サーバーの行の機能なら読み込み中のままにします
//     (core logic/lazyFeatures の resolveLostFeatureLock)。
//   - サーバーで描くときと、ハイドレーションの間は、読み込み済みの機能を見ません(どちらも同じ形 = 食い違わない)。
//
//   Solid 2.0 の流儀に合わせた所(React 版と作りが違う所):
//   - 読み込み済みの機能(ページで 1 つの featureLoader = 外の値)は、signal に写して読みます。写すのは購読の知らせ(読み込みが
//     終わった Promise の後 = 反応の外)と onSettled の中だけです(solid-js の skills/reactivity-diagnostics の
//     REACTIVE_WRITE_IN_OWNED_SCOPE「Move the write to an event handler or effect phase」)。足りない機能・表を作るか・
//     読み込み中かは、そこからの memo です(EFFECT_RELAY_TEAR「derived state → memo」)。
//   - 読み込みは effect の apply(compute の外)で始めます(skills/solid-2.0 の SKILL.md「Never store a promise or import()
//     created inside a compute in a cache that outlives it; cache resolved values, or start the load outside.」)。
//   - ハイドレーションの間は読み込み済みの機能を見ず、onSettled で今の値へ切り替えます(types/client/hydration.d.ts の
//     isHydrating「While it is `true`, render what the server rendered, and switch to the client-only value from
//     `onSettled`.」)。lazyModule()(サーバーではアセットの表が要る)・非同期の memo + <Loading>(機能の部品は関数なので
//     ハイドレーションへ渡せない・表の中の <Loading> が利用者の非同期の rows の待ちまで受けてしまう)は使いません。
//   - シェルへ渡す機能セットは、最初からの機能 + その表が使う機能のうち読み込み済みのもの(React 版と同じ)です。変わるのは
//     読み込みが終わったとき(購読の知らせ = 反応の外)と、使う機能が増えたとき(effect の apply)で、シェルの差し替え(エンジンの
//     部品を替えてから機能セットの signal に書く)はどちらでも計算の外で行います。変更(段 9 / R2-03): 前はページで読み込み済みの
//     すべての機能を渡していて、ほかの表が機能を読むたびに、その機能を使わない表もエンジンの部品と導く関数を作り直していた。
//   - 骨組みは最初からの機能だけで描きます(機能の出どころを渡さない = 差し替えない。段 9 / R2-01・R2-02: 前は読み込んだ機能も
//     渡していて、通知を外した骨組みの props に対して機能の開発時の警告が出ていた)。
import { Show, createEffect, createMemo, createSignal, isHydrating, merge, onCleanup, onSettled, untrack } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { isServer } from '@solidjs/web';
import type { PrintCommands } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/printCommands';
import {
  LAZY_FEATURE_NAMES,
  createLazyFeatureRequests,
  isLazyBasePart,
  reportLazyFeatureLoadError,
  resolveLazyFeatureWait,
  resolveLazyPlaceholderRowCount,
  resolveLostFeatureLock,
  resolveNeededLazyFeatures,
  type LazyFeatureName,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/lazyFeatures';
import { GridShell } from './SpreadsheetGrid';
import { DISABLED_FEATURE_PROPS } from './disabledFeatureProps';
import { exportFeature } from './features/export';
import { LAZY_HOST_NAMES, createLazyHosts, pendingExcelShortcuts, type LazyHosts } from './features/lazyHosts';
import type { GridFeatureName, GridFeatures, SolidGridFeatures } from './features/types';
import { lazyBaseParts } from './lazyBaseParts';
import { featureLoader } from './lazyFeatureLoader';
import type { GridPrintResult, SpreadsheetGridProps } from './model/gridTypes';
import type { GridFeatureSource } from './primitives/featureSource';
import { featureSwap } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/featureSwap';

// 最初から入れておく機能です(React 版と同じ)。
const STATIC_FEATURES = { export: exportFeature } satisfies GridFeatures as unknown as SolidGridFeatures;

type LoadedFeatures = ReturnType<typeof featureLoader.getSnapshot>;
const NOTHING_LOADED: LoadedFeatures = {};
const NO_NAMES: readonly LazyFeatureName[] = [];

// 名前を LAZY_FEATURE_NAMES の順に合わせます(増えなければ前の配列のまま。React 版と同じ)。
const mergeNames = (
  current: readonly LazyFeatureName[],
  added: readonly LazyFeatureName[],
): readonly LazyFeatureName[] => {
  if (added.every((name) => current.includes(name))) {
    return current;
  }
  return LAZY_FEATURE_NAMES.filter((name) => current.includes(name) || added.includes(name));
};
const sameNames = (a: readonly LazyFeatureName[], b: readonly LazyFeatureName[]) =>
  a.length === b.length && a.every((name, index) => name === b[index]);

const isHostName = (name: string): name is keyof LazyHosts => (LAZY_HOST_NAMES as readonly string[]).includes(name);
// 待たずに描く、書かなくても効く機能か(prop を切るのは読めなかったときだけ。届く前に切ると、見出しのボタンの場所が後から動く)。
const isBackgroundDefault = (name: GridFeatureName): boolean => name === 'motionExtras' || isHostName(name);

const PRINT_UNAVAILABLE: GridPrintResult = { status: 'unavailable', rowCount: 0 };

// 印刷の機能を読むまでの部品: print() が呼ばれたら印刷の機能を読み、本物の部品をそのときの引数で作って印刷します(React 版と
//   同じ)。読めなければ console.error に出し、印刷しない結果を返します。Ctrl+P(isPrintShortcutEvent)は持たない
//   (printShortcut の表は最初から本物を読む)。
//   Solid 版は読み込みが終わると機能セットが本物の印刷の部品へ替わり、この部品は片付けられます。片付けた後に読み込みが終わった
//   呼び出しは、その 1 回だけ本物の部品を作って印刷し、終わったら片付けます(次の print() は本物の部品が受ける)。
type PrintPart = NonNullable<SolidGridFeatures['print']>;
const deferredPrintFeature: PrintPart = {
  createPrintCommands: (getArgs, deps) => {
    let commands: PrintCommands | null = null;
    let disposed = false;
    return {
      print: async (options) => {
        try {
          await featureLoader.load(['print']);
        } catch (error) {
          reportLazyFeatureLoadError(['print'], error);
          return PRINT_UNAVAILABLE;
        }
        const part = featureLoader.getSnapshot().print as PrintPart | undefined;
        if (part === undefined) {
          return PRINT_UNAVAILABLE;
        }
        if (disposed) {
          const once = part.createPrintCommands(getArgs, deps);
          try {
            return await once.print(options);
          } finally {
            once.dispose();
          }
        }
        commands ??= part.createPrintCommands(getArgs, deps);
        return commands.print(options);
      },
      dispose: () => {
        disposed = true;
        commands?.dispose();
        commands = null;
      },
    };
  },
};

// シェルへ渡す機能セット(最初からの機能 + 器 + 使う機能のうち読み込んだもの)を決める関数です。器(features/lazyHosts)は表ごとに
//   作るので、機能セットも表ごとです。同じ組み合わせには同じオブジェクトを返します(シェルは部品ごとに前と同じかを見て、替わった
//   部品だけを作り直す)。器のある機能は届いた後も器のまま渡し(中身は器が読む)、フィルターだけはエンジンの部品を本物にします。
const createFeatureSetResolver = (hosts: LazyHosts) => {
  const featureSets = new Map<string, SolidGridFeatures>();
  //   lost = 読めなかった機能(Excel のキーを受け止めない)。
  return (
    loaded: LoadedFeatures,
    names: readonly LazyFeatureName[],
    lost: readonly LazyFeatureName[],
  ): SolidGridFeatures => {
    // 基本の部品(コピー・エディタの画面)は機能セットに入れません(lazyBaseParts が自分で受け取る)。
    const available = names.filter((name) => loaded[name] !== undefined && !isLazyBasePart(name));
    const holdsExcelKeys = names.includes('excelShortcuts') && !lost.includes('excelShortcuts');
    const key = `${available.join(',')}|${holdsExcelKeys}`;
    let features = featureSets.get(key);
    if (features === undefined) {
      const parts: Record<string, unknown> = { ...STATIC_FEATURES, ...hosts, print: deferredPrintFeature };
      if (holdsExcelKeys) {
        parts.excelShortcuts = pendingExcelShortcuts;
      }
      for (const name of available) {
        if (!isHostName(name)) {
          parts[name] = loaded[name];
        }
      }
      if (available.includes('filtering')) {
        const { createColumnFilterStage, createDateRolloverStore, resolveRelativeDateFilterKey } = loaded.filtering as LazyHosts['filtering'];
        parts.filtering = { ...hosts.filtering, createColumnFilterStage, createDateRolloverStore, resolveRelativeDateFilterKey };
      }
      features = parts as SolidGridFeatures;
      featureSets.set(key, features);
    }
    return features;
  };
};

// 機能が無いときに置き換える prop(createSpreadsheetGrid と同じ表)を、has で切り替える getter にします(使えれば props の値を
//   そのまま渡す)。
const createDisabledFeatureOverrides = <T extends object>(
  props: SpreadsheetGridProps<T>,
  has: (name: GridFeatureName) => boolean,
): Partial<SpreadsheetGridProps<T>> => {
  const overrides = {};
  for (const name of Object.keys(DISABLED_FEATURE_PROPS) as GridFeatureName[]) {
    const values = DISABLED_FEATURE_PROPS[name] as Record<string, unknown>;
    for (const key of Object.keys(values)) {
      Object.defineProperty(overrides, key, {
        enumerable: true,
        get: () => (has(name) ? (props as Record<string, unknown>)[key] : values[key]),
      });
    }
  }
  return overrides;
};

// 読み込み中の骨組みの props: 表と同じ props から、行・サーバーの行・通知・ref を外し、操作できないようにします(作り直す前の
//   表の状態は捨てるため。React 版と同じ)。通知(on で始まる prop)は作った時点の props の名前で外します(JSX で書いた props の
//   名前は変わらない)。
const EMPTY_ROWS: never[] = [];
const createPlaceholderOverrides = <T extends object>(props: SpreadsheetGridProps<T>): Partial<SpreadsheetGridProps<T>> => {
  const overrides: Record<string, unknown> = {};
  for (const key of untrack(() => Object.keys(props))) {
    if (/^on[A-Z]/.test(key)) {
      overrides[key] = undefined;
    }
  }
  overrides.rows = EMPTY_ROWS;
  overrides.dataSource = undefined;
  overrides.loading = true;
  overrides.readOnly = true;
  overrides.ref = undefined;
  return overrides as Partial<SpreadsheetGridProps<T>>;
};

/**
 * 後から読む機能を読み込めなかったときの知らせです(`onFeatureLoadError`)。
 */
export type GridFeatureLoadError = {
  /** 読めなかった機能の名前(`'clipboard'` = コピーと貼り付け、`'cellEditor'` = セルのエディタ)。 */
  features: readonly (GridFeatureName | 'clipboard' | 'cellEditor')[];
  /** 動的 import の失敗の理由。 */
  error: unknown;
  /** 読めなかったために、表を読み取り専用(サーバーの行なら読み込み中のまま)にしたか。 */
  locked: boolean;
  /** もう一度読み込みます。読めたら、表を作り直さずに機能を差し込み、読み取り専用も戻ります。 */
  retry: () => void;
};

/**
 * `/lazy` の `SpreadsheetGrid` の props です(全部入りの props + `onFeatureLoadError`)。
 */
export type LazySpreadsheetGridProps<T extends object, L extends T = T> = SpreadsheetGridProps<T, L> & {
  /** 機能を読み込めなかったとき(1 秒後の自動の読み直しにも失敗した後)に呼びます。 */
  onFeatureLoadError?: ((event: GridFeatureLoadError) => void) | undefined;
};

// シェルを部品として描きます(部品の本体は反応の外 = 表を描き直さない。シェルの最初の機能セットは作った時点の値)。
function LazyGridShell<T extends object>(host: { gridProps: SpreadsheetGridProps<T>; source: GridFeatureSource }): JSX.Element {
  return GridShell<T>(host.gridProps, host.source.getSnapshot(), lazyBaseParts, host.source);
}
// 骨組みのシェル(最初からの機能だけ。機能の出どころを渡さないので差し替えない)。
function PlaceholderGridShell<T extends object>(host: {
  gridProps: SpreadsheetGridProps<T>;
  rowCount: number | undefined;
}): JSX.Element {
  const hosts = createLazyHosts(
    () => undefined,
    () => false,
  );
  const features = createFeatureSetResolver(hosts)(NOTHING_LOADED, NO_NAMES, NO_NAMES);
  return GridShell<T>(host.gridProps, features, lazyBaseParts, undefined, () => host.rowCount);
}

// L は labelRow のラベル行の型です(全部入りの SpreadsheetGrid と同じ)。
function LazySpreadsheetGridBase<T extends object, L extends T = T>(labelTypedProps: LazySpreadsheetGridProps<T, L>): JSX.Element {
  const props = labelTypedProps as LazySpreadsheetGridProps<T>;
  // 読み込み済みの機能(外の featureLoader を写した signal)と、シェルへ渡す機能セット(同じ所で書く)。
  const initialLoaded = isServer || isHydrating() ? NOTHING_LOADED : featureLoader.getSnapshot();
  const [loaded, setLoaded] = createSignal<LoadedFeatures>(initialLoaded, { name: 'lazyLoadedFeatures' });
  // この表が使う機能(props が使う機能)。一度使った機能は外しません(React 版と同じ)。
  const needed = createMemo<readonly LazyFeatureName[]>(() => resolveNeededLazyFeatures(props), {
    equals: sameNames,
    name: 'lazyNeededFeatures',
  });
  const used = createMemo<readonly LazyFeatureName[]>(
    (previous) => mergeNames(previous ?? NO_NAMES, needed()),
    { name: 'lazyUsedFeatures' },
  );
  let loadedNow = initialLoaded;
  // 使う機能の今の値は、作った時点の値から始め(一度きりの読み取り。solid-js の skills/reactivity-diagnostics の
  //   STRICT_READ_UNTRACKED「If you intentionally want a one-time snapshot, wrap the read in untrack()」)、その後は下の effect の
  //   apply で受けます。
  let usedNow = untrack(used);
  // 読み込みに失敗した機能(その表ではその機能なしで描く)。書くのは読み込みの Promise の後と retry() だけです。
  const [failed, setFailed] = createSignal<readonly LazyFeatureName[]>(NO_NAMES, { name: 'lazyFailedFeatures' });
  let failedNow = NO_NAMES;
  // 器の中身(この表が使う機能のうち読み込んだもの)と、読めなかったか。器の memo の中で読みます。
  const hosts = createLazyHosts(
    (name) => (used().includes(name) ? (loaded()[name] as SolidGridFeatures[typeof name]) : undefined),
    (name) => failed().includes(name) && loaded()[name] === undefined,
  );
  const resolveFeatureSet = createFeatureSetResolver(hosts);
  let featureSet = resolveFeatureSet(initialLoaded, usedNow, failedNow);
  const listeners = new Set<() => void>();
  const source: GridFeatureSource = {
    featureSwap,
    getSnapshot: () => featureSet,
    findPending: () => wait().findPending,
    filterPending: () => wait().filterPending,
    rangesPending: () => wait().rangesPending,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  // 機能セットを今の値で決め直し、変わったらシェルへ知らせます(呼ぶのは購読の知らせ・読み込みの失敗・effect の apply = 計算の外だけ)。
  const refreshFeatureSet = () => {
    const next = resolveFeatureSet(loadedNow, usedNow, failedNow);
    if (next === featureSet) {
      return;
    }
    featureSet = next;
    for (const listener of [...listeners]) {
      listener();
    }
  };
  const applyLoaded = (next: LoadedFeatures) => {
    if (next === loadedNow) {
      return;
    }
    loadedNow = next;
    setLoaded(next);
    refreshFeatureSet();
  };
  // 使う機能が増えたら(すでに読み込み済みの機能なら、その場で)機能セットへ足します。
  createEffect(used, (names) => {
    usedNow = names;
    refreshFeatureSet();
  });
  // 描き終わった後に今の読み込みへ切り替え(ハイドレーションの後・作ってから描き終わるまでに読み終えた分)、その後の読み込みを
  //   購読します。
  onSettled(() => {
    const sync = () => applyLoaded(featureLoader.getSnapshot());
    sync();
    return featureLoader.subscribe(sync);
  });

  const updateFailed = (names: readonly LazyFeatureName[]) => {
    failedNow = names;
    setFailed(names);
    refreshFeatureSet();
  };
  // 修正(2.8.1 / 総点検 V1-01): retry() の回数。失敗の知らせの中ですぐ retry() を呼ぶと、失敗の記録と取り消しが 1 回の更新に
  //   まとまって足りない機能が変わらないので、これで読み直します。
  const [retryCount, setRetryCount] = createSignal(0, { name: 'lazyRetryCount' });
  const missing = createMemo(
    () => {
      const current = loaded();
      const lost = failed();
      return used().filter((name) => current[name] === undefined && !lost.includes(name));
    },
    { equals: sameNames, name: 'lazyMissingFeatures' },
  );
  // 変更(2.8.0 / L1-02): 最初の描画に関係しない機能は待たずに表を描き、届いたら差し込みます。
  const wait = createMemo(() => resolveLazyFeatureWait(missing(), props), {
    equals: (a, b) =>
      a.blocked === b.blocked &&
      a.findPending === b.findPending &&
      a.filterPending === b.filterPending &&
      a.rangesPending === b.rangesPending,
    name: 'lazyFeatureWait',
  });
  // 本物の表を作ったら、その後に機能が足りなくなっても骨組みへは戻しません(作り直さない)。
  const gridCreated = createMemo<boolean>((previous) => previous === true || !wait().blocked, {
    name: 'lazyGridCreated',
  });

  // 足りない機能を読みます(effect の apply = 計算の外で始める)。もう読み始めた機能は、ほかの機能が届いて足りない機能が
  //   変わっても重ねて頼みません(2.9.0 / 総点検 V1-04)。
  const requests = createLazyFeatureRequests(featureLoader);
  onCleanup(requests.connect());
  createEffect(() => ({ names: missing(), attempt: retryCount() }), ({ names }) => {
    if (names.length === 0) {
      return;
    }
    requests.request(names, (lost, error) => {
      reportLazyFeatureLoadError(lost, error);
      updateFailed(mergeNames(failedNow, lost));
      const { readOnly, loading } = untrack(() => resolveLostFeatureLock(lost, props));
      untrack(() => props.onFeatureLoadError)?.({
        features: lost,
        error,
        locked: readOnly || loading,
        // 失敗の記録を消すと、足りない機能に戻って読み直します。
        retry: () => {
          updateFailed(failedNow.filter((name) => !lost.includes(name)));
          setRetryCount((count) => count + 1);
        },
      });
    });
  });

  const featureOverrides = createDisabledFeatureOverrides(
    props,
    (name) =>
      loaded()[name as LazyFeatureName] !== undefined ||
      (isBackgroundDefault(name) && !failed().includes(name as LazyFeatureName)),
  );
  // 修正(2.8.1 / 総点検 V1-02): 読めなかった機能の prop を外したら、読み取り専用も戻します(今の props が使う機能だけを見る)。
  const lock = createMemo(
    () => resolveLostFeatureLock(failed().filter((name) => loaded()[name] === undefined && needed().includes(name)), props),
    { name: 'lazyLostFeatureLock' },
  );
  // 表ができた後に増えた機能は、届くまで読み込み中にします(待たない機能のうちエディタの機能は、届くまで打った文字を控える)。
  const gridProps = merge(props, featureOverrides, {
    get readOnly() {
      return props.readOnly === true || lock().readOnly;
    },
    get loading() {
      return props.loading === true || wait().blocked || lock().loading;
    },
  }) as SpreadsheetGridProps<T>;
  // 骨組みは後から読む機能の prop を切ります(機能を渡さないので。場所を取る器のある機能は残す)。
  const placeholderProps = merge(
    props,
    createDisabledFeatureOverrides(props, isBackgroundDefault),
    createPlaceholderOverrides(props),
  ) as SpreadsheetGridProps<T>;

  return (
    <Show
      when={gridCreated()}
      fallback={
        <div style={{ display: 'contents' }} inert>
          <PlaceholderGridShell<T> gridProps={placeholderProps} rowCount={resolveLazyPlaceholderRowCount(props)} />
        </div>
      }
    >
      <LazyGridShell<T> gridProps={gridProps} source={source} />
    </Show>
  );
}

/**
 * 使う機能だけを後から読み込むグリッドです(`@ishibashi0112/spreadsheet-grid-solid/lazy`)。props・ref ハンドル・型は
 * 全部入りの `SpreadsheetGrid` と同じで、props が使う機能のコードを表が自分で読み込みます。
 *
 * - 最初の描画に要る機能が足りないうちは読み込み中の骨組みを出し、そろったら表を描きます(`ref` へハンドルを渡すのはそのとき)。
 *   列のフィルター・列メニュー・検索・右クリック・フィルハンドル・日付や検索つき選択のエディタなどは待たずに表を描き、後から差し込みます。
 * - 機能を読み込めなかったら `onFeatureLoadError` を呼びます(`retry()` で読み直せる)。
 * - ハンドルの `print()` は呼ばれたときに印刷の機能を読み込みます。
 * - テストで描いた直後に表を確かめたいときは、先に `await preloadGridFeatures()` してください。
 */
export const LazySpreadsheetGrid: <T extends object, L extends T = T>(props: LazySpreadsheetGridProps<T, L>) => JSX.Element =
  LazySpreadsheetGridBase;