// 変更(後から読む入口 2026-12-17): ツリーデータの開閉の状態を変える純関数です(logic/treeData から移した)。reducer(本体)が
//   使うので、ツリーの機能のほかの部品(木の形・集計・並び)と同じファイルに置くと、機能を後から読む入口でもファイルごと
//   初期 JS に入るため分けました。
import type { GridRowKey, GridTreeOpenState } from '../model/gridTypes.unbound';

// 開閉の状態を変えます(reducer から呼ぶ純関数)。filterSignature が null 以外なら絞り込みの間の控えへ(条件が変わっていたら
//   控えを作り直す)。
export const setTreeRowsOpenState = (
  state: GridTreeOpenState | undefined,
  rowKeys: readonly GridRowKey[],
  open: boolean,
  filterSignature: string | null,
): GridTreeOpenState | undefined => {
  if (rowKeys.length === 0) {
    return state;
  }
  if (filterSignature !== null) {
    const current = state?.filtered;
    const filtered =
      current && current.signature === filterSignature
        ? current
        : { signature: filterSignature, base: 'open' as const, overrides: new Map<GridRowKey, boolean>() };
    if (filtered === current && rowKeys.every((key) => filtered.overrides.get(key) === open)) {
      return state;
    }
    const overrides = new Map(filtered.overrides);
    for (const key of rowKeys) {
      overrides.set(key, open);
    }
    return {
      base: state?.base ?? 'default',
      overrides: state?.overrides ?? new Map(),
      filtered: { signature: filterSignature, base: filtered.base, overrides },
    };
  }
  const currentOverrides = state?.overrides;
  if (currentOverrides && rowKeys.every((key) => currentOverrides.get(key) === open)) {
    return state;
  }
  const overrides = new Map(currentOverrides ?? []);
  for (const key of rowKeys) {
    overrides.set(key, open);
  }
  return { base: state?.base ?? 'default', overrides, filtered: state?.filtered ?? null };
};

// すべて開く / 閉じる。
export const setAllTreeRowsOpenState = (
  state: GridTreeOpenState | undefined,
  open: boolean,
  filterSignature: string | null,
): GridTreeOpenState | undefined => {
  const base = open ? ('open' as const) : ('closed' as const);
  if (filterSignature !== null) {
    const filtered = state?.filtered;
    if (filtered && filtered.signature === filterSignature && filtered.base === base && filtered.overrides.size === 0) {
      return state;
    }
    return {
      base: state?.base ?? 'default',
      overrides: state?.overrides ?? new Map(),
      filtered: { signature: filterSignature, base, overrides: new Map() },
    };
  }
  if (state && state.base === base && state.overrides.size === 0) {
    return state;
  }
  return { base, overrides: new Map(), filtered: state?.filtered ?? null };
};

// 閉じた行のキーから状態を作ります(initialState / applyState の closedTreeRows。ほかの行は開く)。
export const treeOpenStateFromClosedKeys = (keys: Iterable<GridRowKey>): GridTreeOpenState => {
  const overrides = new Map<GridRowKey, boolean>();
  for (const key of keys) {
    overrides.set(key, false);
  }
  return { base: 'open', overrides, filtered: null };
};