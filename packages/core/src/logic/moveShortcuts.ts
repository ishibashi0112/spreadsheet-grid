// 追加(2.12.0 / アクセシビリティ): 引かずに列と行を 1 つ動かすキー(Alt+Shift+矢印)の、メニューの項目の右に出す表示です。
//   Mac は ⌥⇧(ほかの項目の ⌘ / ⇧ と同じ書き方)。支援技術へは logic/ariaKeyShortcuts が aria-keyshortcuts の書き方へ直します。
const ARROWS = { left: '←', right: '→', up: '↑', down: '↓' } as const;

export type MoveDirection = keyof typeof ARROWS;

export const formatMoveShortcut = (direction: MoveDirection, isMac: boolean): string =>
  `${isMac ? '⌥⇧' : 'Alt+Shift+'}${ARROWS[direction]}`;