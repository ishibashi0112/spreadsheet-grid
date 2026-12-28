// 追加(/lazy の初回を軽くする 2026-12-28): 機能の中身がまだ届いていない間に押された操作(列メニューを開くなど)を 1 つだけ
//   控えておき、届いたら行う控えです(入口 /lazy だけが実際に控える。全部入りと /lite は中身が最初からあるので控えない)。
//   控えた後に利用者が別の所を押す・別のキーを打ったら捨てます(届いたときに、もう要らない画面が開くのを防ぐ)。控えたのと
//   同じ押下は、window の捕捉がすでに終わっているので捨てません。React 版と Solid 版で共有します。
//   捨てるのは利用者の操作から控えたものだけです。コードから呼んだもの(await の後の openFilterManager() など。イベントの外なので
//   window.event が無い)と、keep を付けたもの(列幅の自動調整。画面を開かないので、別の操作の後でも行ってよい)は残します。
export type LateCommandQueue<C> = {
  push: (run: (controller: C) => void, keep?: boolean) => void;
  // 控えがあれば行います(無ければ何もしない)。
  flush: (controller: C) => void;
  clear: () => void;
};

const USER_INPUT_EVENTS = ['pointerdown', 'keydown'] as const;

export const createLateCommandQueue = <C,>(): LateCommandQueue<C> => {
  let pending: ((controller: C) => void) | null = null;

  const clear = () => {
    if (pending === null) {
      return;
    }
    pending = null;
    for (const type of USER_INPUT_EVENTS) {
      window.removeEventListener(type, clear, true);
    }
  };

  return {
    push: (run, keep = false) => {
      clear();
      pending = run;
      if (keep || window.event === undefined) {
        return;
      }
      for (const type of USER_INPUT_EVENTS) {
        window.addEventListener(type, clear, true);
      }
    },
    flush: (controller) => {
      const run = pending;
      clear();
      run?.(controller);
    },
    clear,
  };
};

// 列の並べ替えが届くまでの掴み手です: まだ動かせませんが、押しても見出しの列の範囲選択を始めません(掴み手の本物の処理と同じ)。
export const holdColumnGrip = (event: { button: number; stopPropagation: () => void; preventDefault: () => void }): void => {
  if (event.button === 0) {
    event.stopPropagation();
    event.preventDefault();
  }
};