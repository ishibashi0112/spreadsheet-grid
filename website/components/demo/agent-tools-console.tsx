'use client';

// 追加(1.14.0): AI エージェントの道具(/ai の useGridAgentTools)を試す操作盤。ガイド「AI エージェントに表を操作させる」の
//   デモとプレイグラウンドで使う。AI は呼ばず、(1) 例の頼みごとに決めておいた手順(台本)で道具を呼ぶか、(2) 道具と入力を
//   選んで自分で呼ぶ。道具の実行・グリッドへの反映・結果は本物。読む道具と書く道具は上のチェックで許したときだけ出る。
//   WebMCP のあるブラウザでは、チェックでこのページの表の道具をブラウザのエージェントへ登録できる。
//   変更(2.2.0): 詳細フィルター・ページ・開閉・未保存の変更・行の選択の道具の入力の例と、結果の要約・戻す前の確認を足した。
//   変更(2.2.0 / メモの書き込みと行の追加・削除): メモを書く・行を足す・消す道具(editNotes / addRows / deleteRows)のチェックと
//   入力の例・結果の要約・確認のボタンの言葉を足した。
//   変更(2.6.0): アプリの操作(actions)の道具。行う前に必ず聞くので、操作があるときは confirm をいつも渡す。
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { GridColumn, GridColumnGroup, SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import {
  registerGridAgentTools,
  useGridAgentTools,
  type GridAgentAction,
  type GridAgentConfirmRequest,
  type GridAgentToolOutput,
} from '@ishibashi0112/spreadsheet-grid/ai';
import { gridAskLocaleTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import { pick, type Lang } from '@/lib/i18n';
import { useLang } from '@/lib/use-lang';

/** 台本の 1 手で道具を呼ぶ関数(ログに出して結果を返す)。許していない道具は呼ばずに null。 */
export type AgentScriptCall = (tool: string, input: unknown) => Promise<GridAgentToolOutput | null>;

/** 例の頼み: 決めておいた手順で道具を呼び、最後の返事を返す(AI の代わり)。 */
export type AgentScript = {
  text: string;
  /** この頼みに要る道具(名前の後ろ。'read_rows' など)。許していなければ呼ばずに断る。 */
  needs?: string[];
  run: (call: AgentScriptCall) => Promise<string>;
};

type LogEntry =
  | { kind: 'user'; text: string }
  | { kind: 'call'; tool: string; input: unknown; output: GridAgentToolOutput }
  | { kind: 'assistant'; text: string };

type Options = {
  readRows: boolean;
  readSelection: boolean;
  editCells: boolean;
  editNotes: boolean;
  addRows: boolean;
  deleteRows: boolean;
  confirm: boolean;
};

const EXAMPLE_INPUTS: Record<string, unknown> = {
  get_view: {},
  set_view: {
    mode: 'replace',
    filters: [],
    sort: [],
    search: null,
    hide: [],
    show: [],
  },
  set_advanced_filter: { filter: { join: 'or', items: [] } },
  set_page: { page: 2, pageSize: null },
  open_rows: { target: 'treeRows', open: true, keys: null, column: null },
  go_to_row: { rowKey: null, index: 0, column: null },
  read_rows: { start: 0, count: 5, columns: null },
  read_changes: { start: 0, count: 10 },
  read_selection: {},
  select_rows: { action: 'set', keys: [] },
  set_cells: { edits: [{ rowKey: '', column: '', value: '' }] },
  revert_changes: { rowKeys: null },
  set_notes: { notes: [{ rowKey: '', column: '', text: '' }] },
  add_rows: { rows: [{ cells: [{ column: '', value: '' }] }], before: null, after: null },
  delete_rows: { rowKeys: [] },
};
// アプリの操作の道具(2.6.0)の入力の例。
const ACTION_INPUT = { rowKeys: [] };

// 変更(2.2.0 の別視点のレビュー R2-04): 列の固定と並びを許した道具の set_view は pin / order の欄も書く(strict のスキーマ)。
const exampleInputOf = (tool: string, allowColumnLayout: boolean | undefined): unknown =>
  tool === 'set_view' && allowColumnLayout ? { ...(EXAMPLE_INPUTS.set_view as object), pin: null, order: null } : (EXAMPLE_INPUTS[tool] ?? ACTION_INPUT);

const suffixOf = (name: string, prefix: string) => name.slice(prefix.length + 1);
const pretty = (value: unknown) => JSON.stringify(value, null, 2);
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const buttonClass = 'rounded-md border border-fd-border px-2 py-1 text-sm hover:bg-fd-accent disabled:opacity-40';

export function AgentToolsConsole<T extends object>({
  grid,
  columns,
  name,
  description,
  scripts,
  columnHints,
  columnGroups,
  allowColumnLayout,
  allowRowSelection,
  actions,
  readOnlyTable = false,
}: {
  grid: RefObject<SpreadsheetGridHandle<T> | null>;
  columns: readonly GridColumn<T>[];
  name: string;
  description?: string;
  scripts?: AgentScript[];
  columnHints?: Record<string, string | false>;
  /** グリッドと同じ列のグループ(2.2.0。AI が名前で開閉できる)。 */
  columnGroups?: readonly GridColumnGroup[] | undefined;
  /** 列の固定と並べ替えを許す(2.2.0。グリッドに onColumnsChange が要る)。 */
  allowColumnLayout?: boolean;
  /** 行の選択(select_rows)を許す(2.2.0。グリッドに enableRowSelection が要る)。 */
  allowRowSelection?: boolean;
  /** アプリの操作(2.6.0)。1 つごとに道具になる。 */
  actions?: readonly GridAgentAction<T>[] | undefined;
  /** 書かない表(書く道具のチェックを出さない)。 */
  readOnlyTable?: boolean;
}) {
  const [options, setOptions] = useState<Options>({
    readRows: true,
    readSelection: true,
    editCells: !readOnlyTable,
    editNotes: !readOnlyTable,
    addRows: !readOnlyTable,
    deleteRows: !readOnlyTable,
    confirm: false,
  });
  // 書く道具を 1 つでも許しているか(confirm はそのときだけ選べる)。
  const writes = options.editCells || options.editNotes || options.addRows || options.deleteRows;
  const [log, setLog] = useState<LogEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{ request: GridAgentConfirmRequest; resolve: (ok: boolean) => void } | null>(
    null,
  );
  const [webMcp, setWebMcp] = useState(false);
  const [webMcpStatus, setWebMcpStatus] = useState('');
  const logEnd = useRef<HTMLDivElement>(null);
  // 変更(英語版): 英語のページでは操作盤の言葉と道具の文言(確認の要約・使えなかった条件の理由)を英語に。
  const lang = useLang();
  const t = (ja: string, en: string) => pick(lang, ja, en);

  // 道具は列とオプションから作る(列定義と設定が変わったときだけ作り直す。grid は呼ぶたびに読む)。
  const agentTools = useGridAgentTools<T>({
    grid,
    columns,
    name,
    description,
    columnHints,
    columnGroups,
    allowColumnLayout,
    allowRowSelection,
    localeText: lang === 'en' ? gridAskLocaleTextEn : undefined,
    allowColumnVisibility: true,
    readRows: options.readRows,
    readSelection: options.readSelection,
    editCells: options.editCells,
    editNotes: options.editNotes,
    addRows: options.addRows,
    deleteRows: options.deleteRows,
    actions,
    // アプリの操作は confirm が無いと行わないので、操作があるときはいつも渡し、ほかの書く道具はチェックを入れたときだけ聞く。
    confirm:
      (options.confirm && writes) || actions
        ? (request) =>
            request.action || options.confirm
              ? new Promise<boolean>((resolve) => setPendingConfirm({ request, resolve }))
              : true
        : undefined,
  });
  const toolNames = agentTools.definitions.map((tool) => tool.name);

  // WebMCP: チェックを入れている間だけ、このページの表の道具をブラウザのエージェントへ登録する。
  useEffect(() => {
    if (!webMcp) return undefined;
    const controller = new AbortController();
    void registerGridAgentTools(agentTools, { signal: controller.signal }).then((ok) => {
      if (controller.signal.aborted) return;
      setWebMcpStatus(
        ok
          ? pick(
              lang,
              `${agentTools.tools.length} 個の道具を登録しました(${agentTools.tools.map((tool) => tool.name).join(' / ')})。`,
              `Registered ${agentTools.tools.length} tools (${agentTools.tools.map((tool) => tool.name).join(' / ')}).`,
            )
          : pick(
              lang,
              'このブラウザには WebMCP(document.modelContext)がありません。Chrome の試用(origin trial)などで試せます。',
              'This browser has no WebMCP (document.modelContext). You can try it with the Chrome origin trial and similar.',
            ),
      );
    });
    return () => controller.abort();
  }, [webMcp, agentTools, lang]);

  useEffect(() => {
    logEnd.current?.scrollIntoView({ block: 'nearest' });
  }, [log, pendingConfirm]);

  const push = (entry: LogEntry) => setLog((current) => [...current, entry]);

  const callTool: AgentScriptCall = async (tool, input) => {
    const fullName = `${name}_${tool}`;
    if (!toolNames.includes(fullName)) return null;
    await wait(350);
    const output = await agentTools.execute(fullName, input);
    push({ kind: 'call', tool: fullName, input, output });
    return output;
  };

  const runScript = async (script: AgentScript) => {
    setBusy(true);
    push({ kind: 'user', text: script.text });
    try {
      const missing = (script.needs ?? []).filter((tool) => !toolNames.includes(`${name}_${tool}`));
      if (missing.length > 0) {
        await wait(350);
        push({
          kind: 'assistant',
          text: t(
            `この頼みには ${missing.map((tool) => `${name}_${tool}`).join(' と ')} が要りますが、許されていないのでできません(上のチェックで許してください)。`,
            `This request needs ${missing.map((tool) => `${name}_${tool}`).join(' and ')}, which is not allowed, so I can't do it (allow it with the checkboxes above).`,
          ),
        });
        return;
      }
      const reply = await script.run(callTool);
      await wait(250);
      push({ kind: 'assistant', text: reply });
    } finally {
      setBusy(false);
    }
  };

  // 自分で道具を呼ぶ: 道具を選ぶと入力の例を入れる。
  const [manualTool, setManualTool] = useState('');
  const [manualInput, setManualInput] = useState('');
  const selectedTool = toolNames.includes(manualTool) ? manualTool : (toolNames[0] ?? '');
  const chooseTool = (tool: string) => {
    setManualTool(tool);
    setManualInput(pretty(exampleInputOf(suffixOf(tool, name), allowColumnLayout)));
  };
  const runManual = async () => {
    setBusy(true);
    try {
      const input = manualInput.trim() === '' ? {} : manualInput;
      const output = await agentTools.execute(selectedTool, input);
      push({ kind: 'call', tool: selectedTool, input: typeof input === 'string' ? safeParse(input) : input, output });
    } finally {
      setBusy(false);
    }
  };

  const answerConfirm = (ok: boolean) => {
    pendingConfirm?.resolve(ok);
    setPendingConfirm(null);
  };

  const toggle = (key: keyof Options) => setOptions((current) => ({ ...current, [key]: !current[key] }));

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-fd-border p-3 text-sm">
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        <span className="text-fd-muted-foreground">{t('道具を許す:', 'Allow tools:')}</span>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={options.readRows} onChange={() => toggle('readRows')} />
          <code className="text-xs">readRows</code>{t('(行と変更を読む)', ' (read rows and changes)')}
        </label>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={options.readSelection} onChange={() => toggle('readSelection')} />
          <code className="text-xs">readSelection</code>{t('(選んだセルを読む)', ' (read the selection)')}
        </label>
        {readOnlyTable ? null : (
          <>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={options.editCells} onChange={() => toggle('editCells')} />
              <code className="text-xs">editCells</code>{t('(セルに書く・変更を戻す)', ' (write cells, undo changes)')}
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={options.editNotes} onChange={() => toggle('editNotes')} />
              <code className="text-xs">editNotes</code>{t('(メモを書く)', ' (write notes)')}
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={options.addRows} onChange={() => toggle('addRows')} />
              <code className="text-xs">addRows</code>{t('(行を足す)', ' (add rows)')}
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={options.deleteRows} onChange={() => toggle('deleteRows')} />
              <code className="text-xs">deleteRows</code>{t('(行を消す)', ' (delete rows)')}
            </label>
            <label className={`flex items-center gap-1.5 ${writes ? '' : 'opacity-50'}`}>
              <input type="checkbox" checked={options.confirm} onChange={() => toggle('confirm')} disabled={!writes} />
              <code className="text-xs">confirm</code>{t('(書く・足す・消す・戻す前に聞く)', ' (ask before writing, adding, deleting or undoing)')}
            </label>
          </>
        )}
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={webMcp} onChange={(event) => setWebMcp(event.target.checked)} />
          {t('ブラウザのエージェントに登録(WebMCP)', 'Register with the browser agent (WebMCP)')}
        </label>
      </div>
      {webMcp && webMcpStatus ? <p className="m-0 text-xs text-fd-muted-foreground">{webMcpStatus}</p> : null}
      <p className="m-0 text-xs text-fd-muted-foreground">
        {t('AI に見せる道具:', 'Tools the AI sees:')} {toolNames.map((tool) => <code key={tool} className="mr-1 inline-block text-xs">{tool}</code>)}
      </p>

      {scripts && scripts.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-fd-muted-foreground">{t('例の頼み:', 'Example requests:')}</span>
          {scripts.map((script) => (
            <button key={script.text} type="button" className={buttonClass} disabled={busy} onClick={() => void runScript(script)}>
              {script.text}
            </button>
          ))}
        </div>
      ) : null}

      <details>
        <summary className="cursor-pointer">{t('道具を自分で呼ぶ', 'Call a tool yourself')}</summary>
        <div className="mt-2 flex flex-col gap-2">
          <label className="flex flex-wrap items-center gap-2">
            {t('道具', 'Tool')}
            <select
              className="rounded-md border border-fd-border bg-transparent px-2 py-1"
              value={selectedTool}
              onChange={(event) => chooseTool(event.target.value)}
            >
              {toolNames.map((tool) => (
                <option key={tool} value={tool}>
                  {tool}
                </option>
              ))}
            </select>
          </label>
          <textarea
            className="min-h-24 rounded-md border border-fd-border bg-transparent p-2 font-mono text-xs"
            value={manualInput}
            placeholder={pretty(exampleInputOf(suffixOf(selectedTool, name), allowColumnLayout))}
            onChange={(event) => setManualInput(event.target.value)}
            aria-label={t('道具の入力(JSON)', 'Tool input (JSON)')}
          />
          <div>
            <button type="button" className={buttonClass} disabled={busy || !selectedTool} onClick={() => void runManual()}>
              {t('呼ぶ', 'Call')}
            </button>
          </div>
        </div>
      </details>

      <div className="flex items-center gap-2">
        {readOnlyTable ? null : (
          <button type="button" className={buttonClass} onClick={() => grid.current?.undo()}>
            {t('元に戻す(Ctrl+Z と同じ)', 'Undo (same as Ctrl+Z)')}
          </button>
        )}
        <button type="button" className={buttonClass} disabled={log.length === 0} onClick={() => setLog([])}>
          {t('記録を消す', 'Clear the log')}
        </button>
      </div>

      <div className="flex max-h-80 flex-col gap-2 overflow-auto rounded-md bg-fd-muted/50 p-2" aria-live="polite">
        {log.length === 0 ? <p className="m-0 text-fd-muted-foreground">
            {t(
              '例の頼みを押すか、道具を自分で呼ぶと、ここに道具の呼び出しと結果が出ます。',
              'Press an example request or call a tool yourself, and the tool calls and results show up here.',
            )}
          </p> : null}
        {log.map((entry, index) =>
          entry.kind === 'user' ? (
            <p key={index} className="m-0 self-end rounded-lg bg-fd-primary px-2.5 py-1.5 text-fd-primary-foreground">
              {entry.text}
            </p>
          ) : entry.kind === 'assistant' ? (
            <p key={index} className="m-0 self-start rounded-lg border border-fd-border bg-fd-background px-2.5 py-1.5">
              {entry.text}
            </p>
          ) : (
            <details key={index} className="self-start rounded-md border border-fd-border bg-fd-background px-2 py-1 text-xs">
              <summary className="cursor-pointer">
                <code>{entry.tool}</code> →{' '}
                {entry.output.ok ? summarize(entry.output, lang, entry.tool) : `${t('失敗', 'Failed')}: ${entry.output.error}`}
              </summary>
              <pre className="m-0 mt-1 max-h-60 overflow-auto whitespace-pre-wrap">{`// ${t('入力', 'input')}\n${pretty(entry.input)}\n\n// ${t('結果', 'result')}\n${pretty(entry.output)}`}</pre>
            </details>
          ),
        )}
        {pendingConfirm ? (
          <div className="flex flex-wrap items-center gap-2 self-start rounded-md border border-amber-500 bg-fd-background px-2 py-1.5">
            <span>{pendingConfirm.request.summary}</span>
            <button type="button" className={buttonClass} onClick={() => answerConfirm(true)}>
              {pendingConfirm.request.action?.title ?? confirmLabel(pendingConfirm.request.tool, lang)}
            </button>
            <button type="button" className={buttonClass} onClick={() => answerConfirm(false)}>
              {t('やめる', 'Cancel')}
            </button>
          </div>
        ) : null}
        <div ref={logEnd} />
      </div>
    </div>
  );
}

