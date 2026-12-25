// 追加(2.8.1 / 総点検 V4-03・A3-01・A3-03): グリッドが onRowsChange で渡して、親がまだ描いていない rows の控えです。
//   元に戻すの履歴(controllers/historyController)と変更の追跡(controllers/changeTracker)が使います。これまではどちらも最後に
//   渡した 1 つだけを配列の参照で覚えていて、
//   - 親が rows を遅れて入れる(保存を待つ・startTransition)間に続けて編集すると、途中の rows が描かれたときに外からの差し替えと
//     読んで、履歴と未保存の印を消していた
//   - 渡した行を写して入れる親(TanStack Query の structuralSharing: 変わっていない行は前の参照のまま、変わった行は中身の同じ
//     新しいオブジェクト)では、どの編集も外からの差し替えに見えていた
//   ので、渡した rows を順に控え、描いた rows がそのどれか(同じ配列か、渡した変更を写したもの)かを見ます。

// 控える数です(描かれないまま続けて渡したとき。古いものから捨てる)。
const MAX_ENTRIES = 32;
// いつもその場で入れる親が採らなかったもの(断った変更)は、これだけ残します(行の多い表で配列を抱え続けない)。
const MAX_REFUSED_ENTRIES = 3;

// 値が同じか。配列とふつうのオブジェクト(Object / null を原型に持つもの)は中まで、Date は時刻で比べ、ほかは同じもの(Object.is)だけ。
const isSameContent = (a: unknown, b: unknown, depth: number): boolean => {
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
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, index) => isSameContent(item, b[index], depth + 1))
    );
  }
  const proto = Object.getPrototypeOf(a) as unknown;
  if ((proto !== Object.prototype && proto !== null) || Object.getPrototypeOf(b) !== proto) {
    return false;
  }
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every(
      (key) =>
        Object.prototype.hasOwnProperty.call(b, key) &&
        isSameContent((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], depth + 1),
    )
  );
};

// 描いた rows(rendered)が、渡した rows(emitted)を親が採ったものか。from はその前に描いていた rows。
//   同じ配列か、渡した変更を写したもの(変わっていない行は前と同じ参照のまま、変わった行は同じ中身)。変わっていない行まで新しい
//   オブジェクトなら、中身が同じでも外から取り直した行です(保存した後にサーバーの行を入れた表に、未保存の印を付けない)。
//   保存を待ってから取り直した行を structuralSharing で入れる親(変わっていない行は前の参照)は、渡してすぐ写して入れる親と
//   見分けられないので、採ったと読みます(未保存の印は markChangesSaved で外す。ガイドに記載)。
export const isAdoptedRows = <T,>(rendered: readonly T[], emitted: readonly T[], from: readonly T[] | null): boolean => {
  if (rendered === emitted) {
    return true;
  }
  if (from === null || rendered.length !== emitted.length) {
    return false;
  }
  for (let index = 0; index < emitted.length; index += 1) {
    const row = emitted[index];
    if (rendered[index] !== row && (from[index] === row || !isSameContent(rendered[index], row, 0))) {
      return false;
    }
  }
  return true;
};

export type EmittedRowsFollow<D> =
  // 前と同じ rows(グリッドだけが描き直した)。
  | { kind: 'unchanged' }
  // 渡した rows を親が採った(data は渡したときに控えたもの。それより前に渡したものは控えから外れる)。
  | { kind: 'adopted'; data: D }
  // 同じ処理の中で前の rows へ戻った(Solid 版の楽観の行。親はまだ採っていないので、採ったことを取り消す)。
  | { kind: 'reverted' }
  // 初めての rows か、外からの差し替え(控えはすべて外れる)。
  | { kind: 'external' };

