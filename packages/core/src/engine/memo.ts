// 追加(本体分解 E-0): フレームワーク非依存のメモ化ヘルパーです。React の useMemo と同じ「依存値を
//   Object.is で比較し、すべて同一なら前回値を返す」意味論を、エンジン(engine/)の派生値計算に提供します。
//   - createMemo(compute) はインスタンスを 1 つ作り、compute の引数がそのまま依存値になります
//     (`const visible = memoVisible(effectiveColumns)` のように毎 update で呼ぶ)。
//   - エンジンはインスタンスごとに memo を生成するため、グリッド複数マウントでも共有されません。
//   - Solid 版では同じ compute を createMemo(Solid)へ載せ替えられます。
export type MemoFn<Args extends readonly unknown[], R> = (...args: Args) => R;

const sameArgs = (a: readonly unknown[], b: readonly unknown[], compareCount: number): boolean => {
  if (a.length !== b.length) {
    return false;
  }
  const count = Math.min(a.length, compareCount);
  for (let i = 0; i < count; i += 1) {
    if (!Object.is(a[i], b[i])) {
      return false;
    }
  }
  return true;
};

// 変更(1.9.0 / ツリーデータ): compareCount を渡すと、先頭のその数の引数だけを比べます(後ろの引数は計算に使うだけ。前の引数が
//   同じなら同じ結果になると分かっているもの)。
export const createMemo = <Args extends readonly unknown[], R>(
  compute: (...args: Args) => R,
  compareCount: number = Number.POSITIVE_INFINITY,
): MemoFn<Args, R> => {
  let last: { args: Args; value: R } | null = null;
  return (...args: Args): R => {
    if (last !== null && sameArgs(last.args, args, compareCount)) {
      return last.value;
    }
    const value = compute(...args);
    last = { args, value };
    return value;
  };
};

// 追加(2.0.0 / Solid の流儀 段 3): 浅い比べ。どちらもふつうのオブジェクトか配列で、持つキー(配列は長さと各要素)がすべて
//   Object.is で同じなら true。派生値のオブジェクトを毎回作り直す関数の出力を「中身が同じなら前のオブジェクト」にそろえるのに
//   使います(Solid の createMemo の `equals` にもそのまま渡せる = 公式の reactivity-diagnostics の UNSTABLE_MEMO_OUTPUT の直し方
//   「安定した参照を返すか equals を渡す」)。関数や Map などのふつうでない値は Object.is だけで比べます。
const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value) as unknown;
  return proto === Object.prototype || proto === null;
};

export const sameFields = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) {
    return true;
  }
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    for (let i = 0; i < a.length; i += 1) {
      if (!Object.is(a[i], b[i])) {
        return false;
      }
    }
    return true;
  }
  if (!isPlainObject(a) || !isPlainObject(b)) {
    return false;
  }
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) {
    return false;
  }
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(b, key) || !Object.is(a[key], b[key])) {
      return false;
    }
  }
  return true;
};

// 追加(2.0.0 / Solid の流儀 段 3): 関数の出力が前の出力と浅く同じ(sameFields)なら前の出力を返す包み。リゾルバ(列・ペイン・
//   縦の配置・行の並び・行モデル)は中の memo が同じ値を返しても外側のオブジェクトを毎回作るので、これで包んで中身が変わった
//   ときだけ新しい参照にします(React 版の後ろの useMemo も Solid 版の後ろの memo も、中身が同じなら走らない)。
export const createStableResult = <Args extends readonly unknown[], R>(
  compute: (...args: Args) => R,
): MemoFn<Args, R> => {
  let hasLast = false;
  let last: R | undefined;
  return (...args: Args): R => {
    const next = compute(...args);
    if (hasLast && sameFields(last, next)) {
      return last as R;
    }
    hasLast = true;
    last = next;
    return next;
  };
};