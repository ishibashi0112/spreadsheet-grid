// 追加(2.7.1 / 2.1〜2.7 の総点検 R1-01 / R1-02): onRowsChange / onCellNotesChange で渡したのに、親がまだ描いていない変更を、
//   続く書き込み(applyRows の関数の形・setCellValues・insertRows・deleteRows・setCellNotes・メモの画面)の土台にする時間です。
//   描き直しを待たずに続けて呼んだ書き込みを重ねるためのもので、親が startTransition などで少し後に入れる場合も含みます。
//   この時間を過ぎても描かれなければ、親が断った変更として土台から外します(外さないと、断った変更が後の書き込みと一緒に
//   入り、rowKeyGetter の無い表では insertRows / deleteRows が 'busy' のままになっていた)。
export const UNADOPTED_CHANGE_MS = 1000;

export const isUnadoptedChangeExpired = (since: number): boolean => Date.now() - since > UNADOPTED_CHANGE_MS;