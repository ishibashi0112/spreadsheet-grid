// 追加(後から読む機能): 作った後に中身を差し替えられる部品の受け口です(engine の setFeatures が使う)。
//   シェルや他の部品は受け口(facade)だけを持ち、メソッドは呼ばれた時点の中身へ渡します。差し替えでは、前の中身を片付け、
//   最後の update / attach を新しい中身へ渡し直し、購読をつなぎ直してから購読者へ知らせます(スナップショットが変わるため。
//   知らせるのは今の処理が終わった後)。
type AnyFn = (...args: never[]) => unknown;
type Listener = () => void;

export type Swappable<C extends object> = {
  readonly facade: C;
  current: () => C;
  swap: (next: C) => void;
};

export const createSwappable = <C extends object>(initial: C): Swappable<C> => {
  let current = initial;
  let lastUpdate: unknown[] | null = null;
  let lastAttach: unknown[] | null = null;
  // 今の中身での attach の解除(差し替えのたびに新しい中身のものへ移す)。
  let currentDetach: Listener | null = null;
  // 購読者 → 今の中身での購読の解除。
  const listeners = new Map<Listener, () => void>();
  const wrappers = new Map<PropertyKey, unknown>();
  let notifyScheduled = false;
  const call = (key: PropertyKey, args: unknown[]) =>
    ((current as Record<PropertyKey, unknown>)[key] as (...a: unknown[]) => unknown)(...args);
  const wrap = (key: PropertyKey): unknown => {
    if (key === 'update') {
      return (...args: unknown[]) => {
        lastUpdate = args;
        return call(key, args);
      };
    }
    if (key === 'attach') {
      return (...args: unknown[]) => {
        lastAttach = args;
        const detach = call(key, args);
        if (typeof detach !== 'function') {
          return detach;
        }
        currentDetach = detach as Listener;
        return () => {
          lastAttach = null;
          const run = currentDetach;
          currentDetach = null;
          run?.();
        };
      };
    }
    if (key === 'subscribe') {
      return (listener: Listener) => {
        const unsubscribe = call(key, [listener]) as () => void;
        listeners.set(listener, unsubscribe);
        return () => {
          listeners.get(listener)?.();
          listeners.delete(listener);
        };
      };
    }
    return (...args: unknown[]) => call(key, args);
  };
  const facade = new Proxy({} as C, {
    get: (_target, key) => {
      const value = (current as Record<PropertyKey, unknown>)[key];
      if (typeof value !== 'function') {
        return value;
      }
      let wrapper = wrappers.get(key);
      if (wrapper === undefined) {
        wrapper = wrap(key);
        wrappers.set(key, wrapper);
      }
      return wrapper;
    },
    has: (_target, key) => key in current,
  });
  return {
    facade,
    current: () => current,
    swap: (next) => {
      if (next === current) {
        return;
      }
      const previous = current;
      for (const unsubscribe of listeners.values()) {
        unsubscribe();
      }
      current = next;
      // 読み直した側には新しい参照を渡します(React の memo の依存が変わって作り直されるように)。前に渡した関数も今の中身へ渡す。
      wrappers.clear();
      if (lastUpdate !== null && typeof (next as { update?: AnyFn }).update === 'function') {
        call('update', lastUpdate);
      }
      const detachPrevious = currentDetach;
      currentDetach = null;
      detachPrevious?.();
      if (lastAttach !== null && typeof (next as { attach?: AnyFn }).attach === 'function') {
        const detach = call('attach', lastAttach);
        currentDetach = typeof detach === 'function' ? (detach as Listener) : null;
      }
      for (const listener of listeners.keys()) {
        listeners.set(listener, call('subscribe', [listener]) as () => void);
      }
      (previous as { dispose?: () => void }).dispose?.();
      // 変更(段 9 / R1-01): 購読者へは今の処理が終わった後(マイクロタスク)にまとめて知らせます。React のシェルは描く途中で
      //   engine.setFeatures を呼ぶので、その場で知らせると別の部品の更新になり、React が「描く途中で別の部品を更新した」と
      //   警告していた。購読はもう新しい中身へつないであるので、その間の変化も取りこぼさない(続けて差し替えても 1 回)。
      if (!notifyScheduled) {
        notifyScheduled = true;
        queueMicrotask(() => {
          notifyScheduled = false;
          for (const listener of [...listeners.keys()]) {
            listener();
          }
        });
      }
    },
  };
};