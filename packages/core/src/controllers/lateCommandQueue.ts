// 追加(/lazy の初回を軽くする 2026-12-28): 機能の中身がまだ届いていない間に押された操作(列メニューを開くなど)を 1 つだけ
//   控えておき、届いたら行う控えです(入口 /lazy だけが実際に控える。全部入りと /lite は中身が最初からあるので控えない)。
//   控えた後に利用者が別の所を押す・別のキーを打ったら捨てます(届いたときに、もう要らない画面が開くのを防ぐ)。控えたのと
//   同じ押下は、window の捕捉がすでに終わっているので捨てません。React 版と Solid 版で共有します。
export type LateCommandQueue<C> = {
  push: (run: (controller: C) => void) => void;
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
    push: (run) => {
      clear();
      pending = run;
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