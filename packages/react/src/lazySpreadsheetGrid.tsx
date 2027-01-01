// 追加(後から読む入口 2026-12-17): 入口 `/lazy` の SpreadsheetGrid です。全部入りと同じ props・ハンドル・型で書けて、
//   props が使う機能だけをグリッドが自分で後から読み込みます(使わない機能のコードは読まない)。
//   - 最初から入れておく機能: エクスポートだけです(ハンドルの exportCsv / getExportData が同期で値を返すため)。
//   - 書かなくても効くほかの 9 つの機能(フィルター・列メニュー・ツールパネル・列幅の自動調整・列の並べ替え・Excel のキー・
//     複数の範囲・動き・選択範囲の集計。変更(2026-12-28)): 待たずに表を描き、後から読んで差し込みます。届くまでの器は
//     features/lazyHosts(ボタンの場所は最初から出す・押したら控えて届いたら開く)。初めから絞り込みがある表・
//     autoSizeColumns の表は届くまで待ちます(core logic/lazyFeatures の resolveLazyFeatureWait)。切った props の機能は読みません。
//   - シェルが決まった順番で呼ぶフックの 4 つの機能(フィルハンドル・行ドラッグ・右クリックメニュー・サーバーサイド行モデル。
//     変更(段 4)): フックだけを最初から入れ(features/<名前>Host。中身が無い間は何もしない)、中身は後から読む機能と同じに
//     読みます。読んだ部品も同じフックを同じ順番で呼ぶので、表ができた後に増えても表を作り直さずに差し替えられます。
//   - 後から読む機能(core logic/lazyFeatures の LAZY_FEATURE_NAMES): props から要るものを決め(resolveNeededLazyFeatures)、
//     /lite と同じ機能ごとのチャンクを動的 import で読みます。最初の描画に効く機能が足りなければ(2.8.0 から。操作したときに
//     初めて効く機能は待たずに描く = resolveLazyFeatureWait)、読めるまで読み込み中の骨組み
//     (1.15.0 の loading と同じ見た目。行も通知も無く、操作もできない)を出し、そろったら本物の表を新しく作ります
//     (足りない機能で作った表を後から直すと、選択・元に戻す・未保存の印などが半端になるため)。ref はそれまで null
//     (React.lazy と同じ)。表ができた後に props で増えた機能は、表を作り直さずに後から差し込みます(段 1 のエンジンの
//     setFeatures)。届くまで loading を立てます(編集を止める)。
//   - 一度使った機能は、その表では外しません(props を戻しても機能は残る = 全部入りと同じく、prop が無ければ何もしない)。
//   - ハンドルの print() は呼ばれたときに印刷の機能を読みます(印刷の機能は約 16KB で、使う表は少ないため)。描き直しを待たずに
//     エンジンの印刷の部品の中で読むので、テストの act の中で await しても止まりません(printShortcut の表は最初から読む)。
//   - 読み込みに失敗した機能は 1 秒後に 1 回読み直し、それでも読めなければ console.error と onFeatureLoadError で知らせ、その表ではその機能なしで描きます(/lite で外したときと同じ)。
//     変更(2.7.1 / L1-01・L2-01): 無いと書く値の意味が変わる機能なら読み取り専用に、サーバーの行の機能なら読み込み中のままにします
//     (core logic/lazyFeatures の resolveLostFeatureLock)。
//   - サーバーで描くときと、ハイドレーションの最初の描画は、読み込み済みの機能を見ません(どちらも骨組み = 食い違わない)。
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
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
import { useGridShell } from './GridShell';
import { featureSwap, type LazyHostState } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/featureSwap';
import { resolveDisabledFeatureProps } from './disabledFeatureProps';
import { contextMenuHostFeature } from './features/contextMenuHost';
import { exportFeature } from './features/export';
import { fillHandleHostFeature } from './features/fillHandleHost';
import { LAZY_HOST_NAMES, LOST_HOSTS, PENDING_HOSTS, pendingExcelShortcuts, wrapLateFeature, type LazyHostName } from './features/lazyHosts';
import { resolveGridShellFeatures } from './features/resolve';
import { rowDragHostFeature } from './features/rowDragHost';
import { serverSideHostFeature } from './features/serverSideHost';
import type { GridFeatureName, GridFeatures, GridShellFeatures, ReactGridFeatures } from './features/types';
import { lazyBaseParts } from './lazyBaseParts';
import { featureLoader } from './lazyFeatureLoader';
import type { GridPrintResult, SpreadsheetGridProps } from './model/gridTypes';
import { withRefProp } from './withRefProp';

