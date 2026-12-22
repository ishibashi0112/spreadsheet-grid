// 追加(2.4.0 / ポップアップの差し替え口の 2 回目): renderNoteEditor(メモの画面)と renderFindBar(検索バー)を、グリッドの中で開いて
//   押すまで固定します。枠・開閉・キー・入力欄・数え方はグリッドのまま、中身だけが描いたものになることを見ます。
// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { createRef, useEffect, useState, type ReactNode, type Ref } from 'react';
import { SpreadsheetGrid } from './SpreadsheetGrid';
import { installJsdomLayoutStubs } from './testing';
import type {
  GridCellNote,
  GridCellNoteChange,
  GridColumn,
  GridFindBarContext,
  GridNoteEditorContext,
  SpreadsheetGridHandle,
  SpreadsheetGridProps,
} from './model/gridTypes';

type Row = { id: number; name: string; qty: number };

const COLUMNS: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 160, filterType: 'text', editor: { type: 'text' } },
  { key: 'qty', title: '数量', width: 100, filterType: 'number', editor: { type: 'number' } },
];
const INITIAL: Row[] = [
  { id: 1, name: 'alpha', qty: 10 },
  { id: 2, name: 'beta', qty: 20 },
  { id: 3, name: 'alphabet', qty: 30 },
];
const NOTE: GridCellNote = { rowKey: 2, columnKey: 'qty', text: '入荷待ち' };

let restore: () => void;
beforeAll(() => {
  restore = installJsdomLayoutStubs();
});
afterAll(() => {
  restore();
});
afterEach(() => {
  cleanup();
});

type Extra = Partial<SpreadsheetGridProps<Row>>;

let currentRows: Row[] = [];

function Harness({
  gridRef,
  extra,
  onNotesChange,
}: {
  gridRef: Ref<SpreadsheetGridHandle<Row>>;
  extra?: Extra;
  onNotesChange?: (next: GridCellNote[], change: GridCellNoteChange) => void;
}) {
  const [rows, setRows] = useState<Row[]>(INITIAL);
  useEffect(() => {
    currentRows = rows;
  }, [rows]);
  const [notes, setNotes] = useState<GridCellNote[]>([NOTE]);
  return (
    <SpreadsheetGrid<Row>
      ref={gridRef}
      rows={rows}
      columns={COLUMNS}
      rowKeyGetter={(row) => row.id}
      onRowsChange={setRows}
      cellNotes={notes}
      onCellNotesChange={(next, change) => {
        setNotes(next);
        onNotesChange?.(next, change);
      }}
      {...extra}
    />
  );
}

const setup = (options: { extra?: Extra; onNotesChange?: (next: GridCellNote[], change: GridCellNoteChange) => void } = {}) => {
  const ref = createRef<SpreadsheetGridHandle<Row>>();
  const view = render(<Harness gridRef={ref} {...options} />);
  const shell = view.container.querySelector<HTMLElement>('.ssg-shell');
  if (!shell) {
    throw new Error('shell が見つかりません');
  }
  return { ...view, ref, shell };
};

