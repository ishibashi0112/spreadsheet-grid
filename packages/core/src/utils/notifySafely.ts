// 追加(2.9.0 / 2.8.0 の総点検「より良くできる所」4): 描いた後の effect などから利用側の通知(onStateChange / onActiveCellChange /
//   onChangesChange など)を呼ぶ口です。通知の中で例外が投げられると、React は表のある画面をまるごと外し、Solid は反応が止まって
//   いました。表はそのまま動かし、例外は捨てずにブラウザへ渡します(コンソールと window の error に出る = イベントの中で投げたときと
//   同じ見え方。エラーの収集の道具もそのまま拾える)。
//   人の操作のイベントの中で呼ぶ通知(onRowsChange・onCellClick など)は、もともとそうなるので通しません。
declare const reportError: ((error: unknown) => void) | undefined;

export const notifySafely = <A extends unknown[]>(callback: ((...args: A) => void) | null | undefined, ...args: A): void => {
  if (!callback) {
    return;
  }
  try {
    callback(...args);
  } catch (error) {
    if (typeof reportError === 'function') {
      reportError(error);
      return;
    }
    setTimeout(() => {
      throw error;
    });
  }
};