// 最初から入れておく機能です。
const STATIC_FEATURES = {
  export: exportFeature,
} satisfies GridFeatures as unknown as ReactGridFeatures;
// 追加(段 4): フックの 4 つの機能は、中身なしの部品(フックだけ)から始めます(読んだら中身つきの部品へ替わる)。
const HOST_FEATURES: Pick<GridShellFeatures, 'fillHandle' | 'rowDrag' | 'contextMenu' | 'serverSide'> = {
  fillHandle: fillHandleHostFeature,
  rowDrag: rowDragHostFeature,
  contextMenu: contextMenuHostFeature,
  serverSide: serverSideHostFeature,
};

type LoadedFeatures = ReturnType<typeof featureLoader.getSnapshot>;
const NOTHING_LOADED: LoadedFeatures = {};
// サーバーとハイドレーションの最初の描画は読み込み済みの機能を見ません(骨組みで食い違わないように)。
const getServerSnapshot = (): LoadedFeatures => NOTHING_LOADED;

const NO_NAMES: readonly LazyFeatureName[] = [];
// 名前を LAZY_FEATURE_NAMES の順に合わせます(増えなければ前の配列のまま)。
const mergeNames = (
  current: readonly LazyFeatureName[],
  added: readonly LazyFeatureName[],
): readonly LazyFeatureName[] => {
  if (added.every((name) => current.includes(name))) {
    return current;
  }
  return LAZY_FEATURE_NAMES.filter((name) => current.includes(name) || added.includes(name));
};

const PRINT_UNAVAILABLE: GridPrintResult = { status: 'unavailable', rowCount: 0 };

// 印刷の機能を読むまでの部品: print() が呼ばれたら印刷の機能を読み、本物の部品をそのときの引数で作って印刷します(描き直しを
//   待たない)。読めなければ console.error に出し、印刷しない結果を返します。Ctrl+P(isPrintShortcutEvent)は持たない
//   (printShortcut の表は最初から本物を読む)。
type PrintPart = NonNullable<ReactGridFeatures['print']>;
const deferredPrintFeature: PrintPart = {
  createPrintCommands: (getArgs, deps) => {
    let commands: PrintCommands | null = null;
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
        commands ??= part.createPrintCommands(getArgs, deps);
        return commands.print(options);
      },
      // 外したとき(StrictMode の付け直しを含む)は本物の部品を片付け、次の print() で作り直します(全部入りの部品も外した後に呼べる)。
      dispose: () => {
        commands?.dispose();
        commands = null;
      },
    };
  },
};

// シェルへ渡す機能セット(最初からの機能 + 読み込んだ機能)。同じ組み合わせには同じオブジェクトを返します(シェルは機能セットが
//   変わると部品を差し替えるため、描くたびに作り直さない)。
const featureSets = new Map<string, GridShellFeatures>();
//   lost = 読めなかった機能(届くまでの器ではなく、機能が無いときの器にする)。
const resolveFeatureSet = (
  loaded: LoadedFeatures,
  names: readonly LazyFeatureName[],
  lost: readonly LazyFeatureName[],
): GridShellFeatures => {
  // 基本の部品(コピー・エディタの画面)は機能セットに入れません(lazyBaseParts が自分で受け取る)。
  const available = names.filter((name) => loaded[name] !== undefined && !isLazyBasePart(name));
  // Excel のキーを受け止めるかは、使う機能(読んでいなくても)で決まるので、控えのキーに入れます(入れないと、先に描いた
  //   excelShortcuts={false} の表の機能セットを次の表が使い、届く前の Ctrl+R がページの再読み込みになる)。
  const holdsExcelKeys = names.includes('excelShortcuts') && !lost.includes('excelShortcuts');
  const key = `${available.join(',')}|${lost.join(',')}|${holdsExcelKeys}`;
  let features = featureSets.get(key);
  if (features === undefined) {
    const parts: Record<string, unknown> = { ...STATIC_FEATURES, ...HOST_FEATURES, ...PENDING_HOSTS, print: deferredPrintFeature };
    if (holdsExcelKeys) {
      parts.excelShortcuts = pendingExcelShortcuts;
    }
    for (const name of LAZY_HOST_NAMES) {
      if (lost.includes(name)) {
        parts[name] = LOST_HOSTS[name];
      }
    }
    for (const name of available) {
      parts[name] = wrapLateFeature(name, loaded[name]);
    }
    features = resolveGridShellFeatures(parts as ReactGridFeatures);
    featureSets.set(key, features);
  }
  return features;
};

