// 2.4.0 で足したポップアップの中身を描く口の 2 回目(renderMenu / renderMenuItem / renderNoteEditor / renderFindBar)の Solid 版の型。
//   React 版と同じ書き方が通り、間違いが型エラーになることを確かめます。
import { For, Show } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid-solid';
import type {
  GridColumn,
  GridFindBarContext,
  GridFindReplaceContext,
  GridMenuActionItem,
  GridMenuContext,
  GridMenuKind,
  GridNoteEditorContext,
  SpreadsheetGridProps,
} from '@ishibashi0112/spreadsheet-grid-solid';
import { assertType, type Equal } from './expect.js';

type Task = { id: number; title: string; owner: string };

declare const flag: boolean;

const columns: GridColumn<Task>[] = [
  { key: 'title', title: '件名', width: 200, editor: { type: 'text' } },
  { key: 'owner', title: '担当', width: 120 },
];

// Solid 2.0 の JSX は aria-checked={true} を値の無い属性にするので文字で書く
const checkedOf = (item: GridMenuActionItem): 'true' | 'false' | undefined =>
  item.checked === undefined ? undefined : item.checked ? 'true' : 'false';

const menuButton = (item: GridMenuActionItem) => (
  <button
    type="button"
    role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
    aria-checked={checkedOf(item)}
    disabled={item.disabled}
    onClick={() => item.select()}
  >
    {item.label}
  </button>
);

// ctx の項目は読んだときの今の値なので、JSX の中で読む
const renderMenu = (ctx: GridMenuContext<Task>): JSX.Element => {
  assertType<Equal<typeof ctx.menu, GridMenuKind>>();
  return (
    <div aria-label={ctx.title}>
      <For each={ctx.items}>
        {(item) => (
          <Show when={item.kind === 'action' ? (item as GridMenuActionItem) : undefined} fallback={<hr />}>
            {(action) => menuButton(action())}
          </Show>
        )}
      </For>
    </div>
  );
};

const renderNoteEditor = (ctx: GridNoteEditorContext) => (
  <div>
    <strong>{ctx.texts.title}</strong>
    {ctx.input}
    <button type="button" onClick={() => ctx.cancel()}>
      {ctx.texts.close}
    </button>
  </div>
);

const renderFindBar = (ctx: GridFindBarContext) => {
  assertType<Equal<typeof ctx.replace, GridFindReplaceContext | null>>();
  return (
    <div>
      {ctx.input}
      <span>{ctx.countText}</span>
      <button type="button" aria-label={ctx.texts.next} onClick={() => ctx.next()}>
        ↓
      </button>
      <Show when={ctx.replace?.open ? ctx.replace : undefined}>
        {(replace) => (
          <div>
            {replace().input}
            <button type="button" onClick={() => replace().replaceAll()}>
              {replace().texts.replaceAll}
            </button>
          </div>
        )}
      </Show>
    </div>
  );
};

export const grid = (rows: Task[]) => (
  <SpreadsheetGrid
    rows={rows}
    columns={columns}
    enableContextMenu="standard"
    find={{ replace: true }}
    renderMenu={flag ? renderMenu : undefined}
    renderMenuItem={(item) => (item.danger ? <em>{item.label}</em> : undefined)}
    renderNoteEditor={renderNoteEditor}
    renderFindBar={renderFindBar}
  />
);

// @ts-expect-error renderMenu の ctx の行の型は表の行の型
export const wrongRow: Partial<SpreadsheetGridProps<Task>> = { renderMenu: (ctx: GridMenuContext<{ other: string }>) => ctx.title };