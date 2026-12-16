// 追加(監査 L-15): 相対日付プリセット(今日 / 今月 / 過去 30 日 / カスタム)の解決基準日を購読可能にするストアです
//   (React 非依存)。値はローカル時刻の 'YYYY-MM-DD' で、日付が変わったら新しい値へ差し替えて購読者へ通知します。
//   シェルはこの値で解決したプリセットの範囲のキー(logic/filtering の resolveRelativeDateFilterKey)を列フィルター /
//   serverSide の queryKey の memo 入力に足すため、日付をまたいで開きっぱなしでも「今日」の範囲が自動で翌日へ追従
//   します(従来は他の入力が変わるまで前日の範囲のままだった)。範囲が変わらない日(「今月」の月内など)は何もしません。
//   - update({ active }) で見張りを入り切りします。プリセットが 1 つも掛かっていない間(active=false)は
//     タイマーもリスナーも持ちません(大多数の利用側ではゼロコスト)。
//   - 見張り中は「次のローカル深夜 0 時」にタイマーを張ります(夏時間でも Date の繰り上がりで正しい時刻)。
//     PC のスリープ等でタイマーが遅れる環境に備え、待ち時間は最大 1 時間に区切り、タブが前面に戻ったとき
//     (visibilitychange / focus)にも確かめ直します。
//   - dispose 後に update が来たら(StrictMode の再マウント)見張りをやり直します(監査 C-11 と同じ作法)。
//   変更(2.0.0 / Solid の流儀 段 3b): 基準日が空('')の間は「見張りを始めた日」(baseline を渡したときはその日)と
//   同じ意味なので、見張りを始めたときにその日のキーを書くのをやめ、書くのは空の意味する日から日付が変わったときだけに
//   しました。これまでは見張りを始めるたびに '' → 今日のキーへ書き、意味の同じ値で読む側(行の絞り込み・候補の絞り込み)を
//   もう 1 回動かしていました(Solid の開発時の EFFECT_RELAY_TEAR。見張りの入り切りは effect の中で呼ぶため)。
import { formatDateKey } from '../logic/filtering';
import { createValueStore } from '../logic/valueStore';

export type DateRolloverArgs = {
  // 相対日付プリセットを含む列フィルターが掛かっているか(columnFiltersUseRelativeDate)。
  active: boolean;
};

export type DateRolloverStore = {
  update: (args: DateRolloverArgs) => void;
  // 現在の基準日('YYYY-MM-DD')。active=false の間は更新しません(使う側も active のときだけ読む)。'' は「日付はまだ
  //   変わっていない」(見張りを始めた日か baseline の日。使う側は '' なら今の日付 / 開いた時刻で解決する)。
  getSnapshot: () => string;
  subscribe: (listener: () => void) => () => void;
  dispose: () => void;
};

export type DateRolloverStoreOptions = {
  // 現在時刻の取得(テストで固定 / 進めるため)。既定は new Date()。
  now?: () => Date;
  // 追加(2.0.0): 基準日が空('')のときに使う側が解決する時刻。ポップアップの候補の絞り込みのように '' を「開いた時刻」で
  //   解く使い方で渡します(見張りを始めたのが開いた日と違えば、始めたときに今日へ書く)。省くと '' は見張りを始めた日
  //   (行の絞り込みのように '' を今の日付で解き、見張りを始めるのと同じ変化で解き直す使い方)。
  baseline?: Date | undefined;
};

// タイマー 1 回の待ち時間の上限(ms)。スリープ明け等で遅れても、この間隔で確かめ直します。
const MAX_TIMER_DELAY_MS = 60 * 60 * 1000;
// 深夜 0 時ちょうどに発火して日付がまだ前日に見える(タイマーの早着)のを避ける余裕(ms)。
const MIDNIGHT_MARGIN_MS = 50;

// 次のローカル深夜 0 時までの ms(上限つき)。
const msUntilNextCheck = (current: Date): number => {
  const nextMidnight = new Date(current.getFullYear(), current.getMonth(), current.getDate() + 1);
  const delay = nextMidnight.getTime() - current.getTime() + MIDNIGHT_MARGIN_MS;
  return Math.min(Math.max(delay, MIDNIGHT_MARGIN_MS), MAX_TIMER_DELAY_MS);
};

// 変更(1.0.1 / 2026-11-09 実アプリの総点検 AP-06): 作ったときには今日の日付を読みません(基準日は空文字のまま)。
//   見張りを始めたとき(update で active=true。レイアウトの effect の中)に初めて読みます。シェルは描画中にこのストアを
//   作るので、Next.js 16 の既定(cacheComponents)では相対日付のフィルターを使っていなくても「描画中の new Date()」で
//   `next build` が止まっていた。空の基準日では resolveRelativeDateFilterKey が今の日付で解決します。
export const createDateRolloverStore = (options: DateRolloverStoreOptions = {}): DateRolloverStore => {
  const now = options.now ?? (() => new Date());
  const store = createValueStore('');
  let active = false;
  // 基準日が空の間、空が意味する日のキー(baseline の日か、見張りを始めた日)。
  let emptyMeans: string | null = options.baseline === undefined ? null : formatDateKey(options.baseline);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let listening = false;

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  // 今の日付キーを確かめ、今の基準日(空なら空が意味する日)から変わっていれば差し替えます。
  const check = () => {
    const key = formatDateKey(now());
    const current = store.getSnapshot();
    if (key === (current === '' ? emptyMeans : current)) {
      return;
    }
    store.setSnapshot(key);
  };

  const schedule = () => {
    clearTimer();
    timer = setTimeout(() => {
      timer = null;
      check();
      if (active) {
        schedule();
      }
    }, msUntilNextCheck(now()));
  };

  // タブが前面に戻ったとき(スリープ明け / 別タブから戻った)に確かめ直し、タイマーも張り直します。
  const handleWake = () => {
    if (!active) {
      return;
    }
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }
    check();
    schedule();
  };

  const attachListeners = () => {
    if (listening || typeof window === 'undefined') {
      return;
    }
    listening = true;
    window.addEventListener('focus', handleWake);
    document.addEventListener('visibilitychange', handleWake);
  };
  const detachListeners = () => {
    if (!listening) {
      return;
    }
    listening = false;
    window.removeEventListener('focus', handleWake);
    document.removeEventListener('visibilitychange', handleWake);
  };

  const stop = () => {
    active = false;
    clearTimer();
    detachListeners();
  };

  return {
    update: ({ active: nextActive }) => {
      if (nextActive === active) {
        return;
      }
      if (!nextActive) {
        stop();
        return;
      }
      active = true;
      // 基準日が空で baseline が無ければ、空は見張りを始めた今日のことです(使う側はこの変化と同じ所で今の日付で解き直す)。
      if (store.getSnapshot() === '' && options.baseline === undefined) {
        emptyMeans = formatDateKey(now());
      }
      // 見張っていない間に日付が変わっていたら、ここで追いつきます。
      check();
      schedule();
      attachListeners();
    },
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    dispose: stop,
  };
};