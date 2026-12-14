'use client';

// 試作(A シート): ページの上の数式バーに出す中身(名前のボックスと fx の欄)。
// ドキュメントのページでは見出しを押したとき、API の props の表ではアクティブセルが動いたときに書く。
// 何も選んでいないとき(null)は、数式バーがページの場所(ガイド › 編集 › フィルハンドル)を出す。
import { useSyncExternalStore } from 'react';

export type SheetFormula = {
  /** 名前のボックスに出す短い名前(見出しの行番号や prop の名前)。 */
  name: string;
  /** fx の欄に出す文字(1 行。はみ出す分は省略)。 */
  text: string;
  /** fx を等幅で出す(=HYPERLINK(…) やコード)。 */
  mono?: boolean;
  /** 「リンクをコピー」で写す URL。無ければボタンを出さない。 */
  copyUrl?: string;
  /** 「全文」を開いたときに出す中身(Markdown の一部: `code` / **太字** / [リンク](url))。 */
  detail?: string;
  /** 打っている途中の印(文字の後ろの縦線)を出す。トップの最初の 1 回の打ち込みで使う。 */
  caret?: boolean;
};

let current: SheetFormula | null = null;
const listeners = new Set<() => void>();

export function setSheetFormula(next: SheetFormula | null): void {
  if (current === next) return;
  current = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSheetFormula(): SheetFormula | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}