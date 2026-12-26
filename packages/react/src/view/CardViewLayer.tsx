// 追加(2.10.0 / カード表示 view="cards"): 同じ表の行を、横長の行の代わりにカードで描く一覧です。行モデル・縦の仮想化・セルの中身の
//   描画は表のものをそのまま使います(絞り込み・並べ替え・検索・ページ送り・元に戻すは表と同じ状態)。何を並べるかは core logic/cardView。
//   表の role(grid / treegrid)のまま、カード 1 枚を 1 行として読ませます。押すボタンはカードの下に敷き、中身は上に重ねます
//   (中身にボタンやリンクを置いても入れ子にならない)。
import { useEffect, useMemo, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import {
  countUnsavedCardCells,
  resolveCardLayout,
  resolveCardText,
  warnUnknownCardKeys,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/cardView';
import type { UnsavedCells } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/changeTracking';
import { cx } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/cx';
import type { DEFAULT_CARD_VIEW_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextOptionalFeatures';
import { formatLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextFilters';
import { useFeatureLocaleText } from '../hooks/useGridLocaleText';
import type { GridCardViewOptions, GridColumn, GridGroupRow, GridLabelRow, GridRowKey, RowModel } from '../model/gridTypes';
import type { GridTreeCellPrefixProps } from './GridTreeCell';

export type CardViewLayerProps<T extends object> = {
  rowModel: RowModel<T>;
  virtualRows: readonly { index: number; start: number; size?: number | undefined }[];
  virtualRowIndexes: ReadonlySet<number>;
  rowHeight: number;
  physicalHeight: number;
  transform: string | undefined;
  visibleColumns: readonly GridColumn<T>[];
  // 利用側の列定義(cardView の列の打ち間違いを見つける)。
  columns: readonly GridColumn<T>[];
  options: GridCardViewOptions<T>;
  activeRow: number;
  activeDomId: string;
  collapsedGroupKeys: ReadonlySet<string> | undefined;
  onGroupToggle: (groupKey: string) => void;
  // ツリーデータのときだけ: 字下げと開閉の印(表の木の列と同じ部品)。
  TreePrefix: ((props: GridTreeCellPrefixProps) => ReactNode) | undefined;
  onTreeToggle: (rowKey: GridRowKey, open: boolean) => void;
  getUnsavedCells: ((rowKey: GridRowKey) => UnsavedCells | undefined) | undefined;
  isRowChecked: ((rowKey: GridRowKey) => boolean) | undefined;
  onToggleChecked: (rowIndex: number) => void;
  skeleton: boolean;
  separator: string;
  renderLabel: (label: GridLabelRow<T>, rowIndex: number, rowKey: GridRowKey) => ReactNode;
  renderCellContent: (row: T, rowIndex: number, column: GridColumn<T>, colIndex: number) => ReactNode;
  onOpen: (rowKey: GridRowKey) => void;
  // カードを押したときのフォーカス(表の根へ)。
  focusGrid: () => void;
};

const INTERACTIVE = 'a[href], input, select, textarea, button:not(.ssg-card-button), [contenteditable="true"]';

export function CardViewLayer<T extends object>(props: CardViewLayerProps<T>) {
  const { rowModel, rowHeight, visibleColumns, columns, options, separator, TreePrefix, focusGrid } = props;
  const texts = useFeatureLocaleText<typeof DEFAULT_CARD_VIEW_LOCALE_TEXT>();
  const { title, subtitle, value, details } = options;
  const layout = useMemo(
    () => resolveCardLayout(visibleColumns, { title, subtitle, value, details }),
    [visibleColumns, title, subtitle, value, details],
  );
  const pageStart = rowModel.pageStart ?? 0;
  useEffect(() => {
    warnUnknownCardKeys(options, columns);
  }, [options, columns]);

  // キーボードの相手は表の根のまま(押したボタンへ移さない)。中身のボタンや入力欄を押したときはブラウザに任せます。
  const handleMouseDown = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target as Element;
    if (event.button === 0 && (target.closest('.ssg-card-check') !== null || target.closest(INTERACTIVE) === null)) {
      event.preventDefault();
      focusGrid();
    }
  };

  const renderGroup = (group: GridGroupRow): ReactNode => {
    const open = props.collapsedGroupKeys?.has(group.groupKey) !== true;
    return (
      <div role="gridcell" className="ssg-card-group-cell" style={{ paddingInlineStart: group.level * 16 }}>
        <button type="button" tabIndex={-1} className="ssg-card-button" aria-label={group.label} aria-expanded={open} onClick={() => props.onGroupToggle(group.groupKey)} />
        <span className="ssg-card-content">
          <span className={cx('ssg-card-group-mark', open && 'ssg-card-group-mark--open')} aria-hidden="true" />
          <span className="ssg-card-group-label">{group.label}</span>
          <small>{group.leafCount}</small>
        </span>
      </div>
    );
  };

  const renderCard = (row: T, rowIndex: number, rowKey: GridRowKey, checked: boolean | undefined): ReactNode => {
    const treeRow = rowModel.getTreeRow?.(rowIndex);
    const unsavedCount = countUnsavedCardCells(row, props.getUnsavedCells?.(rowKey), layout.byKey);
    const text = (key: string) => resolveCardText(layout.byKey.get(key), row, treeRow, separator);
    const cell = (key: string) => {
      const entry = layout.byKey.get(key);
      return entry ? props.renderCellContent(row, rowIndex, entry.column, entry.colIndex) : null;
    };
    const titleKey = layout.title?.column.key;
    const titleText = titleKey === undefined ? '' : text(titleKey);
    const label = titleText.trim() === '' ? String(pageStart + rowIndex + 1) : titleText;
    const open = () => props.onOpen(rowKey);
    const removed = rowModel.getRemovedRow?.(rowIndex) !== undefined;
    const custom = options.renderCard?.({
      row,
      rowKey,
      rowIndex: pageStart + rowIndex,
      isActive: props.activeRow === rowIndex,
      isSelected: checked === true,
      unsavedCount,
      text,
      cell,
      open,
    });
    return (
      <>
        {checked !== undefined && (
          <div role="gridcell">
            <label className="ssg-card-check">
              <input
                type="checkbox"
                tabIndex={-1}
                checked={checked}
                aria-label={formatLocaleText(texts.cardSelect, { title: label })}
                onChange={() => props.onToggleChecked(rowIndex)}
              />
            </label>
          </div>
        )}
        <div role="gridcell" className="ssg-card-cell">
          {!removed && (
            <button type="button" tabIndex={-1} className="ssg-card-button" aria-label={formatLocaleText(texts.cardOpen, { title: label })} onClick={open} />
          )}
          <div className="ssg-card-content">
            {TreePrefix && treeRow && (
              <TreePrefix
                level={treeRow.level}
                hasChildren={treeRow.hasChildren}
                open={treeRow.open}
                rowLabel={titleText}
                rowNumber={pageStart + rowIndex + 1}
                onToggle={(next) => props.onTreeToggle(rowKey, next)}
              />
            )}
            {custom ?? (
              <>
                <span className="ssg-card-main">
                  <span className="ssg-card-title">{titleKey !== undefined && cell(titleKey)}</span>
                  {layout.subtitle.length > 0 && (
                    <span className="ssg-card-line">
                      {layout.subtitle.map(({ column }) => (
                        <span key={column.key}>{cell(column.key)}</span>
                      ))}
                    </span>
                  )}
                  {layout.details.map(({ column }) =>
                    text(column.key) === '' ? null : (
                      <span key={column.key} className="ssg-card-line">
                        <span>{cell(column.key)}</span>
                      </span>
                    ),
                  )}
                </span>
                {layout.value && <span className="ssg-card-value">{cell(layout.value.column.key)}</span>}
              </>
            )}
          </div>
          {unsavedCount > 0 && (
            <span className="ssg-card-unsaved" role="img" aria-label={formatLocaleText(texts.cardUnsaved, { count: unsavedCount })} />
          )}
        </div>
      </>
    );
  };

  return (
    // キーボードの操作は表の根が受けます(ここはマウスで押したときのフォーカスだけ)。
    <div className="ssg-card-list" role="rowgroup" style={{ height: props.physicalHeight }} onMouseDown={handleMouseDown}>
      <div role="presentation" style={{ transform: props.transform }}>
        {props.virtualRows.map((virtualRow) => {
          const rowIndex = virtualRow.index;
          if (!props.virtualRowIndexes.has(rowIndex)) {
            return null;
          }
          const isActive = props.activeRow === rowIndex;
          const common = {
            role: 'row',
            'aria-rowindex': pageStart + rowIndex + 1,
            id: isActive ? props.activeDomId : undefined,
            'data-row-index': rowIndex,
            style: { height: virtualRow.size ?? rowHeight, transform: `translateY(${virtualRow.start}px)` },
          } as const;
          const group = rowModel.getGroupRow?.(rowIndex);
          if (group) {
            return (
              <div key={`g:${group.groupKey}`} {...common} className={cx('ssg-card ssg-card--group', isActive && 'ssg-card--active')}>
                {renderGroup(group)}
              </div>
            );
          }
          const labelRow = rowModel.getLabelRow?.(rowIndex);
          if (labelRow) {
            return (
              <div key={`l:${rowIndex}`} {...common} className={cx('ssg-card ssg-card--label', isActive && 'ssg-card--active')}>
                <div role="gridcell" className="ssg-card-label-cell">
                  {props.renderLabel(labelRow, rowIndex, rowModel.getRowKey(rowIndex))}
                </div>
              </div>
            );
          }
          const row = rowModel.getRow(rowIndex) as T | undefined;
          if (row === undefined) {
            return props.skeleton ? (
              <div key={`s:${rowIndex}`} {...common} aria-busy="true" className="ssg-card ssg-card--skeleton">
                <div role="gridcell" className="ssg-card-cell">
                  <span className="ssg-card-skeleton" aria-hidden="true" />
                </div>
              </div>
            ) : null;
          }
          const rowKey = rowModel.getRowKey(rowIndex) ?? rowIndex;
          const checked = props.isRowChecked?.(rowKey);
          const treeRow = rowModel.getTreeRow?.(rowIndex);
          return (
            <div
              key={`r:${typeof rowKey}:${String(rowKey)}`}
              {...common}
              data-row-key={String(rowKey)}
              aria-selected={checked}
              aria-level={treeRow && treeRow.level + 1}
              aria-expanded={treeRow?.hasChildren ? treeRow.open : undefined}
              aria-posinset={treeRow?.posInSet}
              aria-setsize={treeRow?.setSize}
              className={cx(
                'ssg-card',
                isActive && 'ssg-card--active',
                checked && 'ssg-card--checked',
                treeRow?.matched === false && 'ssg-card--unmatched',
                rowModel.getRemovedRow?.(rowIndex) !== undefined && 'ssg-card--removed',
              )}
            >
              {renderCard(row, rowIndex, rowKey, checked)}
            </div>
          );
        })}
      </div>
    </div>
  );
}