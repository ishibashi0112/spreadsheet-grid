// 分離(/lazy の初回を軽くする 2026-12-28): 押されたキーが Excel のキー(切り取りと一括入力を除く 5 つ)のどれかの判定です。
//   engine/excelShortcutCommands から分けました。/lazy でコマンドの中身が届く前も同じ判定でキーを受け、ブラウザの動き
//   (Ctrl+R = 再読み込み・Ctrl+D = ブックマーク)にしないためです。
import type { GridKeyboardEventLike } from '../controllers/keyboardController';
import type { ExcelShortcutName, ResolvedExcelShortcuts } from './excelShortcuts';

export type ExcelKeyShortcut = Exclude<ExcelShortcutName, 'cut' | 'fillSelection'>;

export const matchExcelShortcut = (
  event: Pick<GridKeyboardEventLike, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'isComposing'>,
  shortcuts: ResolvedExcelShortcuts,
): ExcelKeyShortcut | null => {
  if (event.isComposing || event.altKey) {
    return null;
  }
  const { key } = event;
  const ctrlOrMeta = event.ctrlKey || event.metaKey;
  let name: ExcelKeyShortcut | null = null;
  if (key === ' ') {
    // Shift + Space = 行を選ぶ / Ctrl + Space = 列を選ぶ(⌘ では受けない = Mac の Spotlight)。
    if (event.shiftKey && !ctrlOrMeta) {
      name = 'selectRow';
    } else if (event.ctrlKey && !event.metaKey && !event.shiftKey) {
      name = 'selectColumn';
    }
  } else if (ctrlOrMeta && !event.shiftKey) {
    const lower = key.toLowerCase();
    if (lower === 'd') {
      name = 'fillDown';
    } else if (lower === 'r') {
      name = 'fillRight';
    } else if (key === ';') {
      name = 'today';
    }
  }
  return name !== null && shortcuts[name] ? name : null;
};