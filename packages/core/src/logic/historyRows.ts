// 追加(大量行の速さ / P3-03): 元に戻すの履歴が持つ rows の配列を、いちばん新しい配列からの差分で持つ部品です(React 非依存)。
//   これまでは履歴の 1 つずつが変更の前と後の rows の配列をそのまま持っていて、100 万行の表では 1 回の編集で約 4MB
//   (行への参照 100 万個)を抱え、既定の 100 回で 400MB ほどになっていました。
//   - いちばん新しく覚えた配列(head)だけをそのまま持ち、それより前の配列は「1 つ新しい配列との違い(位置と、その位置の行)」で
//     持ちます。セルの値を直す編集なら違いは直した行の数だけです。
//   - 長さが違う(行を足した / 消した)か、半分より多くの行が違うときは、配列をそのまま持ちます(差分の方が大きくなるため)。
//   - 読むときは、そのまま持っている配列を写して差分を当てます(100 万行で数ミリ秒)。差分にした配列がまだどこかで使われていれば
//     (WeakRef で見て)その配列をそのまま返すので、親が持っている配列なら今までどおり同じ配列が戻ります。
//   - 行のオブジェクトをその場で書き換えた配列は、書き換えた後の中身で覚えます(今までも同じ配列を持っていたので同じ)。
// 変更(総点検 PF-01 / 2.8.0): 大きな配列の比べ(100 万行で約 10ms)は、編集や元に戻すのその場ではなく、ブラウザが暇なときに
//   行います。それまでは前の配列もそのまま持ちます(DEFER_LIMIT 個まで。超えたら古いものからその場で差分にする)。
import { scheduleIdleTask } from '../utils/scheduler';

// この行の数までは、その場で比べます(1ms もかからない)。
const DEFER_MIN_ROWS = 20_000;
const DEFER_LIMIT = 4;
const DEFER_TIMEOUT_MS = 500;

export type HistoryRows<T> = {
  readonly length: number;
  // そのまま持っている配列(差分にしたら null)。
  full: T[] | null;
  // 差分にした配列(まだ使われていればそのまま返す)。
  weak: { deref: () => T[] | undefined } | null;
  // 1 つ新しい配列(base)との違い。base[index[i]] を values[i] にするとこの配列になる。
  patch: { base: HistoryRows<T>; index: Int32Array; values: T[] } | null;
};

export type HistoryRowsStore<T> = {
  // 配列を覚えます(head と同じ配列なら head を返す)。覚えた配列が head になり、前の head は差分になります。
  capture: (rows: T[]) => HistoryRows<T>;
  // 覚えた配列の中身です。
  read: (snapshot: HistoryRows<T>) => T[];
  // snapshot と同じ中身の配列(read で作って親へ渡した配列)を、その snapshot の配列として head にします。
  adopt: (snapshot: HistoryRows<T>, rows: T[]) => void;
  // snapshot がこの配列そのものか。
  is: (snapshot: HistoryRows<T>, rows: readonly T[]) => boolean;
  reset: () => void;
};

const weakOf = <T,>(rows: T[]): HistoryRows<T>['weak'] =>
  typeof WeakRef === 'function' ? new WeakRef(rows) : null;

const arrayOf = <T,>(snapshot: HistoryRows<T>): T[] | undefined => snapshot.full ?? snapshot.weak?.deref();

export const createHistoryRowsStore = <T,>(): HistoryRowsStore<T> => {
  let head: HistoryRows<T> | null = null;
  // まだ差分にしていない前の head と、その 1 つ新しい配列(古い順)。
  let pending: { old: HistoryRows<T>; base: HistoryRows<T> }[] = [];
  let cancelIdle: (() => void) | null = null;

  // 前の head(old)を、新しい head(base)との差分にします。長さが違う / 半分より多く違うときはそのまま持ちます。
  const demote = (old: HistoryRows<T>, base: HistoryRows<T>) => {
    const rows = old.full;
    const baseRows = base.full;
    if (!rows || !baseRows || rows.length !== baseRows.length) {
      return;
    }
    const length = rows.length;
    const index: number[] = [];
    for (let i = 0; i < length; i += 1) {
      if (rows[i] !== baseRows[i]) {
        index.push(i);
        if (index.length * 2 > length) {
          return;
        }
      }
    }
    old.patch = { base, index: Int32Array.from(index), values: index.map((i) => rows[i]) };
    old.weak = weakOf(rows);
    old.full = null;
  };

  // 待っている分を、keep 個を残して古い順に差分にします(新しい側の配列がまだそのまま残っているうちに比べる)。
  const demotePending = (keep: number) => {
    while (pending.length > keep) {
      const { old, base } = pending[0];
      pending.shift();
      demote(old, base);
    }
  };

  const adopt = (snapshot: HistoryRows<T>, rows: T[]) => {
    const old = head;
    snapshot.full = rows;
    snapshot.weak = null;
    snapshot.patch = null;
    head = snapshot;
    // また head になった配列は差分にしません(元に戻すで戻した配列)。
    pending = pending.filter((item) => item.old !== snapshot);
    if (old === null || old === snapshot) {
      return;
    }
    pending.push({ old, base: snapshot });
    if (rows.length <= DEFER_MIN_ROWS) {
      demotePending(0);
      return;
    }
    demotePending(DEFER_LIMIT);
    cancelIdle ??= scheduleIdleTask(() => {
      cancelIdle = null;
      demotePending(0);
    }, DEFER_TIMEOUT_MS);
  };

  const capture = (rows: T[]): HistoryRows<T> => {
    if (head !== null && head.full === rows) {
      return head;
    }
    const snapshot: HistoryRows<T> = { length: rows.length, full: rows, weak: null, patch: null };
    adopt(snapshot, rows);
    return snapshot;
  };

  // そのまま残っている配列までたどり、写してから近い順に差分を当てます(差分でない snapshot は配列をそのまま返す)。
  const read = (snapshot: HistoryRows<T>): T[] => {
    const patches: NonNullable<HistoryRows<T>['patch']>[] = [];
    let current = snapshot;
    let rows = arrayOf(current);
    while (rows === undefined && current.patch !== null) {
      patches.unshift(current.patch);
      current = current.patch.base;
      rows = arrayOf(current);
    }
    if (rows === undefined || patches.length === 0) {
      return rows ?? [];
    }
    const result = rows.slice();
    for (const { index, values } of patches) {
      index.forEach((at, i) => {
        result[at] = values[i];
      });
    }
    return result;
  };

  const is = (snapshot: HistoryRows<T>, rows: readonly T[]) => arrayOf(snapshot) === rows;

  return {
    capture,
    read,
    adopt,
    is,
    reset: () => {
      cancelIdle?.();
      cancelIdle = null;
      pending = [];
      head = null;
    },
  };
};