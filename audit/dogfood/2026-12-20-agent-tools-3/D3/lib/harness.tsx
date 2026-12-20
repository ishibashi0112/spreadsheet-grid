'use client';

// 4 つのページで共通の「確認」と記録(Playwright から window で読む・切り替える)。
import { useEffect, useSyncExternalStore, type RefObject } from 'react';
import type { GridAgentConfirmRequest, GridAgentToolCall, GridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai';
import type { GridCellNote, GridCellNoteChange } from '@ishibashi0112/spreadsheet-grid';

// 確認の答え方: yes = すぐ「はい」/ no = すぐ「いいえ」/ manual = 画面のボタンか window.resolveConfirm を待つ
export type ConfirmMode = 'yes' | 'no' | 'manual';

type Pending = { request: Omit<GridAgentConfirmRequest, 'signal'>; resolve: (answer: boolean) => void } | null;

declare global {
  interface Window {
    agentTools?: GridAgentTools;
    grid?: unknown;
    confirmMode?: ConfirmMode;
    confirmLog?: Omit<GridAgentConfirmRequest, 'signal'>[];
    resolveConfirm?: (answer: boolean) => boolean;
    toolLog?: GridAgentToolCall[];
    rowsChangeLog?: { length: number; keys: unknown[] }[];
    notesChangeLog?: { next: number; change: GridCellNoteChange }[];
    createRowCount?: number;
    tables?: Record<string, { agentTools: GridAgentTools; grid: unknown }>;
  }
}

let pending: Pending = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

// confirm に渡す関数(useGridAgentTools は実行した時点の最新を使う)
export const agentConfirm = (request: GridAgentConfirmRequest): boolean | Promise<boolean> => {
  const { signal, ...rest } = request;
  (window.confirmLog ??= []).push(rest);
  const mode = window.confirmMode ?? 'yes';
  if (mode === 'yes') return true;
  if (mode === 'no') return false;
  return new Promise<boolean>((resolve) => {
    const done = (answer: boolean) => {
      if (pending?.request !== rest) return;
      pending = null;
      emit();
      resolve(answer);
    };
    pending = { request: rest, resolve: done };
    emit();
    // AI の側で止めたら確認の画面を閉じる
    signal?.addEventListener('abort', () => done(false));
  });
};

// 画面の確認の帯(manual のときだけ出る)
export function ConfirmPanel() {
  const current = useSyncExternalStore(subscribe, () => pending, () => null);
  useEffect(() => {
    window.resolveConfirm = (answer: boolean) => {
      if (!pending) return false;
      pending.resolve(answer);
      return true;
    };
  }, []);
  if (!current) return null;
  return (
    <div data-testid="confirm-panel" style={{ border: '2px solid #f59e0b', background: '#fffbeb', padding: 8, margin: '8px 0' }}>
      <strong>AI の確認: </strong>
      <span data-testid="confirm-summary">{current.request.summary}</span>({current.request.tool})
      <button type="button" data-testid="confirm-yes" onClick={() => current.resolve(true)} style={{ marginLeft: 8 }}>
        はい
      </button>
      <button type="button" data-testid="confirm-no" onClick={() => current.resolve(false)} style={{ marginLeft: 4 }}>
        いいえ
      </button>
    </div>
  );
}

// 道具とハンドルを window へ出す(1 つのページに表が 2 つあるときは key で分ける。key が無い表は window.agentTools / grid にも)
export function useExposeAgent(agentTools: GridAgentTools, gridRef: RefObject<unknown>, key?: string) {
  useEffect(() => {
    if (key === undefined) {
      window.agentTools = agentTools;
      window.grid = gridRef.current;
    }
    (window.tables ??= {})[key ?? 'main'] = { agentTools, grid: gridRef.current };
  }, [agentTools, gridRef, key]);
}

// onToolCall に渡す記録
export const logToolCall = (call: GridAgentToolCall) => {
  (window.toolLog ??= []).push(call);
};

// onRowsChange の記録
export const logRowsChange = <T,>(next: T[], keyOf: (row: T) => unknown) => {
  (window.rowsChangeLog ??= []).push({ length: next.length, keys: next.map(keyOf) });
};

// onCellNotesChange の記録
export const logNotesChange = (next: readonly GridCellNote[], change: GridCellNoteChange) => {
  (window.notesChangeLog ??= []).push({ next: next.length, change });
};