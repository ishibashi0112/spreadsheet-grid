// 追加(/lazy の初回を軽くする 2026-12-28): Excel のキーの中身(engine/excelShortcutCommands)が届くまでの代わりです。表の中の
//   Ctrl+R / Ctrl+D などを受け止めてブラウザの動きにせず、何も書きません(控えて後から書くことはしない = 届いたときの
//   アクティブセルが押したときと違うことがあり、意図しないセルに書くため)。一括入力(エディタの Ctrl+Enter)は何もせず、
//   エディタは開いたままなのでもう一度押せます。
import { matchExcelShortcut } from '../logic/excelShortcutKeys';
import type { ExcelShortcutCommands, ExcelShortcutCommandsArgs } from './excelShortcutCommands';

export const createPendingExcelShortcutCommands = <T extends object,>(): ExcelShortcutCommands<T> => {
  let args: ExcelShortcutCommandsArgs<T> | null = null;
  return {
    update: (next) => {
      args = next;
    },
    handleKeyDown: (event) => {
      if (args === null || matchExcelShortcut(event, args.shortcuts) === null) {
        return false;
      }
      event.preventDefault();
      return true;
    },
    commitToSelection: () => ({ status: 'noop' }),
  };
};