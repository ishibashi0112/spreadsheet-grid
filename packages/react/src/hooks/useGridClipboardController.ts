// 変更(非依存化 ③-8): 本体は controllers/clipboardController.ts(React 非依存)へ移設し、本 hook は
//   useController でレンダー後に最新 args を渡す薄いアダプタです。isWholeGridSelected はレンダー中に
//   読む値(ヘッダーの全選択表示 / Ctrl+A の判定)のため純関数で毎回計算します。handlePaste は React の
//   合成 ClipboardEvent を構造的型へ詰め替えます。
import { useCallback, type ClipboardEvent } from 'react';
import type {
  ClipboardController,
  ClipboardControllerArgs,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/clipboardController';
import { computeIsWholeGridSelected } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/clipboardSupport';
import { getSelectableRowCount } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/newRow';
import { useController } from './useController';

export const useGridClipboardController = <T extends object>(
  // 変更(2027-01-01): コントローラは入口から受け取ります(/lazy は後から読む。baseParts)。
  create: () => ClipboardController<T>,
  args: ClipboardControllerArgs<T>,
) => {
  const controller = useController(create, args);
  const isWholeGridSelected = computeIsWholeGridSelected(
    args.uiState.selection,
    // 変更(1.10.0 / 入力行): 入力行は範囲で選べないので、表の全体 = 入力行の手前まで。
    getSelectableRowCount(args.rowModel),
    args.visibleColumns.length,
  );
  const handlePaste = useCallback(
    (event: ClipboardEvent<HTMLDivElement>) =>
      controller.handlePaste({
        clipboardData: event.clipboardData,
        preventDefault: () => event.preventDefault(),
        // 追加(audit RD-2): 発火元(エディタ input 等)の判定に使います。
        target: event.target,
      }),
    [controller],
  );
  // 追加(1.18.0): 右クリックの「貼り付け」(navigator.clipboard.readText で読んだ文字を範囲へ)。
  return {
    isWholeGridSelected,
    handleCopy: controller.handleCopy,
    handleCut: controller.handleCut,
    handlePaste,
    pasteText: controller.pasteText,
    // 追加(1.19.0 / 実アプリの点検 MR1-04): 範囲をコピーできるか(右クリックの「コピー」を押せない形にする)。
    canCopyScope: controller.canCopyScope,
  };
};

export default useGridClipboardController;