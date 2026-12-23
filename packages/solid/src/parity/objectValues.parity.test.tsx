// 値がオブジェクトの列(2.7.0): 人の書き込みで文字に置き換わらないこと、文字からオブジェクトを作る列ではそのまま使えることを
//   React 版と比べ、行の値も確かめる(ガイド guides/object-values の 2 つの形も同じ列定義で見る)。
import { beforeAll, describe, expect, it } from 'vitest';
import { fireEvent } from '@solidjs/testing-library';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import { expectParity, type ParityContext } from './harness';

type Person = { id: number; name: string };
type Row = { id: number; title: string; owner: Person | null };

const PEOPLE: Person[] = [
  { id: 1, name: '田中' },
  { id: 2, name: '佐藤' },
  { id: 3, name: '青木' },
];
const makeRows = (): Row[] => PEOPLE.map((owner, i) => ({ id: i + 1, title: `品目 ${i + 1}`, owner }));

const title = { key: 'title', title: '品名', width: 120 };
const formatted = { key: 'owner', title: '担当', width: 120, valueFormatter: ({ value }: { value: unknown }) => (value as Person | null)?.name ?? '' };
const byName = {
  key: 'owner',
  title: '担当',
  width: 120,
  getValue: (row: Row) => row.owner?.name ?? '',
  setValue: (row: Row, value: unknown) => {
    const text = String(value ?? '').trim();
    const owner = text === '' ? null : PEOPLE.find((person) => person.name === text);
    return owner === undefined ? row : { ...row, owner };
  },
  validate: ({ value }: { value: unknown }) => !value || PEOPLE.some((person) => person.name === String(value).trim()) || '登録されていない名前です',
  validationMode: 'reject',
};
const OPTIONS = PEOPLE.map((person) => ({ value: String(person.id), label: person.name }));
const byId = {
  key: 'owner',
  title: '担当',
  width: 120,
  editor: { type: 'select', options: OPTIONS, clipboard: 'label' },
  valueFormatter: ({ value }: { value: unknown }) => OPTIONS.find((option) => option.value === value)?.label ?? '',
  getValue: (row: Row) => String(row.owner?.id ?? ''),
  setValue: (row: Row, value: unknown) => {
    const owner = value === '' || value == null ? null : PEOPLE.find((person) => String(person.id) === value);
    return owner === undefined ? row : { ...row, owner };
  },
};

beforeAll(() => {
  installJsdomLayoutStubs({ width: 900, height: 400 });
});

const call = (ctx: ParityContext, name: string, ...args: unknown[]) =>
  (ctx.handle()[name] as unknown as (...a: unknown[]) => unknown)(...args);
const select = (ctx: ParityContext, row: number, col: number, endRow = row, endCol = col) =>
  ctx.act(() => {
    call(ctx, 'selectRange', { start: { row, col }, end: { row: endRow, col: endCol } });
  });
const key = (ctx: ParityContext, init: KeyboardEventInit & { key: string }, target?: Element) =>
  ctx.act(() => {
    fireEvent.keyDown(target ?? ctx.shell(), init);
  });
const paste = (ctx: ParityContext, text: string) =>
  ctx.act(() => {
    fireEvent.paste(ctx.shell(), { clipboardData: { getData: () => text } });
  });
const owners = (ctx: ParityContext) => ctx.rows().map((row) => (row as Row).owner);
const input = (ctx: ParityContext) => ctx.shell().querySelector('.ssg-cell-editor-input') as HTMLInputElement;
const typeName = async (ctx: ParityContext, text: string) => {
  await select(ctx, 0, 1);
  await key(ctx, { key: 'F2' });
  await ctx.act(() => {
    fireEvent.input(input(ctx), { target: { value: text } });
  });
  await key(ctx, { key: 'Enter' }, input(ctx));
};

const scene = (column: object, steps: (ctx: ParityContext) => Promise<void>, extra: object = {}, features: string[] = ['excelShortcuts']) =>
  expectParity({
    features: features as never,
    props: () => ({ rows: makeRows(), columns: [title, column], rowKeyGetter: (row: Row) => row.id, height: 300, ...extra }),
    watch: ['onRowsChange', 'onPasteSkipped'],
    steps,
  });

