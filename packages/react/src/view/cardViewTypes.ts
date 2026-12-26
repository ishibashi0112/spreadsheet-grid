// 試作(カード表示): 行モデルの型の別名(内部の束縛)。
export type { RowModel } from '../model/gridTypes';
export type VirtualRowLike = { index: number; start: number; size?: number | undefined };