// 機能が無いときに切る props。届くまでの器がある機能は、読めなかったときだけ切ります。
const isHostName = (name: string): name is LazyHostName => (LAZY_HOST_NAMES as readonly string[]).includes(name);
const resolveOverrides = (features: GridShellFeatures, lost: readonly LazyFeatureName[]) =>
  resolveDisabledFeatureProps((name) =>
    name === 'motionExtras' || isHostName(name) ? !lost.includes(name) : features[name] !== undefined,
  );

// 読み込み中の骨組み: 表と同じ props から、行・サーバーの行・通知を外し、操作できないようにします(作り直す前の表の状態は捨てるため)。
const PLACEHOLDER_STYLE: CSSProperties = { display: 'contents' };
// inert は React 18 が知らない属性なので、要素へ直接付けます(React 19 の真偽値の inert と同じ意味)。
const markInert = (element: HTMLDivElement | null) => {
  element?.setAttribute('inert', '');
};
const EMPTY_ROWS: never[] = [];
const toPlaceholderProps = <T extends object,>(props: SpreadsheetGridProps<T>): SpreadsheetGridProps<T> => {
  const placeholder: Record<string, unknown> = { ...props };
  for (const key of Object.keys(placeholder)) {
    if (key.startsWith('on') && typeof placeholder[key] === 'function') {
      placeholder[key] = undefined;
    }
  }
  placeholder.rows = EMPTY_ROWS;
  placeholder.dataSource = undefined;
  placeholder.loading = true;
  placeholder.readOnly = true;
  placeholder.ref = undefined;
  return placeholder as SpreadsheetGridProps<T>;
};

