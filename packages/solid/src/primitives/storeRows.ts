// 追加(段 3-2 / S1-01): rows に Solid の store(createStore)を渡したときの読み方です。
//
//   グリッドは React 版と同じく、編集の結果を onRowsChange で新しい配列として返し、渡した配列がそのまま rows へ戻ってきたかで
//   「自分の編集」か「外からの差し替え」かを見分けます(元に戻すの履歴は外からの差し替えで消える)。store に入れると、戻って
//   くる rows は渡した配列ではなく store のプロキシになるので、どの編集も外からの差し替えに見えて元に戻すが効かず、グリッドの
//   計算がプロキシを通して全部の行を読むので、開発時に Solid の知らせ(HUGE_FAN_IN / STRICT_READ_UNTRACKED)が大量に出ていました。
//
//   そこで store のときは、グリッドの計算にはプロキシではなく中身(snapshot。手を付けていない部分は元の配列と行そのもの)を
//   渡します。`setStore((s) => { s.rows = next })` や `reconcile(next, 'id')(s.rows)` で戻した rows の中身は、グリッドが渡した
//   配列そのものなので、signal のときと同じく元に戻すが効きます。store の中を直接変えたとき(`s.rows[0].name = …` / push /
//   splice)は、中身が新しい配列になるので外からの変更として映ります(React 版で親が rows を差し替えたときと同じ)。
//
//   中を直接変えたことに気づくため、全部の行を追います:
//   - 配列の並び(足す・消す・入れ替える)は、並びの memo(storeRowsStructure)が配列の $TRACK(Solid の store の「入れ物」の印)を読んで追う。
//   - 行の中身(項目を変える)は Solid の deep で行ごとに追う(1 行につき 2 つほどの元)。1 つの計算で全部を追うと 1,000 行ほどから
//     開発時に HUGE_FAN_IN が出るので、ROWS_PER_TRACKER 行ずつ別の memo(追いかけ)で追い、行の項目を変えたときに読み直すのも
//     その組だけにする。追いかけは行(のプロキシ)ごとに作るので、編集で戻ってきた新しい配列(手を付けていない行は同じ)でも、
//     中の行が変わらない組はそのまま使い回す(1 行の編集で作り直すのは 1 組だけ)。
//     変更(2.0.0 段 3b): 追いかけを木にしました。葉は ROWS_PER_TRACKER = 32 行、枝は TRACKERS_PER_GROUP = 64 個の子を読み、
//     行の memo は一番上の 64 個までを読みます。どの計算も読む元は 200 より少なく、開発時の WIDE_SCOPE_DEPS(200 の元。
//     公式の手引き skills/reactivity-diagnostics「narrow the reads or split the scope」)を出しません(これまでは 1 組 300 行 =
//     600 の元で出ていた)。
//   store は行ごとに追いかけの部品を持つので、数十万行より多いときは signal で持つほうが軽くなります(README に書く)。
//
//   変更(2.0.0 / Solid の流儀 段 3b): 中身の変化は組ごとの memo(追いかけ)で追い、行の memo がそれを読みます(これまでは effect が
//   latest で読み、effect の中の書き込み(storeRowsContents)で知らせて遷移から逃がしていた = 段 3-9 のレビュー / S4-21)。
//   段 4 から、グリッドの編集は createOptimistic の楽観の行で先に見せる(B1)ので、`action` の中で store を書き換えて保存して
//   いる間も、表の操作はその場で映ります。action の中の store の書き込みそのものは、Solid の流儀どおり action が終わるまで
//   待ってから映ります(signal の行と同じ。取り直しの間の S5-21 と同じ考え)。
//
//   変更(1.16.1 / CS5-05): Solid 2.0.5(@solidjs/signals 2.0.5)から、`reconcile(next, 'id')(s.rows)` で戻した store の
//   snapshot は、グリッドが渡した配列そのものではなく、中身の同じ新しい配列(書き換えた行も新しいオブジェクトのことがある)に
//   なり、取るたびに別の配列になります。グリッドは渡した配列が戻ってきたかで自分の編集を見分けるので、どの編集も外からの
//   差し替えに見えて履歴が消え、元に戻すが効きませんでした(2.0.4 までは渡した配列そのものが返っていた)。そこで、取った
//   snapshot が最近グリッドが渡した配列(prepareEmit で控える)か前に返した配列と行ごとに同じ中身なら、その配列を返します
//   (行は同じオブジェクトか、項目が同じ値。配列とふつうのオブジェクトは中まで、Date は時刻で比べる)。
//   もう 1 つ、Solid 2.0.5 の store は、前に持っていた行と同じオブジェクトを reconcile で戻すと値が戻りません(行のプロキシを
//   読んだ後に別のオブジェクトで書き、元のオブジェクトで戻したとき。元に戻すで初めの行を戻すのがこれ)。store のときは、
//   前に持っていた行を写して渡します(prepareEmit)。
//
//   修正(2.7.1 / 2.1〜2.7 の総点検 C2-03): 写して渡した行は、グリッドの中では写す前の行(元に戻すで戻した初めの行など)として
//   読むので、次の編集でその「前に持っていた行」をそのまま渡してしまい、戻したはずの値が復活していました(直す → 直す → 元に
//   戻す → 別の行を編集)。写して渡した行を控え、渡し直すときは控えた写しを渡します。
//   写すのは「前に渡して、その後の編集で外れた行」だけにしました(これまでは今の行に無い行すべて。利用者の action の中の書き込みが
//   保留の間は、今の行を写して渡すとその書き込みを古い値で上書きしていた)。
//
//   修正(2.8.1 / 2.8.0 の総点検 V1-13): 同じことが、行の中の配列とオブジェクト(複数選択の値など)でも起きていました(行は
//   新しいオブジェクトでも、中の配列が store が前に持っていたものだと値が戻らない。直す → 行を消す → 変更を取り消す)。行の中の
//   値も行と同じく、編集で外れたら控え、戻すときに写して渡します。
import { $PROXY, $TRACK, createMemo, createRoot, deep, getOwner, onCleanup, runWithOwner, snapshot, untrack } from 'solid-js';