const flush = async () => {
  await act(async () => {
    for (let i = 0; i < 4; i += 1) {
      await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  });
};
const noteDialog = () => document.querySelector<HTMLElement>('.ssg-note-editor');
const noteInput = () => document.querySelector<HTMLTextAreaElement>('.ssg-note-editor-input');
const button = (selector: string) => document.querySelector<HTMLButtonElement>(selector) as HTMLButtonElement;

// 描いたメモの画面(題・セル・グリッドの入力欄・削除・閉じる・保存)。
const drawNote = (ctx: GridNoteEditorContext): ReactNode => (
  <div className="my-note">
    <strong className="my-title">{ctx.texts.title}</strong>
    <span className="my-cell">{ctx.cellLabel}</span>
    {ctx.input}
    {ctx.hasNote && !ctx.readOnly ? (
      <button type="button" className="my-delete" onClick={ctx.remove}>
        {ctx.texts.delete}
      </button>
    ) : null}
    <button type="button" className="my-cancel" onClick={ctx.cancel}>
      {ctx.texts.close}
    </button>
    {ctx.readOnly ? null : (
      <button type="button" className="my-save" onClick={ctx.save}>
        {ctx.texts.save}
      </button>
    )}
  </div>
);

describe('renderNoteEditor(メモの画面の中身)', () => {
  it('ctx にセル・メモの有無・グリッドの入力欄・文言が入り、枠(dialog・名前)はグリッドのまま中身の幅になる', async () => {
    const seen: GridNoteEditorContext[] = [];
    const { ref } = setup({
      extra: {
        renderNoteEditor: (ctx) => {
          seen.push(ctx);
          return drawNote(ctx);
        },
      },
    });
    act(() => {
      expect(ref.current?.openCellNote(1, 1)).toBe(true);
    });
    await flush();
    const dialog = noteDialog() as HTMLElement;
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.getAttribute('aria-label')).toBe('メモ(B2)');
    expect(dialog.classList.contains('ssg-note-editor--custom')).toBe(true);
    expect(dialog.style.width).toBe('');
    // 内製の見出しとボタンは出さない。
    expect(dialog.querySelector('.ssg-note-editor-header')).toBeNull();
    expect(dialog.querySelector('.ssg-note-editor-actions')).toBeNull();
    const ctx = seen.at(-1) as GridNoteEditorContext;
    expect(ctx).toMatchObject({ rowKey: 2, columnKey: 'qty', cellLabel: 'B2', readOnly: false, hasNote: true });
    expect(ctx.texts).toEqual({
      title: 'メモ',
      label: 'メモの文',
      hint: 'Ctrl+Enter で保存 · Esc でやめる',
      readOnlyHint: 'Esc で閉じる',
      save: '保存',
      delete: '削除',
      close: '閉じる',
    });
    expect(dialog.querySelector('.my-cell')?.textContent).toBe('B2');
    // 入力欄はグリッドのもの(初期値・名前・キーの案内の説明)。開いたらフォーカスが入る。
    const input = noteInput() as HTMLTextAreaElement;
    expect(dialog.querySelector('.my-note')?.contains(input)).toBe(true);
    expect(input.value).toBe('入荷待ち');
    expect(input.getAttribute('aria-label')).toBe('メモの文');
    expect(document.activeElement).toBe(input);
    const hint = document.getElementById(input.getAttribute('aria-describedby') ?? '');
    expect(hint?.textContent).toBe('Ctrl+Enter で保存 · Esc でやめる');
    expect(hint?.classList.contains('ssg-visually-hidden')).toBe(true);
  });

  it('描いたボタンの save / remove / cancel はグリッドと同じに書く・消す・やめる', async () => {
    const onNotesChange = vi.fn();
    const { ref } = setup({ extra: { renderNoteEditor: drawNote }, onNotesChange });
    act(() => {
      ref.current?.openCellNote(1, 1);
    });
    await flush();
    (noteInput() as HTMLTextAreaElement).value = '届いた';
    act(() => {
      button('.my-save').click();
    });
    await flush();
    expect(noteDialog()).toBeNull();
    expect(onNotesChange).toHaveBeenCalledTimes(1);
    expect(onNotesChange.mock.calls[0]?.[1]).toMatchObject({ type: 'edit', rowKey: 2, columnKey: 'qty' });
    expect(onNotesChange.mock.calls[0]?.[0]).toEqual([{ rowKey: 2, columnKey: 'qty', text: '届いた' }]);

    act(() => {
      ref.current?.openCellNote(1, 1);
    });
    await flush();
    (noteInput() as HTMLTextAreaElement).value = '変えた';
    act(() => {
      button('.my-cancel').click();
    });
    await flush();
    expect(noteDialog()).toBeNull();
    expect(onNotesChange).toHaveBeenCalledTimes(1);

    act(() => {
      ref.current?.openCellNote(1, 1);
    });
    await flush();
    act(() => {
      button('.my-delete').click();
    });
    await flush();
    expect(noteDialog()).toBeNull();
    expect(onNotesChange).toHaveBeenCalledTimes(2);
    expect(onNotesChange.mock.calls[1]?.[1]).toMatchObject({ type: 'delete', note: null });
  });

  it('Ctrl+Enter で保存・Esc でやめる・Tab は描いたボタンと入力欄の中を回る', async () => {
    const onNotesChange = vi.fn();
    const { ref } = setup({ extra: { renderNoteEditor: drawNote }, onNotesChange });
    act(() => {
      ref.current?.openCellNote(0, 1);
    });
    await flush();
    const input = noteInput() as HTMLTextAreaElement;
    expect(input.value).toBe('');
    // 入力欄 → 閉じる → 保存 → 入力欄(メモの無いセルなので削除は描かれない)。
    act(() => {
      fireEvent.keyDown(input, { key: 'Tab' });
    });
    expect(document.activeElement).toBe(button('.my-cancel'));
    act(() => {
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Tab' });
    });
    expect(document.activeElement).toBe(button('.my-save'));
    act(() => {
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Tab' });
    });
    expect(document.activeElement).toBe(input);
    act(() => {
      fireEvent.keyDown(input, { key: 'Tab', shiftKey: true });
    });
    expect(document.activeElement).toBe(button('.my-save'));
    act(() => {
      fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Escape' });
    });
    await flush();
    expect(noteDialog()).toBeNull();
    expect(onNotesChange).not.toHaveBeenCalled();

    act(() => {
      ref.current?.openCellNote(0, 1);
    });
    await flush();
    (noteInput() as HTMLTextAreaElement).value = '確認する';
    act(() => {
      fireEvent.keyDown(noteInput() as HTMLTextAreaElement, { key: 'Enter', ctrlKey: true });
    });
    await flush();
    expect(noteDialog()).toBeNull();
    expect(onNotesChange).toHaveBeenCalledTimes(1);
    expect(onNotesChange.mock.calls[0]?.[1]).toMatchObject({ type: 'add', rowKey: 1, columnKey: 'qty' });
  });

  it('onCellNotesChange の無い表は readOnly(入力欄は読み取り専用、案内は閉じ方)', async () => {
    const seen: GridNoteEditorContext[] = [];
    const { ref } = setup({
      extra: {
        onCellNotesChange: undefined,
        renderNoteEditor: (ctx) => {
          seen.push(ctx);
          return drawNote(ctx);
        },
      },
    });
    act(() => {
      ref.current?.openCellNote(1, 1);
    });
    await flush();
    expect(seen.at(-1)?.readOnly).toBe(true);
    const input = noteInput() as HTMLTextAreaElement;
    expect(input.readOnly).toBe(true);
    expect(document.getElementById(input.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Esc で閉じる');
    expect(document.querySelector('.my-save')).toBeNull();
    act(() => {
      button('.my-cancel').click();
    });
    await flush();
    expect(noteDialog()).toBeNull();
  });

  it('undefined を返したときは今の中身(枠の幅もグリッドのまま)', async () => {
    const { ref } = setup({ extra: { renderNoteEditor: () => undefined } });
    act(() => {
      ref.current?.openCellNote(1, 1);
    });
    await flush();
    const dialog = noteDialog() as HTMLElement;
    expect(dialog.classList.contains('ssg-note-editor--custom')).toBe(false);
    expect(dialog.querySelector('.ssg-note-editor-header')).not.toBeNull();
    expect(dialog.querySelector('.ssg-note-editor-hint')?.textContent).toBe('Ctrl+Enter で保存 · Esc でやめる');
    expect(noteInput()?.value).toBe('入荷待ち');
  });
});

// ---- 検索バー ----

// 描いた検索バー(グリッドの入力欄・件数・前へ・次へ・閉じる。置換があれば ▸ と置換の段)。
const drawFind = (ctx: GridFindBarContext): ReactNode => (
  <div className="my-find">
    {ctx.replace ? (
      <button type="button" className="my-toggle" aria-expanded={ctx.replace.open} aria-label={ctx.replace.texts.toggle} onClick={ctx.replace.toggle}>
        ▸
      </button>
    ) : null}
    {ctx.input}
    <span className="my-count" data-current={ctx.current ?? ''} data-count={ctx.count}>
      {ctx.countText}
    </span>
    <button type="button" className="my-prev" aria-label={ctx.texts.previous} disabled={ctx.count === 0} onClick={ctx.prev}>
      ↑
    </button>
    <button type="button" className="my-next" aria-label={ctx.texts.next} disabled={ctx.count === 0} onClick={ctx.next}>
      ↓
    </button>
    <button type="button" className="my-close" aria-label={ctx.texts.close} onClick={ctx.close}>
      ×
    </button>
    {ctx.replace?.open ? (
      <div className="my-replace">
        {ctx.replace.input}
        <button type="button" className="my-replace-one" aria-disabled={!ctx.replace.canReplace} onClick={ctx.replace.replace}>
          {ctx.replace.texts.replace}
        </button>
        <button type="button" className="my-replace-all" onClick={ctx.replace.replaceAll}>
          {ctx.replace.texts.replaceAll}
        </button>
        <label>
          <input type="checkbox" className="my-scope" checked={ctx.replace.scope.enabled} onChange={(event) => ctx.replace?.scope.set(event.target.checked)} />
          {ctx.replace.texts.inSelection}
        </label>
        <span className="my-message">{ctx.replace.message ?? ''}</span>
      </div>
    ) : null}
  </div>
);

const findBar = () => document.querySelector<HTMLElement>('.ssg-find-bar');
const findInputs = () => Array.from(document.querySelectorAll<HTMLInputElement>('.ssg-find-bar-input'));
const flushFind = async () => {
  await act(async () => {
    for (let i = 0; i < 8; i += 1) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  });
};

describe('renderFindBar(検索バーの中身)', () => {
  it('ctx に件数・今の当たり・グリッドの入力欄が入り、枠(role="search"・位置)はグリッドのまま', async () => {
    const seen: GridFindBarContext[] = [];
    const { shell } = setup({
      extra: {
        find: true,
        renderFindBar: (ctx) => {
          seen.push(ctx);
          return drawFind(ctx);
        },
      },
    });
    act(() => {
      fireEvent.keyDown(shell, { key: 'f', ctrlKey: true });
    });
    const bar = findBar() as HTMLElement;
    expect(bar.getAttribute('role')).toBe('search');
    expect(bar.getAttribute('aria-label')).toBe('セル内検索');
    expect(bar.classList.contains('ssg-find-bar--custom')).toBe(true);
    expect(bar.querySelector('.ssg-find-bar-count')).toBeNull();
    const input = findInputs()[0] as HTMLInputElement;
    expect(bar.querySelector('.my-find')?.contains(input)).toBe(true);
    expect(document.activeElement).toBe(input);
    expect(seen.at(-1)).toMatchObject({ query: '', count: 0, current: null, countText: '', replace: null });
    expect(seen.at(-1)?.texts).toMatchObject({ previous: '前のヒットへ', next: '次のヒットへ', close: '検索を閉じる' });
    act(() => {
      fireEvent.change(input, { target: { value: 'alpha' } });
    });
    await flushFind();
    const ctx = seen.at(-1) as GridFindBarContext;
    expect(ctx).toMatchObject({ query: 'alpha', count: 2, current: 1, searching: false, truncated: false, countText: '1 / 2' });
    // 件数の読み上げは見えない文で残す。
    expect(bar.querySelector('.ssg-visually-hidden[aria-live="polite"]')?.textContent).toBe('1 / 2');
    // Enter(入力欄)と描いた ↓ / ↑ は次 / 前へ。
    act(() => {
      fireEvent.keyDown(input, { key: 'Enter' });
    });
    expect(seen.at(-1)?.current).toBe(2);
    act(() => {
      (bar.querySelector('.my-next') as HTMLButtonElement).click();
    });
    expect(seen.at(-1)?.current).toBe(1);
    act(() => {
      (bar.querySelector('.my-prev') as HTMLButtonElement).click();
    });
    expect(seen.at(-1)?.current).toBe(2);
    // 描いたボタンの Esc も閉じる(枠のキー)。閉じたらグリッドへフォーカスを戻す。
    act(() => {
      fireEvent.keyDown(bar.querySelector('.my-next') as HTMLButtonElement, { key: 'Escape' });
    });
    expect(findBar()).toBeNull();
    expect(document.activeElement).toBe(shell);
  });

  it('描いた × で閉じる・undefined を返したときは今の中身', async () => {
    const { shell } = setup({ extra: { find: true, renderFindBar: drawFind } });
    act(() => {
      fireEvent.keyDown(shell, { key: 'f', ctrlKey: true });
    });
    act(() => {
      (findBar()?.querySelector('.my-close') as HTMLButtonElement).click();
    });
    expect(findBar()).toBeNull();
    cleanup();
    const second = setup({ extra: { find: true, renderFindBar: () => undefined } });
    act(() => {
      fireEvent.keyDown(second.shell, { key: 'f', ctrlKey: true });
    });
    expect(findBar()?.classList.contains('ssg-find-bar--custom')).toBe(false);
    expect(findBar()?.querySelector('.ssg-find-bar-count')).not.toBeNull();
  });

  it('置換の段(ctx.replace): 開閉・置換・すべて置換・「選んだ範囲だけ」の知らせ', async () => {
    const seen: GridFindBarContext[] = [];
    const { shell } = setup({
      extra: {
        find: { replace: true },
        enableUndoRedo: true,
        renderFindBar: (ctx) => {
          seen.push(ctx);
          return drawFind(ctx);
        },
      },
    });
    act(() => {
      fireEvent.keyDown(shell, { key: 'f', ctrlKey: true });
    });
    expect(seen.at(-1)?.replace).toMatchObject({ open: false, canReplace: false, running: false, message: null });
    expect(seen.at(-1)?.replace?.texts).toEqual({
      toggle: '置換の欄を開く',
      toggleHint: expect.any(String),
      replace: '置換',
      replaceHint: '今の当たりを置換して次へ(Enter)',
      replaceAll: 'すべて置換',
      inSelection: '選んだ範囲だけ',
    });
    expect(findInputs()).toHaveLength(1);
    act(() => {
      (findBar()?.querySelector('.my-toggle') as HTMLButtonElement).click();
    });
    expect(seen.at(-1)?.replace?.open).toBe(true);
    expect(seen.at(-1)?.replace?.texts.toggle).toBe('置換の欄を閉じる');
    const [query, replacement] = findInputs() as [HTMLInputElement, HTMLInputElement];
    expect(replacement.getAttribute('aria-label')).toBe('置換後の文字');
    act(() => {
      fireEvent.change(query, { target: { value: 'alpha' } });
    });
    await flushFind();
    act(() => {
      fireEvent.change(replacement, { target: { value: 'omega' } });
    });
    expect(seen.at(-1)?.replace?.canReplace).toBe(true);
    // 置換(1 件)。Enter(置換の入力欄)も同じ。
    act(() => {
      (findBar()?.querySelector('.my-replace-one') as HTMLButtonElement).click();
    });
    await flushFind();
    expect(currentRows.map((row) => row.name)).toEqual(['omega', 'beta', 'alphabet']);
    expect(seen.at(-1)?.replace?.message).toBe('1 件を置換しました');
    expect(findBar()?.querySelector('.ssg-visually-hidden[aria-live="polite"] > span')?.textContent).toBe('1 件を置換しました');
    // すべて置換。
    await act(async () => {
      (findBar()?.querySelector('.my-replace-all') as HTMLButtonElement).click();
    });
    await flushFind();
    expect(currentRows.map((row) => row.name)).toEqual(['omega', 'beta', 'omegabet']);
    // 範囲を選ばずに「選んだ範囲だけ」を入れると、入らずに知らせ。
    act(() => {
      fireEvent.click(findBar()?.querySelector('.my-scope') as HTMLInputElement);
    });
    expect(seen.at(-1)?.replace?.scope.enabled).toBe(false);
    expect(seen.at(-1)?.replace?.message).toBe('先に表で 2 つ以上のセルを選んでください');
  });
});