// 骨組みの機能セットと、その機能セットで切る props(読み込んだ機能は見ない。初めて骨組みを描くときに作る)。
let placeholderParts: { features: GridShellFeatures; overrides: Partial<SpreadsheetGridProps<object>> } | null = null;
const getPlaceholderParts = () => {
  if (placeholderParts === null) {
    const features = resolveFeatureSet(NOTHING_LOADED, NO_NAMES, NO_NAMES);
    placeholderParts = {
      features,
      overrides: resolveOverrides(features, NO_NAMES),
    };
  }
  return placeholderParts;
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

type GridShellHostProps<T extends object> = {
  gridProps: SpreadsheetGridProps<T>;
  features: GridShellFeatures;
  host: LazyHostState;
};

// シェルを持つ部品です(骨組みと本物の表を key で分け、本物の表は新しく作る)。ref は gridProps の中で渡します
//   (JSX の ref にすると React 18 で props から外れるため)。
function GridShellHost<T extends object>({ gridProps, features, host }: GridShellHostProps<T>) {
  return useGridShell(gridProps, features, lazyBaseParts, featureSwap, host);
}

// L は labelRow のラベル行の型です(全部入りの SpreadsheetGrid と同じ)。
function LazySpreadsheetGridBase<T extends object, L extends T = T>(labelTypedProps: LazySpreadsheetGridProps<T, L>) {
  const { onFeatureLoadError, ...restProps } = labelTypedProps;
  const props = restProps as SpreadsheetGridProps<T>;
  const loaded = useSyncExternalStore(featureLoader.subscribe, featureLoader.getSnapshot, getServerSnapshot);
  // この表が使う機能(props が使う機能)。一度使った機能は外しません。
  const needed = resolveNeededLazyFeatures(props);
  const [usedState, setUsed] = useState<readonly LazyFeatureName[]>(() => mergeNames(NO_NAMES, needed));
  let used = usedState;
  const usedWithNeeded = mergeNames(usedState, needed);
  if (usedWithNeeded !== usedState) {
    // 描く途中の setState(前の値から導く形。useGridShell の useFeaturePart と同じ)。
    setUsed(usedWithNeeded);
    used = usedWithNeeded;
  }
  const [failed, setFailed] = useState<readonly LazyFeatureName[]>(NO_NAMES);
  // 修正(2.8.1 / 総点検 V1-01): retry() の回数。失敗の知らせの中ですぐ retry() を呼ぶと、失敗の記録と取り消しが 1 回の描き直しに
  //   まとまって足りない機能が変わらないので、これで読み直します。
  const [retryCount, setRetryCount] = useState(0);
  const missing = used.filter((name) => loaded[name] === undefined && !failed.includes(name));
  // 本物の表を作ったら、その後に機能が足りなくなっても骨組みへは戻しません(作り直さない)。
  const [gridCreated, setGridCreated] = useState(false);
  // 変更(2.8.0 / L1-02): 最初の描画に関係しない機能は待たずに表を描き、届いたら差し込みます。
  const wait = resolveLazyFeatureWait(missing, props);
  const showGrid = gridCreated || !wait.blocked;
  if (showGrid && !gridCreated) {
    setGridCreated(true);
  }
  const lost = failed.length === 0 ? failed : failed.filter((name) => loaded[name] === undefined);
  const features = resolveFeatureSet(loaded, used, lost);

  // 失敗を知らせるときに、その時点の通知を呼びます。
  const latest = { onFeatureLoadError, initialState: props.initialState };
  const latestRef = useRef(latest);
  useEffect(() => {
    latestRef.current = latest;
  });

  // 変更(2.9.0 / 総点検 V1-04): もう読み始めた機能は、ほかの機能が届いて足りない機能が変わっても重ねて頼みません。
  const [requests] = useState(() => createLazyFeatureRequests(featureLoader));
  useEffect(() => requests.connect(), [requests]);
  const missingKey = missing.join(',');
  useEffect(() => {
    if (missingKey === '') {
      return;
    }
    requests.request(missingKey.split(',') as LazyFeatureName[], (lost, error) => {
      reportLazyFeatureLoadError(lost, error);
      setFailed((current) => mergeNames(current, lost));
      const { readOnly, loading } = resolveLostFeatureLock(lost, latestRef.current);
      latestRef.current.onFeatureLoadError?.({
        features: lost,
        error,
        locked: readOnly || loading,
        // 失敗の記録を消すと、足りない機能に戻って読み直します。
        retry: () => {
          setFailed((current) => current.filter((name) => !lost.includes(name)));
          setRetryCount((count) => count + 1);
        },
      });
    });
  }, [requests, missingKey, retryCount]);

  if (!showGrid) {
    // 変更(段 9 / R2-01): 骨組みは最初からの機能だけで描きます(読み込んだ機能を渡すと、その機能の開発時の警告が骨組みの
    //   props(通知を外した)に対して出ていた。サーバーで描く骨組みとも同じ形になる)。
    const placeholderProps = toPlaceholderProps(props);
    const placeholder = getPlaceholderParts();
    return (
      <div key="placeholder" style={PLACEHOLDER_STYLE} ref={markInert}>
        <GridShellHost
          gridProps={{ ...placeholderProps, ...(placeholder.overrides as Partial<SpreadsheetGridProps<T>>) }}
          features={placeholder.features}
          host={{ placeholderRows: resolveLazyPlaceholderRowCount(props) }}
        />
      </div>
    );
  }
  // 表ができた後に増えた機能は、届くまで読み込み中にします(待たない機能のうちエディタの機能は、届くまで打った文字を控える)。
  const overrides = resolveOverrides(features, lost);
  // 修正(2.8.1 / 総点検 V1-02): 読めなかった機能の prop を外したら、読み取り専用も戻します(今の props が使う機能だけを見る)。
  const lock = resolveLostFeatureLock(lost.filter((name) => needed.includes(name)), props);
  const gridProps: SpreadsheetGridProps<T> = {
    ...props,
    ...(overrides as Partial<SpreadsheetGridProps<T>>),
    readOnly: props.readOnly === true || lock.readOnly,
    loading: props.loading === true || wait.blocked || lock.loading,
  };
  return <GridShellHost key="grid" gridProps={gridProps} features={features} host={wait} />;
}

/**
 * 使う機能だけを後から読み込むグリッドです(`@ishibashi0112/spreadsheet-grid/lazy`)。props・ref ハンドル・型は
 * 全部入りの `SpreadsheetGrid` と同じで、props が使う機能のコードを表が自分で読み込みます。
 *
 * - 最初の描画に要る機能が足りないうちは読み込み中の骨組みを出し、そろったら表を描きます(`ref` はそれまで `null`)。列の
 *   フィルター・列メニュー・検索・右クリック・フィルハンドル・日付や検索つき選択のエディタなどは待たずに表を描き、後から差し込みます。
 * - 機能を読み込めなかったら `onFeatureLoadError` を呼びます(`retry()` で読み直せる)。
 * - ハンドルの `print()` は呼ばれたときに印刷の機能を読み込みます。
 * - テストで描いた直後に表を確かめたいときは、先に `await preloadGridFeatures()` してください(サーバーでは読み込んでも
 *   骨組みを描きます)。
 */
// 変更(React 18 対応と同じ): React 18 でも ref が届くよう withRefProp を通します(React 19 では本体そのもの)。
export const LazySpreadsheetGrid = /* @__PURE__ */ withRefProp(LazySpreadsheetGridBase);