// store のプロキシか(Solid の store のプロキシは $PROXY を持つ)。
export const isSolidStore = (value: unknown): value is object =>
  typeof value === 'object' && value !== null && $PROXY in value;

// 1 つの追いかけ(葉)で追う行の数です。項目が値だけの行は 1 行につき 2 つほどの元なので 64 個、行の中に配列やオブジェクトが
//   いくつかあっても開発時の WIDE_SCOPE_DEPS の 200 より下(2.0.0 段 3b で 300 から下げた)。
const ROWS_PER_TRACKER = 32;
// 1 つの枝(と行の memo)が読む子の数です(WIDE_SCOPE_DEPS の 200 より下)。5 万行で葉 1,563・枝 25。
const TRACKERS_PER_GROUP = 64;

// これより多い行を store で渡したら、開発時に 1 回 signal を勧めます(10 万行で編集 1 回 0.1 秒ほど。2026-11-23 の計測)。
const LARGE_STORE_ROWS = 50_000;

// 追いかけ(葉 = 行の組、枝 = 子の追いかけの組)。key は葉なら行(のプロキシ)、枝なら子の追いかけで、同じ key なら使い回す。
type Tracker = { key: readonly unknown[]; contents: () => object; dispose: () => void };

// 追加(1.16.1 / CS5-05): グリッドが渡した配列を覚えておく数です。保存の action の中で戻すと、戻るまでに続けて渡すことがある。
const MAX_EMITTED_ROWS = 16;

// 項目の値が同じか。配列とふつうのオブジェクト(Object / null を原型に持つもの)は中まで、Date は時刻で比べ、ほかは同じもの
//   (Object.is)だけを同じとします(Map / Set やクラスのインスタンスは store が包まないので、同じものが残る)。
const sameValue = (a: unknown, b: unknown, depth: number): boolean => {
  if (Object.is(a, b)) {
    return true;
  }
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || depth > 8) {
    return false;
  }
  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && Object.is(a.getTime(), b.getTime());
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    for (let index = 0; index < a.length; index += 1) {
      if (!sameValue(a[index], b[index], depth + 1)) {
        return false;
      }
    }
    return true;
  }
  const proto = Object.getPrototypeOf(a) as unknown;
  if ((proto !== Object.prototype && proto !== null) || Object.getPrototypeOf(b) !== proto) {
    return false;
  }
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) {
    return false;
  }
  for (const key of keys) {
    if (
      !Object.prototype.hasOwnProperty.call(b, key) ||
      !sameValue((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], depth + 1)
    ) {
      return false;
    }
  }
  return true;
};

// 行の並びと中身が同じか(同じ行のオブジェクトなら中を見ない)。
const sameRows = (a: readonly unknown[], b: readonly unknown[]): boolean => {
  if (a === b) {
    return true;
  }
  if (a.length !== b.length) {
    return false;
  }
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index] && !sameValue(a[index], b[index], 0)) {
      return false;
    }
  }
  return true;
};

