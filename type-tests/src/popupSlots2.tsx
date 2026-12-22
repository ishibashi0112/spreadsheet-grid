// 2.4.0 で足したポップアップの中身を描く口の 2 回目(renderMenu / renderMenuItem / renderNoteEditor / renderFindBar)の型。
//   正しい書き方が通り、間違いが型エラーになることを確かめます(`exactOptionalPropertyTypes` でも)。
import type { ReactNode } from 'react';
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid';
import { createSpreadsheetGrid, standardFeatures } from '@ishibashi0112/spreadsheet-grid/lite';
import type {
  GridColumn,
  GridFindBarContext,
  GridFindReplaceContext,
  GridMenuActionItem,
  GridMenuContext,
  GridMenuItem,
  GridMenuItemContext,
  GridMenuItemName,
  GridMenuKind,
  GridNoteEditorContext,
  GridNoteEditorTexts,
  SpreadsheetGridProps,
} from '@ishibashi0112/spreadsheet-grid';
import { assertType, type Equal } from './expect.js';

type Task = { id: number; title: string; owner: string };

declare const flag: boolean;

assertType<Equal<GridMenuKind, 'cell' | 'column'>>();
assertType<Equal<GridMenuItemContext, { menu: GridMenuKind; columnKey: string | null }>>();
assertType<Equal<keyof GridNoteEditorTexts, 'title' | 'label' | 'hint' | 'readOnlyHint' | 'save' | 'delete' | 'close'>>();
assertType<Equal<GridMenuItem['kind'], 'action' | 'submenu' | 'separator' | 'label' | 'custom'>>();

const columns: GridColumn<Task>[] = [
  { key: 'title', title: '件名', width: 200, editor: { type: 'text' } },
  { key: 'owner', title: '担当', width: 120 },
];

// 押せる項目は button + role(選ぶ項目は menuitemradio + aria-checked)。押したら item.select()
const menuButton = (item: GridMenuActionItem) => (
  <button
    key={item.id}
    type="button"
    role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
    aria-checked={item.checked}
    disabled={item.disabled}
    onClick={item.select}
  >
    {item.label}
    {item.shortcut ? <kbd>{item.shortcut}</kbd> : null}
  </button>
);

const renderMenu = (ctx: GridMenuContext<Task>): ReactNode => {
  assertType<Equal<typeof ctx.menu, GridMenuKind>>();
  assertType<Equal<typeof ctx.columnKey, string | null>>();
  const target = ctx.params?.target;
  if (ctx.menu === 'column' && ctx.columnKey === 'owner') {
    return undefined; // この列のメニューは内製のまま
  }
  return (
    <div className="my-menu" aria-label={ctx.title} data-target={target?.type}>
      {ctx.items.map((item) => {
        switch (item.kind) {
          case 'separator':
            return <hr key={item.id} />;
          case 'label':
            return <div key={item.id}>{item.label}</div>;
          case 'custom':
            return <div key={item.id}>{item.content}</div>;
          case 'submenu':
            assertType<Equal<typeof item.name, 'pin'>>();
            return (
              <div key={item.id} role="group" aria-label={item.label}>
                {item.items.map((sub) => (sub.kind === 'action' ? menuButton(sub) : null))}
              </div>
            );
          default: {
            const name: GridMenuItemName | undefined = item.name;
            return name === 'insertRowBelow' ? <strong key={item.id}>{menuButton(item)}</strong> : menuButton(item);
          }
        }
      })}
      <button type="button" role="menuitem" onClick={ctx.close}>
        {ctx.texts.close}
      </button>
    </div>
  );
};

const renderNoteEditor = (ctx: GridNoteEditorContext) => {
  assertType<Equal<typeof ctx.readOnly, boolean>>();
  assertType<Equal<typeof ctx.input, ReactNode>>();
  ctx.save();
  // @ts-expect-error save は引数を取らない(書いた文は入力欄から読む)
  ctx.save('文');
  return (
    <div>
      <strong>{ctx.texts.title}</strong> {ctx.cellLabel}
      {ctx.input}
      {ctx.hasNote && !ctx.readOnly ? <button type="button" onClick={ctx.remove}>{ctx.texts.delete}</button> : null}
      <button type="button" onClick={ctx.cancel}>{ctx.texts.close}</button>
    </div>
  );
};

const renderFindBar = (ctx: GridFindBarContext) => {
  assertType<Equal<typeof ctx.current, number | null>>();
  assertType<Equal<typeof ctx.replace, GridFindReplaceContext | null>>();
  const replace = ctx.replace;
  if (replace) {
    assertType<Equal<typeof replace.scope, { enabled: boolean; set: (enabled: boolean) => void }>>();
    assertType<Equal<typeof replace.message, string | null>>();
    // @ts-expect-error scope.set は真偽値
    replace.scope.set('on');
  }
  return (
    <div>
      {ctx.input}
      <span>{ctx.countText}</span>
      <button type="button" aria-label={ctx.texts.previous} onClick={ctx.prev}>↑</button>
      <button type="button" aria-label={ctx.texts.next} onClick={ctx.next}>↓</button>
      <button type="button" aria-label={ctx.texts.close} onClick={ctx.close}>×</button>
      {replace?.open ? (
        <div>
          {replace.input}
          <button type="button" disabled={!replace.canReplace} onClick={replace.replace}>{replace.texts.replace}</button>
          <button type="button" onClick={replace.replaceAll}>{replace.texts.replaceAll}</button>
        </div>
      ) : null}
    </div>
  );
};

export const full = (rows: Task[]) => (
  <SpreadsheetGrid
    rows={rows}
    columns={columns}
    enableContextMenu="standard"
    find={{ replace: true }}
    renderMenu={flag ? renderMenu : undefined}
    renderMenuItem={(item, ctx) => {
      assertType<Equal<typeof ctx.menu, GridMenuKind>>();
      return item.danger ? <em>{item.label}</em> : undefined;
    }}
    renderNoteEditor={renderNoteEditor}
    renderFindBar={renderFindBar}
  />
);

const LiteGrid = createSpreadsheetGrid({ features: standardFeatures });

export const lite = (rows: Task[]) => <LiteGrid rows={rows} columns={columns} renderMenu={renderMenu} renderFindBar={renderFindBar} />;

// @ts-expect-error renderMenuItem の 1 つ目は押せる項目(区切りなどは来ない)
export const wrongItem: Partial<SpreadsheetGridProps<Task>> = { renderMenuItem: (item: GridMenuItem & { kind: 'separator' }) => item.id };

// @ts-expect-error renderMenu の ctx の行の型は表の行の型
export const wrongRow: Partial<SpreadsheetGridProps<Task>> = { renderMenu: (ctx: GridMenuContext<{ other: string }>) => ctx.title };