// 確認のボタンの言葉(道具ごと)。
const confirmLabel = (tool: string, lang: Lang): string => {
  if (tool.endsWith('_revert_changes')) return pick(lang, '戻す', 'Undo');
  if (tool.endsWith('_add_rows')) return pick(lang, '足す', 'Add');
  if (tool.endsWith('_delete_rows')) return pick(lang, '消す', 'Delete');
  return pick(lang, '書く', 'Write');
};

const safeParse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

// 結果の 1 行の要約(開くと JSON の全体)。
const summarize = (output: Record<string, unknown>, lang: Lang, tool: string): string => {
  const t = (ja: string, en: string) => pick(lang, ja, en);
  const counts = output.rowCounts as { shown?: number; total?: number } | undefined;
  const skippedCount = Array.isArray(output.skipped) ? output.skipped.length : 0;
  // 追加(2.6.0): アプリの操作の結果。
  if (typeof output.done === 'number') {
    return t(
      `${output.done} 行に行った${skippedCount > 0 ? `・${skippedCount} 行は行わなかった` : ''}`,
      `done on ${output.done} rows${skippedCount > 0 ? `, skipped ${skippedCount}` : ''}`,
    );
  }
  // 追加(2.2.0 / メモの書き込みと行の追加・削除): メモを書く・行を足す・消すの結果。
  if (tool.endsWith('_set_notes') && typeof output.written === 'number') {
    return t(
      `${output.written} 個のメモを書いた${skippedCount > 0 ? `・${skippedCount} 個は書かなかった` : ''}`,
      `wrote ${output.written} notes${skippedCount > 0 ? `, skipped ${skippedCount}` : ''}`,
    );
  }
  if (typeof output.added === 'number') {
    return t(
      `${output.added} 行を足した${skippedCount > 0 ? `・${skippedCount} つの値は入れなかった` : ''}`,
      `added ${output.added} rows${skippedCount > 0 ? `, left out ${skippedCount} values` : ''}`,
    );
  }
  if (typeof output.deleted === 'number') {
    const notFound = Array.isArray(output.notFound) ? output.notFound.length : 0;
    return t(
      `${output.deleted} 行を消した${notFound > 0 ? `・${notFound} 行は見つからなかった` : ''}`,
      `deleted ${output.deleted} rows${notFound > 0 ? `, ${notFound} not found` : ''}`,
    );
  }
  // 追加(2.2.0): 未保存の変更を読む・戻す・行の選択・ページ・開閉の結果。
  if (Array.isArray(output.changed)) {
    const unsaved = output.unsaved as { rows?: number; cells?: number } | undefined;
    return t(
      `未保存 ${unsaved?.rows ?? '?'} 行 / ${unsaved?.cells ?? '?'} セル`,
      `unsaved: ${unsaved?.rows ?? '?'} rows / ${unsaved?.cells ?? '?'} cells`,
    );
  }
  if (typeof output.reverted === 'number') {
    const skipped = Array.isArray(output.skipped) ? output.skipped.length : 0;
    return t(
      `${output.reverted} 行を戻した${skipped > 0 ? `・${skipped} 行は戻さなかった` : ''}`,
      `undid ${output.reverted} rows${skipped > 0 ? `, skipped ${skipped}` : ''}`,
    );
  }
  if (typeof output.selected === 'number') {
    return t(`${output.selected} 行にチェック`, `${output.selected} rows checked`);
  }
  if (output.page && typeof output.page === 'object') {
    const page = output.page as { page: number; pageCount: number };
    return t(`${page.page} / ${page.pageCount} ページ`, `page ${page.page} of ${page.pageCount}`);
  }
  if (typeof output.changed === 'number') {
    return t(`${output.changed} か所を開閉した`, `opened or closed ${output.changed}`);
  }
  if (typeof output.written === 'number') {
    const skipped = Array.isArray(output.skipped) ? output.skipped.length : 0;
    return t(
      `${output.written} セルを書いた${skipped > 0 ? `・${skipped} セルは書かなかった` : ''}`,
      `wrote ${output.written} cells${skipped > 0 ? `, skipped ${skipped}` : ''}`,
    );
  }
  if (Array.isArray(output.rows)) {
    return t(`${output.rows.length} 行を読んだ${output.more ? '(続きあり)' : ''}`, `read ${output.rows.length} rows${output.more ? ' (more to read)' : ''}`);
  }
  if (Array.isArray(output.dropped)) {
    return t(
      `表示 ${counts?.shown ?? '?'} / ${counts?.total ?? '?'} 行${output.dropped.length > 0 ? `・${output.dropped.length} つの条件を捨てた` : ''}`,
      `showing ${counts?.shown ?? '?'} / ${counts?.total ?? '?'} rows${output.dropped.length > 0 ? `, dropped ${output.dropped.length} conditions` : ''}`,
    );
  }
  if (typeof output.rowKey !== 'undefined' && typeof output.column !== 'undefined') {
    return t(`行 ${String(output.rowKey)} の ${String(output.column)} へ移った`, `moved to ${String(output.column)} of row ${String(output.rowKey)}`);
  }
  if (counts) {
    return t(`表示 ${counts.shown ?? '?'} / ${counts.total ?? '?'} 行`, `showing ${counts.shown ?? '?'} / ${counts.total ?? '?'} rows`);
  }
  return 'ok';
};