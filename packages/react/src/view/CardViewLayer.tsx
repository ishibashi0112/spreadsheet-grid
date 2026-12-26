// 試作(カード表示 view="cards" 2026-12-26): 同じ表の行を、横長の行の代わりにカードで描く一覧です。行モデル・縦の仮想化・
//   セルの中身の描画は表のものをそのまま使います(絞り込み・並べ替え・検索・ページ送り・元に戻すは表と同じ状態)。
import type { ReactNode } from 'react';
import type { RowModel, VirtualRowLike } from './cardViewTypes';
import type { CellRenderState, GridColumn, GridGroupRow, GridRowKey } from '../model/gridTypes';
import { formatCellText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/cellText';
import { getCellValue } from '@ishibashi0112/spreadsheet-grid-core/internal/utils/permissions';

export type CardRenderContext<T extends object> = {
  row: T;
  rowKey: GridRowKey;
  rowIndex: number;
  isActive: boolean;
  isSelected: boolean;
  unsavedCount: number;
  // 列の値の文字(valueFormatter を通した文字)。
  text: (columnKey: string) => string;
  // 列のセルの中身(renderCell・チップ・検索の印つき)。
  cell: (columnKey: string) => ReactNode;
  // 1 件の編集画面を開く。
  open: () => void;
};

export type CardViewOptions<T extends object> = {
  cardHeight?: number | undefined;
  title?: string | undefined;
  subtitle?: readonly string[] | undefined;
  value?: string | undefined;
  details?: readonly string[] | undefined;
  renderCard?: ((ctx: CardRenderContext<T>) => ReactNode) | undefined;
  // 編集画面に並べる列(まとまりごと)。省くと今の列の並び。
  fields?: readonly (readonly string[])[] | undefined;
  form?: 'grid' | 'screen' | undefined;
};

// 試作の口(公開の型にはまだ入れない)。
export type CardViewSpikeProps<T extends object> = {
  view?: 'table' | 'cards' | undefined;
  cardView?: CardViewOptions<T> | undefined;
};

export type CardViewLayerProps<T extends object> = {
  rowModel: RowModel<T>;
  rowCount: number;
  virtualRows: readonly VirtualRowLike[];
  virtualRowIndexes: ReadonlySet<number>;
  rowHeight: number;
  physicalHeight: number;
  transform: string | undefined;
  columns: readonly { column: GridColumn<T>; colIndex: number }[];
  options: CardViewOptions<T>;
  activeRow: number;
  activeDomId: string;
  collapsedGroupKeys: ReadonlySet<string> | undefined;
  onGroupToggle: (groupKey: string) => void;
  getUnsavedCells: ((rowKey: GridRowKey) => ReadonlyMap<string, unknown> | undefined) | undefined;
  isRowChecked: ((rowKey: GridRowKey) => boolean) | undefined;
  onToggleChecked: (rowKey: GridRowKey) => void;
  skeleton: boolean;
  separator: string | undefined;
  renderCellContent: (row: T, rowIndex: number, column: GridColumn<T>, colIndex: number, state: CellRenderState) => ReactNode;
  onOpen: (rowKey: GridRowKey) => void;
};

const READ_STATE: CellRenderState = { isActive: false, isSelected: false, isEditing: false, readOnly: true };

export function CardViewLayer<T extends object>(props: CardViewLayerProps<T>) {
  const { rowModel, virtualRows, virtualRowIndexes, rowHeight, columns, options } = props;
  const byKey = new Map(columns.map((entry) => [entry.column.key, entry]));
  const title = options.title ?? columns[0]?.column.key;
  const value = options.value;
  const subtitle = options.subtitle ?? columns.filter(({ column }) => column.key !== title && column.key !== value).slice(0, 2).map(({ column }) => column.key);
  const details = options.details ?? [];
  const pageStart = rowModel.pageStart ?? 0;

  const renderGroup = (group: GridGroupRow, rowIndex: number, top: number, height: number) => {
    const open = props.collapsedGroupKeys?.has(group.groupKey) !== true;
    return (
      <div key={`g:${group.groupKey}`} role="listitem" className="ssg-card-group" data-row-index={rowIndex} style={{ height, transform: `translateY(${top}px)`, paddingInlineStart: 16 + group.level * 16 }}>
        <button type="button" tabIndex={-1} aria-expanded={open} onClick={() => props.onGroupToggle(group.groupKey)}>
          <span className="ssg-card-group-mark" aria-hidden="true">{open ? '▾' : '▸'}</span>
          {group.label}
          <small>{group.leafCount}</small>
        </button>
      </div>
    );
  };

  return (
    <div className="ssg-card-list" style={{ height: props.physicalHeight }}>
      <div style={{ transform: props.transform }}>
        {virtualRows.map((virtualRow) => {
          const rowIndex = virtualRow.index;
          if (!virtualRowIndexes.has(rowIndex)) {
            return null;
          }
          const height = virtualRow.size ?? rowHeight;
          const group = rowModel.getGroupRow?.(rowIndex);
          if (group) {
            return renderGroup(group, rowIndex, virtualRow.start, height);
          }
          const label = rowModel.getLabelRow?.(rowIndex);
          if (label) {
            return (
              <div key={`l:${rowIndex}`} role="listitem" className="ssg-card-label" data-row-index={rowIndex} style={{ height, transform: `translateY(${virtualRow.start}px)` }}>
                {label.label}
              </div>
            );
          }
          const row = rowModel.getRow(rowIndex);
          if (!row) {
            return props.skeleton ? (
              <div key={`s:${rowIndex}`} role="listitem" aria-hidden="true" className="ssg-card" style={{ height, transform: `translateY(${virtualRow.start}px)` }}>
                <span className="ssg-card-skeleton" />
              </div>
            ) : null;
          }
          const rowKey = rowModel.getRowKey(rowIndex) ?? rowIndex;
          const isActive = props.activeRow === rowIndex;
          const checked = props.isRowChecked?.(rowKey);
          const saved = props.getUnsavedCells?.(rowKey);
          let unsavedCount = 0;
          saved?.forEach((before, key) => {
            const entry = byKey.get(key);
            if (entry && !Object.is(before, getCellValue(row, entry.column))) unsavedCount += 1;
          });
          const text = (key: string) => {
            const entry = byKey.get(key);
            return entry ? formatCellText(entry.column, getCellValue(row, entry.column), row, props.separator) : '';
          };
          const cell = (key: string) => {
            const entry = byKey.get(key);
            return entry ? props.renderCellContent(row, rowIndex, entry.column, entry.colIndex, READ_STATE) : null;
          };
          const open = () => props.onOpen(rowKey);
          return (
            <div
              key={String(rowKey)}
              role="listitem"
              aria-posinset={pageStart + rowIndex + 1}
              aria-setsize={props.rowCount}
              id={isActive ? props.activeDomId : undefined}
              className={`ssg-card${isActive ? ' ssg-card--active' : ''}${checked ? ' ssg-card--checked' : ''}`}
              data-row-index={rowIndex}
              data-row-key={String(rowKey)}
              style={{ height, transform: `translateY(${virtualRow.start}px)` }}
            >
              {checked !== undefined && (
                <input type="checkbox" className="ssg-card-check" tabIndex={-1} checked={checked} aria-label={`${text(title)}を選択`} onChange={() => props.onToggleChecked(rowKey)} />
              )}
              <button type="button" tabIndex={-1} className="ssg-card-button" onClick={open}>
                {options.renderCard?.({ row, rowKey, rowIndex: pageStart + rowIndex, isActive, isSelected: checked === true, unsavedCount, text, cell, open }) ?? (
                  <>
                    <span className="ssg-card-main">
                      <strong>{title !== undefined && cell(title)}</strong>
                      <small>{subtitle.map((key) => <span key={key}>{cell(key)}</span>)}</small>
                      {details.map((key) => (text(key) === '' ? null : <small key={key}>{cell(key)}</small>))}
                    </span>
                    {value !== undefined && <span className="ssg-card-value">{cell(value)}</span>}
                  </>
                )}
                {unsavedCount > 0 && <span className="ssg-card-unsaved" title={`未保存 ${unsavedCount} 件`} />}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
