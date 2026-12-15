// core の外部 store(createGridStore)を Solid の signal にします。React 版の hooks/useGridStore.ts
//   (useSyncExternalStore)にあたるものです。
//   - store の購読は onSettled の中で始めます(Solid 2.0 では部品の本体や計算の中で signal に書けないため。onSettled は書ける)。
//     購読の前に store が変わっていても、始めるときに 1 回写し直すので取りこぼしません。
//   - Solid 2.0 の書き込みはマイクロタスクでまとめて反映されます。コントローラは store を直接読むので(getState)、
//     signal の反映の遅れはコントローラの判断に影響しません。
//   - 変更(1.22.0): state は store が持つ値(getRawState = 利用者の操作の結果)です。今の行の並びに合わせ直した描く値は、
//     シェルが engine.alignUiState を通す memo で導きます(effect で store へ書き戻さない)。
import { createSignal } from 'solid-js';
import { onGridMounted } from './mountGate';
import type { GridStore, GridUiState, GridViewState } from '@ishibashi0112/spreadsheet-grid-core';

export function createGridStoreSignals(store: GridStore) {
  const [state, setState] = createSignal<GridUiState>(store.getRawState());
  const [view, setView] = createSignal<GridViewState>(store.getViewState());
  onGridMounted(() => {
    const sync = () => {
      setState(() => store.getRawState());
      setView(() => store.getViewState());
    };
    sync();
    return store.subscribe(sync);
  });
  return { state, view };
}