// 追加(非依存化 ③): フレームワーク非依存のコントローラ(controllers/)を React に接続する共通 hook です。
//   - 生成はマウント時に 1 回(useState 初期化子)。
//   - update(args) はレンダー直後(レイアウト effect = コミット後・描画前)に毎回呼び、コントローラが
//     「最新の args」を保持します。旧 useCallback の deps 閉包と同じく、イベント時点で最新値を読めます。
//     変更(③-17): passive effect(useEffect)ではなくレイアウト effect にしました。コミットから
//     passive effect までの間にネイティブの pointermove 等が届いても古い args を読まないためです
//     (旧実装の「レンダー中に latest-ref を代入」と同じ鮮度)。SSR では useEffect にフォールバックします。
//   - レンダー中に読む値を持つコントローラは subscribe / getSnapshot を公開し、useSyncExternalStore で
//     購読します。dispose を持つコントローラはアンマウントで呼びます。
//   Solid 版は同じコントローラを onMount / createEffect / onCleanup で接続します。
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { createLateCommandQueue, type LateCommandQueue } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/lateCommandQueue';

// 変更(React 18 対応 2026-10-28): 素の useLayoutEffect は React 18 の SSR(開発ビルド)で描くたびに警告を出すため、
//   レイアウト effect が要る所はすべてこれを使います(React 19 は警告しない)。
export const useIsomorphicLayoutEffect =
  typeof document !== 'undefined' ? useLayoutEffect : useEffect;

export type ControllerLike<Args> = {
  update: (args: Args) => void;
  dispose?: () => void;
};

// 追加(本体分解 E-3): 生成済みコントローラの接続だけを行う下位 hook です。生成をレンダー中に(スナップショットの
//   購読より前に)済ませたい場合に、useState(create) と組み合わせて使います。
// 追加(本体分解 E-6a): update の実行タイミング。既定はレイアウト effect(コミット後・ペイント前)。外部通知
//   (onXxx コールバック)のように旧実装が passive effect(ペイント後)だったものは 'passive' を指定して
//   タイミングを保ちます。呼び出し側で固定値を渡すこと(レンダー間で切り替えない = hook 順序を保つ)。
export type ControllerUpdateTiming = 'layout' | 'passive';

export function useControllerLifecycle<Args, C extends ControllerLike<Args>>(
  controller: C,
  args: Args,
  timing: ControllerUpdateTiming = 'layout',
): void {
  const useUpdateEffect = timing === 'passive' ? useEffect : useIsomorphicLayoutEffect;
  useUpdateEffect(() => {
    controller.update(args);
  });
  useEffect(() => {
    return () => {
      controller.dispose?.();
    };
  }, [controller]);
}

export function useController<Args, C extends ControllerLike<Args>>(
  create: () => C,
  args: Args,
  timing: ControllerUpdateTiming = 'layout',
): C {
  const [controller] = useState(create);
  useControllerLifecycle(controller, args, timing);
  return controller;
}

// 追加(後から読む入口 2026-12-17 段 4): 後から届く部品(part)からコントローラを作る useController です。part が無い間は null を
//   返し、届いたら(part が替わったら)その描画の中で作り直します(描く途中の setState = 前の値から導く形。シェルの
//   useFeaturePart と同じ)。前のコントローラは effect の片付けで dispose します。part が最初から変わらない(全部入り・/lite)
//   なら useController と同じ動き(生成はマウント時に 1 回・update はレイアウト effect・dispose はアンマウント)で、hook の数と
//   種類も part の有無で変わりません(入口 /lazy で部品が後から届いても hook の順番が崩れない)。
// 後から届く部品から作るもの(コントローラ・控えを持つ関数)を 1 つだけ保ちます。part が替わったら、その描画の中で作り直します。
export function useLateValue<P, V>(part: P | undefined, create: (part: P) => V): V | null {
  const [state, setState] = useState(() => ({ part, value: part === undefined ? null : create(part) }));
  if (state.part === part) {
    return state.value;
  }
  const next = { part, value: part === undefined ? null : create(part) };
  setState(next);
  return next.value;
}

export function useLateController<P, Args, C extends ControllerLike<Args>>(
  part: P | undefined,
  create: (part: P) => C,
  args: Args,
  timing: ControllerUpdateTiming = 'layout',
): C | null {
  const controller = useLateValue(part, create);
  const useUpdateEffect = timing === 'passive' ? useEffect : useIsomorphicLayoutEffect;
  useUpdateEffect(() => {
    controller?.update(args);
  });
  useEffect(() => {
    return () => {
      controller?.dispose?.();
    };
  }, [controller]);
  return controller;
}

// 追加(/lazy の初回を軽くする 2026-12-28): useLateController のコントローラの状態を購読します。中身が届くまでは idle(モジュールの定数
//   を渡す = 参照が変わらない)を返します。
const subscribeNothing = () => () => undefined;

export function useLateSnapshot<S>(
  controller: { subscribe: (listener: () => void) => () => void; getSnapshot: () => S } | null,
  idle: () => S,
): S {
  const getSnapshot = controller?.getSnapshot ?? idle;
  return useSyncExternalStore(controller?.subscribe ?? subscribeNothing, getSnapshot, getSnapshot);
}

// 追加(/lazy の初回を軽くする 2026-12-28): 中身が届くまでに押された操作の控えです(core controllers/lateCommandQueue)。届いた描画の
//   レイアウト effect で行います。コントローラの update(useLateController のレイアウト effect)の後に走るように、
//   useLateController より後で呼びます。中身が最初からある構成(全部入り・/lite)では何も控えません。
export function useLateCommandQueue<C>(controller: C | null): LateCommandQueue<C> {
  const [queue] = useState(() => createLateCommandQueue<C>());
  useIsomorphicLayoutEffect(() => {
    if (controller !== null) {
      queue.flush(controller);
    }
  }, [controller, queue]);
  useEffect(() => queue.clear, [queue]);
  return queue;
}

// 中身が届くまでの ref(どの要素にも付かない)。
export const LATE_NULL_REF: { current: null } = { current: null };