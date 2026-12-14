// 追加(1.21.0): 印刷(ハンドルの print())の機能です。中身は core の部品(engine/printCommands = 印刷の表と要約・たくさんの行の
//   確認・見えない枠からブラウザの印刷の画面を開く所)。機能セットに無い構成では print() は何もしません({ status: 'unavailable' })。
//   変更(1.21.0 の段 3): printShortcut の Ctrl+P / ⌘P の判定も(機能の無い構成の初期 JS に入れない。React 版と同じ)。
import { createPrintCommands } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/printCommands';
import { isPrintShortcutEvent } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/printController';
import type { GridFeature, GridFeatureParts } from './types';

export const printFeature = {
  createPrintCommands,
  isPrintShortcutEvent,
} satisfies GridFeatureParts<'print'> as unknown as GridFeature<'print'>;