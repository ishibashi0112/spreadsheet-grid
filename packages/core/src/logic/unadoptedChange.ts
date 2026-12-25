// 追加(2.7.1 / 2.1〜2.7 の総点検 R1-01 / R1-02): onRowsChange / onCellNotesChange で渡したのに、親がまだ描いていない変更を、
//   続く書き込み(applyRows の関数の形・setCellValues・insertRows・deleteRows・setCellNotes・メモの画面)の土台にする時間です。
//   描き直しを待たずに続けて呼んだ書き込みを重ねるためのもので、親が startTransition などで少し後に入れる場合も含みます。
//   この時間を過ぎても描かれなければ、親が断った変更として土台から外します(外さないと、断った変更が後の書き込みと一緒に
//   入り、rowKeyGetter の無い表では insertRows / deleteRows が 'busy' のままになっていた)。
export const UNADOPTED_CHANGE_MS = 1000;

// 修正(2.8.1 / 総点検 V1-03): 時計ではなくタイマーで数えます。同期の重い処理でページが止まっていた間は、親も描けないので数に入れません
//   (書き込み 2 回の間が 1 秒を超えると、1 回目が断られたことになって消えていた)。タイマーが大きく遅れて届いたら、止まっていた
//   間に描けなかった分として 1 回だけ数え直します(裏のタブではタイマーが間引かれるので、数え直すのは 1 回まで)。
const LATE_MS = 100;

export type UnadoptedChangeTimer = {
  // 変更を渡したときに呼びます(前の数えは捨てる)。
  start: () => void;
  // 最後に渡した変更の時間が過ぎたか。
  isExpired: () => boolean;
  // 数えをやめて、過ぎたことにします(表を外したとき)。
  dispose: () => void;
};

export const createUnadoptedChangeTimer = (): UnadoptedChangeTimer => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let expired = false;
  const arm = (canExtend: boolean) => {
    const due = Date.now() + UNADOPTED_CHANGE_MS;
    timer = setTimeout(() => {
      if (canExtend && Date.now() - due > LATE_MS) {
        arm(false);
        return;
      }
      expired = true;
    }, UNADOPTED_CHANGE_MS);
  };
  return {
    start: () => {
      clearTimeout(timer);
      expired = false;
      arm(true);
    },
    isExpired: () => expired,
    dispose: () => {
      clearTimeout(timer);
      expired = true;
    },
  };
};