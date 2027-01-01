// 追加(/lazy のコピーの後読み 2027-01-01): コピー / 貼り付けのコントローラ(controllers/clipboardController。約 7KB)より先に要る
//   小さな判定です。キーボードのコントローラ・シェル・後から届くコントローラの控え(controllers/lateClipboardController)が使うので、
//   入口 /lazy がコントローラの本体を後から読めるよう、別のファイルに分けています。
import type { GridSelection } from '../model/gridTypes.unbound';
import { getActiveElement } from '../utils/shadowDom';

// 追加(1.11.0 の実アプリの点検 ED5-01): 貼り付けのイベントの発火元は、フォーカスではなく文書の選択(キャレット)の位置に
//   なります(Chromium)。表の右の余白を押すと最後の列の見出しのボタン(列メニュー)にキャレットが残り、セルを押しても
//   動かないため、その後の Ctrl+V がボタンからの貼り付けとして捨てられていました(1.10.0 から)。フォーカスのある要素が
//   あればそれで決め、無いとき(body)だけ発火元で決めます。
export const resolvePasteGuardTarget = (target: EventTarget | null): EventTarget | null => {
  const active = getActiveElement(target instanceof Node ? target : null);
  return active instanceof HTMLElement && active !== active.ownerDocument.body ? active : target;
};

// セル範囲選択が「グリッド全体」を覆っているか(行 0..last × 列 0..last)。
export const computeIsWholeGridSelected = (
  selection: GridSelection,
  viewRowCount: number,
  columnCount: number,
): boolean => {
  if (viewRowCount === 0 || columnCount === 0 || selection?.type !== 'cell') {
    return false;
  }
  const { start, end } = selection.range;
  const startRow = Math.min(start.row, end.row);
  const startCol = Math.min(start.col, end.col);
  const endRow = Math.max(start.row, end.row);
  const endCol = Math.max(start.col, end.col);
  return (
    startRow === 0 &&
    startCol === 0 &&
    endRow === viewRowCount - 1 &&
    endCol === columnCount - 1
  );
};