export type EmittedRowsLedger<T, D> = {
  // byUser = 人の操作(キー・マウス・貼り付け)の書き込みか。React は操作のイベントの中の更新をその場で描くので、後で描かれたら
  //   親が遅れて入れていると分かる(タイマーや通信の後の applyRows は、ふつうの親でも後で描かれる)。
  note: (rows: readonly T[], data: D, byUser?: boolean) => void;
  follow: (rendered: readonly T[]) => EmittedRowsFollow<D>;
  // まだ描かれていない rows(古い順)。
  entries: () => readonly { rows: readonly T[]; data: D }[];
  last: () => { rows: readonly T[]; data: D } | undefined;
  clear: () => void;
  // 最後に渡したのと同じ処理の中か(親が描く機会がまだ無い)。
  isFresh: () => boolean;
  // 親が rows を遅れて入れるか(最後に採った人の操作の書き込みが、渡した処理の後だったか)。まだ分からなければ undefined。
  isLate: () => boolean | undefined;
};

export const createEmittedRowsLedger = <T, D = null>(): EmittedRowsLedger<T, D> => {
  type Entry = { rows: readonly T[]; data: D; byUser: boolean };
  let entries: Entry[] = [];
  let rendered: readonly T[] | null = null;
  let late: boolean | undefined;
  let token = 0;
  let fresh = false;
  // 最後に採ったときの前の様子(同じ処理の中で戻ったら、これに戻す)。
  let adoption: { from: readonly T[]; entries: Entry[]; late: boolean | undefined } | null = null;

  // 変更(2.8.1 / 点検アプリの確かめ直し): 元に戻すと前に渡したのと同じ配列を渡すので、同じものが 2 つ控えにあることがあります。
  //   後の処理で描かれたなら親が順に入れているので古い方を採ります(新しい方を採ると、間の控えを捨てて、次に描かれた自分の変更を
  //   外からの差し替えと読んでいた)。同じ処理の中なら、親は最後に渡したものを描いています。
  const findAdopted = (next: readonly T[], from: readonly T[] | null): number => {
    const find = (matches: (rows: readonly T[]) => boolean) =>
      fresh ? entries.findLastIndex((entry) => matches(entry.rows)) : entries.findIndex((entry) => matches(entry.rows));
    const same = find((rows) => rows === next);
    return same >= 0 ? same : find((rows) => isAdoptedRows(next, rows, from));
  };

  return {
    note: (rows, data, byUser = false) => {
      const kept = late === false && !fresh ? MAX_REFUSED_ENTRIES : MAX_ENTRIES - 1;
      entries = [...entries.slice(-kept), { rows, data, byUser }];
      adoption = null;
      token += 1;
      const current = token;
      fresh = true;
      // 親の描き直し(React のイベントの後・Solid の反映)はマイクロタスクで走るので、その後まで待ちます。
      queueMicrotask(() =>
        queueMicrotask(() => {
          if (token === current) {
            fresh = false;
            adoption = null;
          }
        }),
      );
    },
    follow: (next) => {
      const from = rendered;
      if (next === from) {
        return { kind: 'unchanged' };
      }
      rendered = next;
      if (adoption !== null && adoption.from === next) {
        entries = adoption.entries;
        late = adoption.late;
        adoption = null;
        return { kind: 'reverted' };
      }
      const index = findAdopted(next, from);
      const entry = entries[index];
      if (entry === undefined) {
        // すべての行を写して入れる親も、渡した処理の中で描いたなら、その場で入れる親です。
        if (fresh && entries.length > 0) {
          late = false;
        }
        entries = [];
        adoption = null;
        return { kind: 'external' };
      }
      adoption = fresh && from !== null ? { from, entries, late } : null;
      entries = entries.slice(index + 1);
      if (fresh) {
        late = false;
      } else if (entry.byUser) {
        late = true;
      }
      return { kind: 'adopted', data: entry.data };
    },
    entries: () => entries,
    last: () => entries[entries.length - 1],
    clear: () => {
      entries = [];
      adoption = null;
    },
    isFresh: () => fresh,
    isLate: () => late,
  };
};