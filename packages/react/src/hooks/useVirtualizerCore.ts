// 追加(非依存化 ②): 1 本の軸の仮想化(core controllers/axisVirtualizer)を React につなぐ薄いアダプタです。
//   仮想化の部品を 1 回生成し、部品からの onChange で再描画(useReducer)、レイアウト effect で mount(つないだ印)/
//   syncElement(スクロールする要素の付け替えの追従)を接続します。範囲の計算 / スクロールと大きさの監視の本体は core 側にあり、
//   Solid 版は同じ core に primitives/columnVirtualizer を被せます。
//   利用側は getVirtualItems() / getTotalSize() だけを使います(本体グリッドの列仮想化、
//   フィルターポップオーバーの候補リスト 2 種)。
//   変更(2026-12-18 / 依存ゼロ): それまでの @tanstack/virtual-core を、同じ式を写した core の axisVirtualizer に替えました。
import { useReducer, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  createAxisVirtualizer,
  type AxisVirtualizer,
  type AxisVirtualizerOptions,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/axisVirtualizer';
// SSR(document 不在)では useLayoutEffect の警告を避けて useEffect にフォールバックします(useController と共用)。
import { useIsomorphicLayoutEffect } from './useController';

// マウント中かどうかを持つ小さなホルダーです(レンダーをまたいで同じものを使うため useState で 1 回だけ作ります)。
const createMountState = () => {
  let mounted = false;
  return {
    set: (value: boolean) => {
      mounted = value;
    },
    get: () => mounted,
  };
};

export type UseVirtualizerCoreOptions = AxisVirtualizerOptions & {
  // 部品の onChange が sync=true(スクロール中の同期更新)で呼ばれたとき flushSync で再描画するか。
  //   既定 true(旧 react-virtual と同じ)。本体グリッドは false(rAF 主導の縦同期と揃える)。
  useFlushSync?: boolean;
};

export function useVirtualizerCore(options: UseVirtualizerCoreOptions): AxisVirtualizer {
  const { useFlushSync = true, ...rest } = options;
  const rerender = useReducer((x: number) => x + 1, 0)[1];
  const [mountState] = useState(createMountState);

  const resolvedOptions: AxisVirtualizerOptions = {
    ...rest,
    onChange: (instance, sync) => {
      // アンマウント後の通知は捨てます(部品は外したときに止まった判定のタイマーも片付けますが、念のため)。
      //   jsdom のテストではファイル終了後に window が無い状態で走ると未処理の例外になっていました。
      if (!mountState.get()) {
        return;
      }
      if (useFlushSync && sync) {
        flushSync(rerender);
      } else {
        rerender();
      }
      rest.onChange?.(instance, sync);
    },
  };

  const [instance] = useState(() => createAxisVirtualizer(resolvedOptions));
  // 注記: オプションはレンダー中に反映します(同じレンダーで呼ぶ getVirtualItems() が最新の
  //   count / estimateSize を見るため。旧 react-virtual と同じ作法)。
  instance.setOptions(resolvedOptions);

  useIsomorphicLayoutEffect(() => {
    mountState.set(true);
    const cleanup = instance.mount();
    return () => {
      mountState.set(false);
      cleanup();
    };
  }, [instance, mountState]);
  useIsomorphicLayoutEffect(() => {
    instance.syncElement();
  });

  return instance;
}