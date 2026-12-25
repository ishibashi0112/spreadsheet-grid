// 追加(2.7.1 / 2.1〜2.7 の総点検 C2-02): フォーカスのある type="number" の上でホイールを回すと、ブラウザが値を増減します
//   (表をスクロールしたつもりで値が変わり、そのまま確定されていた)。ホイールの間だけ readOnly にして増減を止めます。
//   preventDefault と違って、表のスクロールはブラウザの動きのまま残ります。
// 修正(2.8.1 / 総点検 V1-08): 戻す前に届いたキーは、文字が入る前(keydown)に戻してから通します(回しながら打つと数字が落ちていた)。
export const keepNumberOnWheel = (event: { currentTarget: HTMLInputElement }): void => {
  const input = event.currentTarget;
  if (input.type !== 'number' || input.readOnly) {
    return;
  }
  input.readOnly = true;
  const release = () => {
    clearTimeout(timer);
    input.removeEventListener('keydown', release, true);
    input.readOnly = false;
  };
  const timer = setTimeout(release, 0);
  input.addEventListener('keydown', release, true);
};