describe('値がオブジェクトの列', () => {
  it('貼り付け・範囲いっぱいの貼り付け・Ctrl+R・Ctrl+; は文字で置き換えない。Ctrl+D と Delete は効く', async () => {
    await scene(formatted, async (ctx) => {
      await select(ctx, 0, 1);
      await paste(ctx, '佐藤');
      await paste(ctx, '[object Object]');
      await key(ctx, { key: ';', code: 'Semicolon', ctrlKey: true });
      await select(ctx, 0, 1, 2, 1);
      await paste(ctx, '佐藤');
      await select(ctx, 0, 0, 2, 1);
      await key(ctx, { key: 'r', ctrlKey: true });
      // 切り取って貼っても、書けなかったので元は空にしない。
      await select(ctx, 0, 1);
      await key(ctx, { key: 'x', ctrlKey: true });
      await select(ctx, 1, 1);
      await paste(ctx, '[object Object]');
      expect(owners(ctx)).toEqual(PEOPLE);
      // 品名と一緒に貼ると、品名だけ入る。
      await select(ctx, 0, 0);
      await paste(ctx, '新しい品名\t佐藤');
      expect(ctx.rows()[0]).toEqual({ id: 1, title: '新しい品名', owner: PEOPLE[0] });
      await select(ctx, 0, 1, 1, 1);
      await key(ctx, { key: 'd', ctrlKey: true });
      expect(owners(ctx)).toEqual([PEOPLE[0], PEOPLE[0], PEOPLE[2]]);
      await select(ctx, 2, 1);
      await key(ctx, { key: 'Delete' });
      expect(owners(ctx)[2]).toBe('');
      ctx.snapshot('最後');
    });
  });

  it('打った文字の確定は断ってエディタに理由を出し、Escape で元のまま閉じる', async () => {
    for (const editMode of ['cell', 'row']) {
      await scene(
        formatted,
        async (ctx) => {
          await typeName(ctx, '佐藤');
          expect(owners(ctx)).toEqual(PEOPLE);
          expect(input(ctx)).not.toBeNull();
          ctx.snapshot(`断った(${editMode})`);
          await key(ctx, { key: 'Escape' }, input(ctx));
          expect(owners(ctx)).toEqual(PEOPLE);
          ctx.snapshot(`閉じた(${editMode})`);
        },
        { editMode },
        editMode === 'row' ? ['rowEdit'] : [],
      );
    }
  });

  it('getValue だけの列(setValue 無し)でも、行の下のオブジェクトを文字で置き換えない', async () => {
    await scene({ key: 'owner', title: '担当', width: 120, getValue: (row: Row) => row.owner?.name ?? '' }, async (ctx) => {
      await select(ctx, 0, 1);
      await paste(ctx, '佐藤');
      await select(ctx, 0, 0, 2, 1);
      await key(ctx, { key: 'r', ctrlKey: true });
      await typeName(ctx, '佐藤');
      expect(owners(ctx)).toEqual(PEOPLE);
      await key(ctx, { key: 'Escape' }, input(ctx));
      ctx.snapshot('最後');
    });
  });

  it('オブジェクトのセルをコピーした文字は、空のセルにも書かない', async () => {
    await scene(formatted, async (ctx) => {
      await select(ctx, 2, 1);
      await key(ctx, { key: 'Delete' });
      await paste(ctx, '[object Object]');
      expect(owners(ctx)[2]).toBe('');
    });
  });

  it('parseClipboardValue が文字を返す列は、2.6 までと同じく文字が入る', async () => {
    await scene({ ...formatted, parseClipboardValue: (text: string) => text }, async (ctx) => {
      await select(ctx, 0, 1);
      await paste(ctx, '佐藤');
      expect(owners(ctx)[0]).toBe('佐藤');
      await key(ctx, { key: 'z', ctrlKey: true });
      expect(owners(ctx)).toEqual(PEOPLE);
    });
  });

  it('名前で読み書きする列(ガイドの形)', async () => {
    await scene(byName, async (ctx) => {
      await select(ctx, 0, 1);
      await paste(ctx, '佐藤');
      expect(owners(ctx)[0]).toBe(PEOPLE[1]);
      await paste(ctx, '知らない人');
      expect(owners(ctx)[0]).toBe(PEOPLE[1]);
      await typeName(ctx, '青木');
      expect(owners(ctx)[0]).toBe(PEOPLE[2]);
      await select(ctx, 0, 1);
      await key(ctx, { key: 'Delete' });
      expect(owners(ctx)[0]).toBeNull();
      ctx.snapshot('最後');
    });
  });

  it('id を値にして候補から選ぶ列(ガイドの形)', async () => {
    await scene(byId, async (ctx) => {
      await select(ctx, 0, 1);
      await paste(ctx, '佐藤');
      expect(owners(ctx)[0]).toBe(PEOPLE[1]);
      await paste(ctx, '知らない人');
      expect(owners(ctx)[0]).toBe(PEOPLE[1]);
      await key(ctx, { key: 'Delete' });
      expect(owners(ctx)[0]).toBeNull();
      ctx.snapshot('最後');
    });
  });
});