const sameItems = (a: readonly unknown[], b: readonly unknown[]): boolean => {
  if (a.length !== b.length) {
    return false;
  }
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) {
      return false;
    }
  }
  return true;
};

// 追いかけは組ごとの root に置きます(配列が変わって並びを読み直しても、中の行が同じ組は作り直さない)。行の memo の中で作るので、
//   親は前もって作った入れ物の owner(scope)を明示します。グリッドの owner は動いている memo の祖先なので、そこへ runWithOwner で
//   入って作ると Solid 2.0.5 の開発時の知らせ RUN_WITH_ANCESTOR_OWNER になります(知らせの文の勧めどおり「owner を前もって作り、
//   後から作るものはその下で」)。要らなくなったとき(組の中の行が変わった)は自分で片付け、グリッドを外したときは入れ物と一緒に
//   片付きます。中身が変わるたびに新しい印を返し、親(枝か行の memo)がそれを読みます。
const createTracker = (scope: ReturnType<typeof getOwner>, key: readonly unknown[], leaf: boolean): Tracker =>
  runWithOwner(scope, () =>
    createRoot((dispose) => {
      const contents = leaf
        ? createMemo(
            () => {
              for (const item of key) {
                deep(item);
              }
              return {};
            },
            { name: 'storeRowsTracker' },
          )
        : createMemo(
            () => {
              for (const child of key as readonly Tracker[]) {
                child.contents();
              }
              return {};
            },
            { name: 'storeRowsTrackerGroup' },
          );
      return { key, contents, dispose };
    }),
  );

// 1 段の追いかけを今の組に合わせます(同じ位置の前の追いかけの key が同じなら使い回し、使わなくなったものは片付ける)。
const syncTrackers = (
  scope: ReturnType<typeof getOwner>,
  previous: readonly Tracker[],
  keys: readonly (readonly unknown[])[],
  leaf: boolean,
): Tracker[] => {
  const next: Tracker[] = [];
  const kept = new Set<Tracker>();
  for (let index = 0; index < keys.length; index += 1) {
    const key = keys[index]!;
    const candidate = previous[index];
    if (candidate !== undefined && !kept.has(candidate) && sameItems(candidate.key, key)) {
      kept.add(candidate);
      next.push(candidate);
    } else {
      next.push(createTracker(scope, key, leaf));
    }
  }
  for (const tracker of previous) {
    if (!kept.has(tracker)) {
      tracker.dispose();
    }
  }
  return next;
};

const chunk = <V,>(items: readonly V[], size: number): V[][] => {
  const chunks: V[][] = [];
  for (let start = 0; start < items.length; start += size) {
    chunks.push(items.slice(start, start + size));
  }
  return chunks;
};

export type PlainRows<T> = {
  // グリッドの計算が読む行(store なら中身。signal ならそのまま)。
  rows: () => readonly T[] | undefined;
  // 追加(1.16.1 / CS5-05): グリッドが onRowsChange へ渡す配列を、渡す直前に控え、利用者へ渡す配列を返します(store の
  //   ときは、今の行に無い行を写した配列。signal のときと、写す行が無いときは同じ配列)。
  prepareEmit: (rows: T[]) => T[];
};

// store が包む値か(配列とふつうのオブジェクト)。クラスのインスタンスや Date / Map は包まず、同じものが残る。
const isStoreValue = (value: unknown): value is object => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  if (Array.isArray(value)) {
    return true;
  }
  const proto = Object.getPrototypeOf(value) as unknown;
  return proto === Object.prototype || proto === null;
};

// 行の中の値を見る深さ(sameValue と同じ。輪になった値で終わらなくならないため)。
const MAX_VALUE_DEPTH = 8;

// 追加(2.8.1 / V1-13): 中にある配列とふつうのオブジェクトを、深いところまで集めます(自分は入れない)。
const collectInnerValues = (value: object, into: Set<object>, depth = 0): void => {
  for (const inner of Object.values(value) as unknown[]) {
    if (isStoreValue(inner) && !into.has(inner)) {
      into.add(inner);
      if (depth < MAX_VALUE_DEPTH) {
        collectInnerValues(inner, into, depth + 1);
      }
    }
  }
};

// 中の値を hand で置き換えた写しを返します。置き換えるものが無ければ、force でない限り同じものを返す。
const copyWith = <V extends object>(value: V, hand: (inner: object) => object, force: boolean): V => {
  let copy: Record<string, unknown> | null = null;
  const create = () =>
    (Array.isArray(value)
      ? value.slice()
      : Object.assign(Object.create(Object.getPrototypeOf(value) as object | null) as object, value)) as unknown as Record<string, unknown>;
  if (force) {
    copy = create();
  }
  for (const [key, inner] of Object.entries(value) as [string, unknown][]) {
    if (isStoreValue(inner)) {
      const handed = hand(inner);
      if (handed !== inner) {
        copy ??= create();
        copy[key] = handed;
      }
    }
  }
  return (copy ?? value) as V;
};

