import { useState } from 'react';
import type { GridAgentConfirmRequest } from '@ishibashi0112/spreadsheet-grid/ai';

const linesOf = (request: GridAgentConfirmRequest): string[] => {
  if (request.notes) return request.notes.map((note) => `${note.rowKey} / ${note.columnKey}: ${note.text}`);
  if (request.rows) return request.rows.map((row, i) => `${request.rowKeys?.[i] ?? '新しい行'}: ${Object.values(row).join(' / ')}`);
  if (request.edits.length > 0) return request.edits.map((edit) => `${edit.rowKey} / ${edit.columnKey} → ${String(edit.value ?? '')}`);
  return (request.rowKeys ?? []).map(String);
};
type Pending = { request: GridAgentConfirmRequest; answer: (ok: boolean) => void };

export function useAgentConfirm() {
  const [pending, setPending] = useState<Pending | null>(null);
  const confirm = (request: GridAgentConfirmRequest) =>
    new Promise<boolean>((resolve) => {
      const answer = (ok: boolean) => {
        setPending((now) => (now?.request === request ? null : now));
        resolve(ok);
      };
      request.signal?.addEventListener('abort', () => answer(false), { once: true });
      setPending({ request, answer });
    });
  return { pending, confirm };
}

export function AgentConfirmDialog({ pending }: { pending: Pending | null }) {
  if (!pending) return null;
  const { request, answer } = pending;
  return (
    <dialog
      className="m-auto rounded-lg p-4 shadow-xl dark:bg-slate-800 dark:text-slate-100"
      ref={(el) => { if (el && !el.open) el.showModal(); }}
      aria-label={request.summary}
      onCancel={() => answer(false)}
    >
      <p className="font-bold">{request.summary}</p>
      <ul className="max-h-60 overflow-auto text-sm">{linesOf(request).map((line, i) => <li key={i}>{line}</li>)}</ul>
      <button type="button" className="m-1 rounded border px-3 py-1" onClick={() => answer(false)}>やめる</button>
      <button type="button" className="m-1 rounded bg-teal-600 px-3 py-1 text-white" onClick={() => answer(true)}>{request.action?.title ?? '実行'}</button>
    </dialog>
  );
}
