// 追加(2.10.0 / タッチ操作 touch): 指で触れる端末かを見張ります。タッチの部品(後から読むチャンク)は、指で触れる端末でだけ
//   読みます(マウスだけの PC では読まない)。
//   - 指の入力がある端末((any-pointer: coarse) か maxTouchPoints)なら、すぐに onAvailable を呼びます。最初に触ってから読むと、
//     その最初の長押しに間に合わないためです。後からつないだタッチの画面と、どちらでも分からない環境は、つないだときか
//     最初に触ったときに呼びます。
//   - isTouching は、最後に押したのが指か(部品を読んでいる間に触ったときも、読めたらすぐにつまみを出すため)。
const COARSE_POINTER_QUERY = '(any-pointer: coarse)';

export type TouchDeviceWatch = { isTouching: () => boolean; dispose: () => void };

// wasTouching: 見張り始めるより前に、表を最後に押したのが指だったか(機能 touch が後から届く表 /lazy でも、届いた時につまみを出す)。
export const watchTouchDevice = (onAvailable: () => void, wasTouching = false): TouchDeviceWatch => {
  let touching = wasTouching;
  let available = false;
  const notify = () => {
    if (!available) {
      available = true;
      onAvailable();
    }
  };
  const handlePointerDown = (event: PointerEvent) => {
    touching = event.pointerType === 'touch';
    if (touching) {
      notify();
    }
  };
  const query = typeof window.matchMedia === 'function' ? window.matchMedia(COARSE_POINTER_QUERY) : null;
  const handleChange = () => {
    if (query?.matches === true) {
      notify();
    }
  };
  window.addEventListener('pointerdown', handlePointerDown, true);
  query?.addEventListener?.('change', handleChange);
  if (wasTouching || query?.matches === true || navigator.maxTouchPoints > 0) {
    notify();
  }
  return {
    isTouching: () => touching,
    dispose: () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      query?.removeEventListener?.('change', handleChange);
    },
  };
};

// 描画につなぐ形(React 版の useSyncExternalStore。見張りは購読している間だけ = サーバーと最初の描画では false)。
export type TouchDeviceStore = {
  subscribe: (onAvailable: () => void) => () => void;
  isAvailable: () => boolean;
  isTouching: () => boolean;
};

export const createTouchDeviceStore = (wasTouching: () => boolean): TouchDeviceStore => {
  let watch: TouchDeviceWatch | null = null;
  let available = false;
  return {
    subscribe: (onAvailable) => {
      watch = watchTouchDevice(() => {
        available = true;
        onAvailable();
      }, wasTouching());
      return () => {
        watch?.dispose();
        watch = null;
      };
    },
    isAvailable: () => available,
    isTouching: () => watch?.isTouching() ?? false,
  };
};