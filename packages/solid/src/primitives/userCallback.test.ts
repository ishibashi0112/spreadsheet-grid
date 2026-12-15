// 追加(2026-12-15 / Solid 2.0 の流儀の点検): 通知の前後の反映(primitives/userCallback の flushQuietly)は、利用者の effect が
//   投げた例外を捨てず、受けられなかった例外として届ける(window の error のイベント = エラー監視へ)。反映できない場所
//   (action の本体)で呼ばれたときの Solid の例外は、今までどおり黙って飛ばす。
import { action, createEffect, createRoot, createSignal, flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { callInOwnFrame } from './userCallback';

describe('callInOwnFrame の反映の例外', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('action の本体の中で呼んでも、反映できないという Solid の例外は届けない', async () => {
    const reported = vi.spyOn(window, 'reportError').mockImplementation(() => {});
    const run = action(function* () {
      callInOwnFrame(() => 'ok');
      yield Promise.resolve();
      callInOwnFrame(() => 'ok');
    });
    await run();
    flush();
    expect(reported).not.toHaveBeenCalled();
  });

  it('利用者の effect が投げた例外は捨てずに reportError へ渡し、通知そのものは呼ぶ', () => {
    const reported = vi.spyOn(window, 'reportError').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const boom = new Error('利用者の effect の例外');
    const [count, setCount] = createSignal(0);
    createRoot(() => {
      createEffect(count, (value) => {
        if (value > 0) {
          throw boom;
        }
      });
    });
    flush();
    setCount(1);
    const fn = vi.fn(() => 'ok');
    expect(callInOwnFrame(fn)).toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(reported).toHaveBeenCalledWith(boom);
  });
});