export function createPlainRows<T>(read: () => readonly T[] | undefined): PlainRows<T> {
  // 追いかけを置く入れ物(作るときにグリッドの owner の下に作る root。グリッドを外すと一緒に片付く)。
  const scope = createRoot(() => getOwner());
  // 追いかけの段(0 = 葉。最後の段を行の memo が読む)。
  let levels: Tracker[][] = [];
  let warnedLarge = false;
  // 追加(1.16.1 / CS5-05): グリッドが渡した配列(古い順)と、前に返した配列。
  let emitted: (readonly unknown[])[] = [];
  let lastResult: readonly unknown[] | undefined;
  // 追加(2.7.1 / C2-03): グリッドの行 → 最後に写して渡した行(store が持っているのは写した方)。
  const handedCopies = new WeakMap<object, unknown>();
  // 追加(2.7.1 / C2-03): グリッドの編集で行の並びから外れた行(store が前に持っていた行)と、最後に渡した配列(写す前)。
  const retired = new WeakSet<object>();
  // 追加(2.8.1 / V1-13): 同じことを、行の中の配列とオブジェクトについて(外れた値と、写して渡した値)。
  const retiredValues = new WeakSet<object>();
  const handedValues = new WeakMap<object, object>();
  // 行の中の値を渡す形にします(前に持っていた値は写し、写して渡した値はその写し、ほかはそのまま。中まで見る)。
  const handValue = (value: object, depth: number): object => {
    if (depth > MAX_VALUE_DEPTH) {
      return value;
    }
    const known = handedValues.get(value);
    if (known !== undefined) {
      return known;
    }
    const wasRetired = retiredValues.delete(value);
    const handed = copyWith(value, (inner) => handValue(inner, depth + 1), wasRetired);
    if (handed !== value) {
      handedValues.set(value, handed);
    }
    return handed;
  };
  let lastEmitted: readonly unknown[] = [];
  // store を読んでいるか(signal のときは控えない。古い配列を持ち続けないため)。
  let storeMode = false;
  // 渡す配列を控え、前に持っていた行を写して渡します。Solid 2.0.5 の store は、前に持っていた行と同じオブジェクトを reconcile で
  //   戻すと、その後に書いた値のまま残します(元に戻すで初めの行を戻しても画面が戻らない)。写した行なら別のオブジェクトとして
  //   中身を比べて書くので戻ります。前に写して渡した行はその写しを、ほかの行はそのまま渡します(写した行が無ければ、行の並べ替え
  //   などは同じ配列のまま渡る)。控えるのは写す前の配列なので、戻ってきた中身は写す前の配列として読みます。
  const prepareEmit = (rows: T[]): T[] => {
    if (!storeMode) {
      return rows;
    }
    emitted.push(rows);
    if (emitted.length > MAX_EMITTED_ROWS) {
      emitted.shift();
    }
    const next = new Set<unknown>(rows);
    const held = new Set<unknown>(lastEmitted);
    if (lastResult !== undefined && lastResult !== lastEmitted) {
      for (const row of lastResult) {
        held.add(row);
      }
    }
    // 新しく入る行の中の値(外れた行と同じ値を持ち続けているものは、外れたと見なさない)。
    const incomingValues = new Set<object>();
    for (const row of next) {
      if (!held.has(row) && isStoreValue(row)) {
        collectInnerValues(row, incomingValues);
      }
    }
    for (const row of held) {
      if (next.has(row) || !isStoreValue(row)) {
        continue;
      }
      retired.add(row);
      const inner = new Set<object>();
      collectInnerValues(row, inner);
      for (const value of inner) {
        if (!incomingValues.has(value)) {
          retiredValues.add(value);
          handedValues.delete(value);
        }
      }
    }
    lastEmitted = rows;
    let copied: T[] | null = null;
    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index] as T;
      if (!isStoreValue(row)) {
        continue;
      }
      const wasRetired = retired.delete(row);
      if (wasRetired || !held.has(row)) {
        const copy = copyWith(row, (inner) => handValue(inner, 1), wasRetired);
        if (copy !== row) {
          handedCopies.set(row, copy);
        }
      }
      const handed = (handedCopies.get(row) as T | undefined) ?? row;
      if (handed !== row) {
        copied ??= rows.slice();
        copied[index] = handed;
      }
    }
    return copied ?? rows;
  };
  // 取った snapshot と中身の同じ配列があれば、その配列を返す(グリッドが渡した配列を新しい順に → 前に返した配列)。渡した
  //   配列が戻ってきたら、それと前に渡したものは控えから外す。
  const adoptKnownRows = (snap: readonly unknown[]): readonly unknown[] => {
    if (snap === lastResult) {
      return snap;
    }
    for (let index = emitted.length - 1; index >= 0; index -= 1) {
      const candidate = emitted[index]!;
      if (sameRows(snap, candidate)) {
        emitted = emitted.slice(index + 1);
        return candidate;
      }
    }
    if (lastResult !== undefined && sameRows(snap, lastResult)) {
      return lastResult;
    }
    return snap;
  };
  const disposeAll = () => {
    for (const level of levels) {
      for (const tracker of level) {
        tracker.dispose();
      }
    }
    levels = [];
  };
  onCleanup(disposeAll);
  // 追いかけを今の並びに合わせ、行の memo が読む一番上の段を返します(中の行が同じ組は使い回す)。行を 1 つずつ読むのは組を
  //   分けるためだけで、追うのは並び($TRACK)と追いかけなので、ここは追わずに読みます(1 つの計算で全部の行を追わない =
  //   WIDE_SCOPE_DEPS / HUGE_FAN_IN を出さない作りの一部)。
  const track = (rows: readonly unknown[]): readonly Tracker[] =>
    untrack(() => {
      const length = rows.length;
      if (process.env.NODE_ENV !== 'production' && !warnedLarge && length > LARGE_STORE_ROWS) {
        warnedLarge = true;
        console.warn(
          `[SpreadsheetGrid] rows に ${LARGE_STORE_ROWS.toLocaleString('en-US')} 行を超える Solid の store(createStore)を渡しています。store の中を直接変えたことに気づくため行ごとに追うので、行が多いと編集のたびに時間がかかります(10 万行で 1 回 0.1 秒ほど)。多い行は createSignal で持ち、受け取った配列をそのまま set してください。\n` +
            `[SpreadsheetGrid] rows is a Solid store (createStore) with more than ${LARGE_STORE_ROWS.toLocaleString('en-US')} rows. The grid tracks each row to notice changes made inside the store, so every edit takes longer with many rows (about 0.1s per edit with 100,000 rows). Keep many rows in a createSignal and set the array you receive as is.`,
        );
      }
      const items: unknown[] = [];
      for (let index = 0; index < length; index += 1) {
        items.push(rows[index]);
      }
      const next: Tracker[][] = [];
      let level = syncTrackers(scope, levels[0] ?? [], chunk(items, ROWS_PER_TRACKER), true);
      next.push(level);
      while (level.length > TRACKERS_PER_GROUP) {
        level = syncTrackers(scope, levels[next.length] ?? [], chunk(level, TRACKERS_PER_GROUP), false);
        next.push(level);
      }
      // 行が減って段が減ったら、上の段の残りを片付けます。
      for (let index = next.length; index < levels.length; index += 1) {
        for (const tracker of levels[index]!) {
          tracker.dispose();
        }
      }
      levels = next;
      return level;
    });
  // 並び(足す・消す・入れ替える)を追い、追いかけを合わせます。項目を変えただけのときは走らない(行の memo だけが走る)ように
  //   分けています(公式の手引きの「計算を小さな memo に分ける」。2.0.0 段 3b)。store でなければ追いかけを片付けて null。
  const structure = createMemo(
    () => {
      const value = read();
      if (!isSolidStore(value)) {
        disposeAll();
        return null;
      }
      const proxy = value as readonly unknown[] & { [$TRACK]?: unknown };
      void proxy[$TRACK];
      return track(proxy);
    },
    { name: 'storeRowsStructure' },
  );
  const rows = createMemo(
    () => {
      const value = read();
      const top = structure();
      if (top === null || !isSolidStore(value)) {
        storeMode = false;
        lastResult = undefined;
        lastEmitted = [];
        emitted = [];
        return value;
      }
      storeMode = true;
      // 組ごとの中身(項目を変える)を追います。
      for (const tracker of top) {
        tracker.contents();
      }
      // 中身は追いかけが追うので、ここは今の中身を 1 回だけ取ります(snapshot はすべての行をたどる)。
      const result = adoptKnownRows(untrack(() => snapshot(value)) as readonly unknown[]);
      lastResult = result;
      return result as readonly T[];
    },
    { name: 'storeRows' },
  );
  return { rows, prepareEmit };
}