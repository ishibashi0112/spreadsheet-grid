// 追加(1.7.0 の実アプリの点検 S1-02 / S4-01 / S5-05): select エディタの一覧の候補の名前や補足が切れているときだけ、ポインタを
//   乗せたときに全文を title で出します(切れていなければ外す)。切れているかは乗せた時点で測ります(描くときに全部の候補を
//   測らない)。候補の中に部品(名前と補足の span)があれば、それぞれの文字を空白でつないだものを出します。
//   変更(2.3.0 / ポップアップの差し替え口の 1 回目。別視点の見直し R-低8): renderOption で描いた行(--custom)では出しません
//   (中身は利用側の部品なので、つないだ文字が名前として読めるとは限らない。全文を見せたいときは描く中身に title を書く)。
export const revealOverflowTitle = (option: HTMLElement): void => {
  if (option.classList.contains('ssg-select-editor-option--custom')) {
    option.removeAttribute('title');
    return;
  }
  const parts = Array.from(option.children) as HTMLElement[];
  const targets = parts.length > 0 ? parts : [option];
  const overflow = targets.some((element) => element.scrollWidth > element.clientWidth);
  if (overflow) {
    option.title = targets.map((element) => (element.textContent ?? '').trim()).join(' ');
  } else {
    option.removeAttribute('title');
  }
};