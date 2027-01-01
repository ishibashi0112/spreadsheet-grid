// 追加(/lazy の基本の部品の後読み 2027-01-01): 基本の部品(コピーと貼り付け)のコントローラを後から読む入口 /lazy のための土台です。
//   部品が届くまでは最後の update の引数だけを持ち、届いたら本物のコントローラを作って最後の引数を渡し、控えた操作を行います。
//   差し替えはこのファイルの中で閉じるので、シェルは全部入りと同じコントローラとして使えます(届いても描き直しは要らない)。
//   全部入りと /lite は本物を直接作るので、このファイルは入りません。
export type LatePart<P> = {
  // 読めていれば部品。
  get: () => P | undefined;
  subscribe: (listener: () => void) => () => void;
  // まだなら読みます(読んでいる間は重ねて読まない。前に失敗していれば読み直す)。読めなければ onLost を呼びます
  //   (利用側への知らせは入口の onFeatureLoadError)。
  load: (onLost: () => void) => void;
};

type LateFeatureLoader<N extends string> = {
  getSnapshot: () => Readonly<Partial<Record<N, unknown>>>;
  subscribe: (listener: () => void) => () => void;
  load: (names: readonly N[]) => Promise<void>;
};

export const createLatePart = <P, N extends string>(loader: LateFeatureLoader<N>, name: N): LatePart<P> => ({
  get: () => loader.getSnapshot()[name] as P | undefined,
  subscribe: loader.subscribe,
  load: (onLost) => {
    loader.load([name]).catch(onLost);
  },
});

type ControllerOf<A> = { update: (args: A) => void; dispose?: (() => void) | undefined };

export type LateController<A, C> = {
  // 本物(届いていなければ null)と、最後の update の引数。
  current: () => C | null;
  args: () => A | null;
  update: (args: A) => void;
  dispose: () => void;
};

export const createLateController = <P, A, C extends ControllerOf<A>>(
  part: LatePart<P>,
  create: (part: P) => C,
  onReady: (controller: C) => void,
  onDispose: () => void,
): LateController<A, C> => {
  let controller: C | null = null;
  let args: A | null = null;
  let unsubscribe: (() => void) | null = null;
  const stopWaiting = () => {
    unsubscribe?.();
    unsubscribe = null;
  };
  const connect = () => {
    const arrived = part.get();
    if (controller !== null || args === null || arrived === undefined) {
      return;
    }
    stopWaiting();
    controller = create(arrived);
    controller.update(args);
    onReady(controller);
  };
  return {
    current: () => controller,
    args: () => args,
    update: (next) => {
      args = next;
      if (controller !== null) {
        controller.update(next);
        return;
      }
      connect();
      if (controller === null) {
        // dispose の後の update(StrictMode の付け直し)でも、もう一度待ち始めます。
        unsubscribe ??= part.subscribe(connect);
      }
    },
    dispose: () => {
      stopWaiting();
      onDispose();
      controller?.dispose?.();
    },
  };
};