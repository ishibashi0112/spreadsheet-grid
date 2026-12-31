// 追加(2.12.0 / WCAG 2.1.1): 行のチェックボックス(enableRowSelection)をキーで付け外しし、結果を読み上げます(React 版・Solid 版で
//   共有)。チェックボックスは行番号の列にあって矢印では入れないので、行を選んでからの Space で付け外しします(キーの判定は
//   keyboardController の resolveRowCheckTarget)。画面では選んだ行のチェックがすべて変わりますが、フォーカスはセルのままなので、
//   変わったことは文で伝えます。
import { formatLocaleText } from '../logic/localeText';
import type { RowCheckTarget, RowSelectionCommands } from '../engine/rowSelectionCommands';
import type { GridLocaleText } from '../model/gridTypes.unbound';
import { announce } from './liveAnnouncer';

export const toggleRowChecksFromKeyboard = (
  commands: Pick<RowSelectionCommands<never>, 'toggleChecks'>,
  // 見出しのチェックボックス(すべての行)がある表か。無い表では、表の全体を選んだ Space は何もしません。
  enableSelectAllRows: boolean,
  root: HTMLElement | null,
  texts: Pick<GridLocaleText, 'rowsChecked' | 'rowsUnchecked'>,
  target: RowCheckTarget,
  activeRow: number | null,
): boolean => {
  const result = target === 'all' && !enableSelectAllRows ? null : commands.toggleChecks(target, activeRow);
  if (result === null) {
    return false;
  }
  announce(root, formatLocaleText(result.checked ? texts.rowsChecked : texts.rowsUnchecked, { count: result.count }));
  return true;
};