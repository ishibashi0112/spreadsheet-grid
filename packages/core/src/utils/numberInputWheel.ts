// 追加(2.7.1 / 2.1〜2.7 の総点検 C2-02): フォーカスのある type="number" の上でホイールを回すと、ブラウザが値を増減します
//   (表をスクロールしたつもりで値が変わり、そのまま確定されていた)。ホイールの間だけ readOnly にして増減を止めます。
//   preventDefault と違って、表のスクロールはブラウザの動きのまま残ります。
export const keepNumberOnWheel = (event: { currentTarget: HTMLInputElement }): void => {
  const input = event.currentTarget;
  if (input.type !== 'number' || input.readOnly) {
    return;
  }
  input.readOnly = true;
  setTimeout(() => {
    input.readOnly = false;
  }, 0);
};