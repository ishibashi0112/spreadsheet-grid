// 追加(2.10.0 / カード表示 view="cards"): 同じ表の行を、横長の行の代わりにカードで描く一覧です(React 版の view/CardViewLayer.tsx と
//   同じ DOM と class)。行モデル・縦の仮想化・セルの中身の描画は表のものをそのまま使います(絞り込み・並べ替え・検索・ページ送り・
//   元に戻すは表と同じ状態)。何を並べるかは core logic/cardView。表の role(grid / treegrid)のまま、カード 1 枚を 1 行として
//   読ませます。押すボタンはカードの下に敷き、中身は上に重ねます(中身にボタンやリンクを置いても入れ子にならない)。
//   カードはキー(行のキー)で対応づけ、位置・値・印は読んだときに引きます(並べ替えや編集ではカードを作り直さない)。
import { createEffect, createMemo, For, Match, Show, Switch } from 'solid-js';
import type { JSX } from '@solidjs/web';
import type { GridTreeRow } from '@ishibashi0112/spreadsheet-grid-core';
import {
  countUnsavedCardCells,
  resolveCardLayout,
  resolveCardText,
  warnUnknownCardKeys,
  type CardLayout,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/cardView';
import type { FindIndex } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/find';
import { formatLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeText';
import type { DEFAULT_CARD_VIEW_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextOptionalFeatures';
import { useFeatureLocaleText } from '../context/localeText';
import type {
  GridCardContext,
  GridCardViewOptions,
  GridColumn,
  GridGroupRow,
  GridRowKey,
  RowModel,
} from '../model/gridTypes';
import { createHeldValue } from '../primitives/heldValue';
import { controlledToggle } from '../primitives/inputValue';
import { px } from '../primitives/style';
import { createLabelRowRenderContext, type GridLabelRowRenderContent } from './GridBodyLabelRow';
import { sameTreeRow, type GridBodyRowItem, type GridCellContentContext, type GridUnsavedTracking } from './GridBodyLayer';
import type { GridTreeCellPrefixProps } from './GridTreeCell';

export type CardViewLayerProps<T extends object> = {
  rowModel: RowModel<T>;
  // 描く行(表の本体の行と同じ項目)。
  rows: readonly GridBodyRowItem[];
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
  TreePrefix: ((props: GridTreeCellPrefixProps) => JSX.Element) | undefined;
  onTreeToggle: (rowKey: GridRowKey, open: boolean) => void;
  // 変更の追跡(控えが変わるたびに新しいオブジェクト = カードが数え直す)。
  unsavedTracking: GridUnsavedTracking<T> | undefined;
  isRowChecked: ((rowKey: GridRowKey) => boolean) | undefined;
  onToggleChecked: (rowIndex: number) => void;
  separator: string;
  // セル内検索の当たり(通し番号の行 × 列)と、今の当たりの番号。
  findIndex: FindIndex;
  findCurrentIndex: number | null;
  renderLabel: GridLabelRowRenderContent<T> | null;
  renderCellContent: (row: () => T, column: GridColumn<T>, cell: GridCellContentContext) => JSX.Element;
  onOpen: (rowKey: GridRowKey) => void;
  // カードを押したときのフォーカス(表の根へ)。
  focusGrid: () => void;
};

const INTERACTIVE = 'a[href], input, select, textarea, button:not(.ssg-card-button), [contenteditable="true"]';

export function CardViewLayer<T extends object>(props: CardViewLayerProps<T>) {
  const layout = createMemo(() => resolveCardLayout(props.visibleColumns, props.options));
  const pageStart = createMemo(() => props.rowModel.pageStart ?? 0);
  // cardView に書いた列の打ち間違いを開発時に知らせる(本番では core の関数が何もしない)。
  createEffect(
    () => [props.options, props.columns] as const,
    ([options, columns]) => warnUnknownCardKeys(options, columns),
    { name: 'warnUnknownCardKeys' },
  );

  // キーボードの相手は表の根のまま(押したボタンへ移さない)。中身のボタンや入力欄を押したときはブラウザに任せます。
  const handleMouseDown = (event: MouseEvent) => {
    const target = event.target as Element;
    if (event.button === 0 && (target.closest('.ssg-card-check') !== null || target.closest(INTERACTIVE) === null)) {
      event.preventDefault();
      props.focusGrid();
    }
  };

  return (
    // キーボードの操作は表の根が受けます(ここはマウスで押したときのフォーカスだけ)。
    <div class="ssg-card-list" role="rowgroup" style={{ height: px(props.physicalHeight) }} onMouseDown={handleMouseDown}>
      <div role="presentation" style={{ transform: props.transform }}>
        <For each={props.rows} keyed={(item) => item.key}>
          {(item) => <Card<T> item={item()} layer={props} layout={layout()} pageStart={pageStart()} />}
        </For>
      </div>
    </div>
  );
}

type CardProps<T extends object> = {
  item: GridBodyRowItem;
  layer: CardViewLayerProps<T>;
  layout: CardLayout<T>;
  pageStart: number;
};

// 一覧の 1 枚(データ行・グループの見出し・ラベル行・読み込み中の行)。
function Card<T extends object>(props: CardProps<T>) {
  const model = () => props.layer.rowModel;
  const rowIndex = createMemo(() => props.item.index);
  const group = createMemo(() => model().getGroupRow?.(rowIndex()));
  const label = createMemo(() => model().getLabelRow?.(rowIndex()));
  const row = createMemo(() => model().getRow(rowIndex()) as T | undefined);
  const kind = createMemo(() =>
    group() ? 'group' : label() ? 'label' : row() !== undefined ? 'data' : props.item.skeleton ? 'skeleton' : 'none',
  );
  const isData = createMemo(() => kind() === 'data');
  const rowKey = createMemo((): GridRowKey => model().getRowKey(rowIndex()) ?? rowIndex());
  const checked = createMemo(() => (isData() ? props.layer.isRowChecked?.(rowKey()) : undefined));
  const treeRow = createMemo(() => (isData() ? model().getTreeRow?.(rowIndex()) : undefined), { equals: sameTreeRow });
  const removed = createMemo(() => isData() && model().getRemovedRow?.(rowIndex()) !== undefined);
  const isActive = createMemo(() => props.layer.activeRow === rowIndex());
  const heldGroup = createHeldValue(group);
  const heldLabel = createHeldValue(label);
  const heldRow = createHeldValue(row);
  return (
    <Show when={kind() !== 'none'}>
      <div
        role="row"
        aria-rowindex={props.pageStart + rowIndex() + 1}
        id={isActive() ? props.layer.activeDomId : undefined}
        data-row-index={rowIndex()}
        data-row-key={isData() ? String(rowKey()) : undefined}
        aria-busy={kind() === 'skeleton' ? 'true' : undefined}
        aria-selected={toAria(checked())}
        aria-level={treeRow() && treeRow()!.level + 1}
        aria-expanded={treeRow()?.hasChildren ? toAria(treeRow()?.open) : undefined}
        aria-posinset={treeRow()?.posInSet}
        aria-setsize={treeRow()?.setSize}
        class={[
          'ssg-card',
          {
            'ssg-card--group': kind() === 'group',
            'ssg-card--label': kind() === 'label',
            'ssg-card--skeleton': kind() === 'skeleton',
            'ssg-card--active': isActive() && kind() !== 'skeleton',
            'ssg-card--checked': checked() === true,
            'ssg-card--unmatched': treeRow()?.matched === false,
            'ssg-card--removed': removed(),
          },
        ]}
        style={{ height: px(props.item.size ?? props.layer.rowHeight), transform: `translateY(${props.item.start}px)` }}
      >
        <Switch>
          <Match when={kind() === 'data'}>
            <CardRow<T>
              layer={props.layer}
              layout={props.layout}
              row={heldRow()}
              rowKey={rowKey()}
              rowIndex={rowIndex()}
              pageStart={props.pageStart}
              isActive={isActive()}
              checked={checked()}
              treeRow={treeRow()}
              removed={removed()}
            />
          </Match>
          <Match when={kind() === 'group'}>
            <CardGroup
              group={heldGroup()}
              open={props.layer.collapsedGroupKeys?.has(heldGroup().groupKey) !== true}
              onToggle={(groupKey) => props.layer.onGroupToggle(groupKey)}
            />
          </Match>
          <Match when={kind() === 'label'}>
            <div role="gridcell" class="ssg-card-label-cell">
              <CardLabel<T>
                context={createLabelRowRenderContext<T>(heldLabel, () => props.pageStart + rowIndex(), rowKey)}
                render={props.layer.renderLabel}
              />
            </div>
          </Match>
          <Match when={kind() === 'skeleton'}>
            <div role="gridcell" class="ssg-card-cell">
              <span class="ssg-card-skeleton" aria-hidden="true" />
            </div>
          </Match>
        </Switch>
      </div>
    </Show>
  );
}

const toAria = (value: boolean | undefined): 'true' | 'false' | undefined =>
  value === undefined ? undefined : value ? 'true' : 'false';

function CardLabel<T extends object>(props: {
  context: ReturnType<typeof createLabelRowRenderContext<T>>;
  render: GridLabelRowRenderContent<T> | null;
}) {
  return <>{props.render?.(props.context)}</>;
}

function CardGroup(props: { group: GridGroupRow; open: boolean; onToggle: (groupKey: string) => void }) {
  return (
    <div role="gridcell" class="ssg-card-group-cell" style={{ 'padding-inline-start': px(props.group.level * 16) }}>
      <button
        type="button"
        tabindex={-1}
        class="ssg-card-button"
        aria-label={props.group.label}
        aria-expanded={props.open ? 'true' : 'false'}
        onClick={() => props.onToggle(props.group.groupKey)}
      />
      <span class="ssg-card-content">
        <span class={['ssg-card-group-mark', { 'ssg-card-group-mark--open': props.open }]} aria-hidden="true" />
        <span class="ssg-card-group-label">{props.group.label}</span>
        <small>{props.group.leafCount}</small>
      </span>
    </div>
  );
}

type CardRowProps<T extends object> = {
  layer: CardViewLayerProps<T>;
  layout: CardLayout<T>;
  row: T;
  rowKey: GridRowKey;
  // ページの中の番号と、今のページの先頭の通し番号。
  rowIndex: number;
  pageStart: number;
  isActive: boolean;
  // 行選択のチェック(無い表では undefined)。
  checked: boolean | undefined;
  treeRow: GridTreeRow | undefined;
  // 差分の表示の消えた行か(開けない)。
  removed: boolean;
};

function CardRow<T extends object>(props: CardRowProps<T>) {
  const texts = useFeatureLocaleText<typeof DEFAULT_CARD_VIEW_LOCALE_TEXT>();
  const text = (key: string): string =>
    resolveCardText(props.layout.byKey.get(key), props.row, props.treeRow, props.layer.separator);
  const cell = (key: string): JSX.Element => <CardCell<T> card={props} columnKey={key} />;
  const open = () => props.layer.onOpen(props.rowKey);
  const unsavedCount = createMemo(() =>
    countUnsavedCardCells(props.row, props.layer.unsavedTracking?.getUnsavedCells(props.rowKey), props.layout.byKey),
  );
  const titleKey = createMemo(() => props.layout.title?.column.key);
  const titleText = createMemo(() => {
    const key = titleKey();
    return key === undefined ? '' : text(key);
  });
  const label = createMemo(() =>
    titleText().trim() === '' ? String(props.pageStart + props.rowIndex + 1) : titleText(),
  );

  // renderCard の文脈は読んだときに引く形(renderCell と同じ)。関数の本体で読んだ値が変わったときだけ中身を作り直します。
  const context: GridCardContext<T> = {
    get row() {
      return props.row;
    },
    get rowKey() {
      return props.rowKey;
    },
    get rowIndex() {
      return props.pageStart + props.rowIndex;
    },
    get isActive() {
      return props.isActive;
    },
    get isSelected() {
      return props.checked === true;
    },
    get unsavedCount() {
      return unsavedCount();
    },
    text,
    cell,
    open,
  };
  const custom = createMemo(() => props.layer.options.renderCard?.(context));
  const isCustom = createMemo(() => custom() !== undefined && custom() !== null);

  return (
    <>
      <Show when={props.checked !== undefined}>
        <div role="gridcell">
          <label class="ssg-card-check">
            <input
              type="checkbox"
              tabindex={-1}
              checked={props.checked === true}
              aria-label={formatLocaleText(texts().cardSelect, { title: label() })}
              onChange={controlledToggle(
                () => false,
                () => props.layer.onToggleChecked(props.rowIndex),
              )}
            />
          </label>
        </div>
      </Show>
      <div role="gridcell" class="ssg-card-cell">
        <Show when={!props.removed}>
          <button
            type="button"
            tabindex={-1}
            class="ssg-card-button"
            aria-label={formatLocaleText(texts().cardOpen, { title: label() })}
            onClick={open}
          />
        </Show>
        <div class="ssg-card-content">
          <Show when={props.layer.TreePrefix} keyed>
            {(TreePrefix) => (
              <Show when={props.treeRow}>
                {(tree) => (
                  <TreePrefix
                    level={tree().level}
                    hasChildren={tree().hasChildren}
                    open={tree().open}
                    rowLabel={titleText()}
                    rowNumber={props.pageStart + props.rowIndex + 1}
                    onToggle={(next) => props.layer.onTreeToggle(props.rowKey, next)}
                  />
                )}
              </Show>
            )}
          </Show>
          <Show when={!isCustom()} fallback={custom()}>
            <span class="ssg-card-main">
              <span class="ssg-card-title">
                <Show when={titleKey()} keyed>
                  {(key) => cell(key)}
                </Show>
              </span>
              <Show when={props.layout.subtitle.length > 0}>
                <span class="ssg-card-line">
                  <For each={props.layout.subtitle} keyed={(entry) => entry.column.key}>
                    {(entry) => <span>{cell(entry().column.key)}</span>}
                  </For>
                </span>
              </Show>
              <For each={props.layout.details} keyed={(entry) => entry.column.key}>
                {(entry) => (
                  <Show when={text(entry().column.key) !== ''}>
                    <span class="ssg-card-line">
                      <span>{cell(entry().column.key)}</span>
                    </span>
                  </Show>
                )}
              </For>
            </span>
            <Show when={props.layout.value?.column.key} keyed>
              {(key) => <span class="ssg-card-value">{cell(key)}</span>}
            </Show>
          </Show>
        </div>
        <Show when={unsavedCount() > 0}>
          <span class="ssg-card-unsaved" role="img" aria-label={formatLocaleText(texts().cardUnsaved, { count: unsavedCount() })} />
        </Show>
      </div>
    </>
  );
}

// カードの中の列の値(表のセルの中身と同じ描画)。見えていない列は何も描きません。
function CardCell<T extends object>(props: { card: CardRowProps<T>; columnKey: string }) {
  const entry = createMemo(() => props.card.layout.byKey.get(props.columnKey));
  const column = createMemo(() => entry()?.column);
  const row = () => props.card.row;
  // この行の当たり。今の当たりの番号は、当たりのある行だけが読みます(次へ進むたびにすべてのカードが見直さない)。
  const rowMatches = createMemo(() => props.card.layer.findIndex.get(props.card.rowIndex + props.card.pageStart));
  const state: GridCellContentContext = {
    isActive: false,
    isSelected: false,
    isEditing: false,
    readOnly: true,
    get rowIndex() {
      return props.card.rowIndex;
    },
    get colIndex() {
      return entry()?.colIndex ?? -1;
    },
    get sourceRowIndex() {
      // 差分の表示の消えた行は今の rows に無い(表の行と同じ -1)。
      return props.card.removed ? -1 : (props.card.layer.rowModel.getSourceIndex(props.card.rowIndex) ?? props.card.rowIndex);
    },
    get rowKey() {
      return props.card.rowKey;
    },
    get findRanges() {
      return rowMatches()?.get(entry()?.colIndex ?? -1);
    },
    get findCurrentIndex() {
      return rowMatches() ? props.card.layer.findCurrentIndex : null;
    },
    get treeRow() {
      return props.card.treeRow;
    },
  };
  // 中身は列が替わったときだけ作り直します(値は renderCellContent の中が行を読んで追従する)。
  const content = createMemo((): JSX.Element => {
    const current = column();
    return current && props.card.layer.renderCellContent(row, current, state);
  });
  return <>{content()}</>;
}