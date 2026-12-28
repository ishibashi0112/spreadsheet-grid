// 分離(/lazy の初回を軽くする 2026-12-28): 適用中のフィルターの一覧・「フィルターを追加」の候補・対象列へのジャンプの中身です。
//   features/filtering の useFilterManagement から関数へ出しました(/lazy では後から読む)。
import { ownValue } from '@ishibashi0112/spreadsheet-grid-core/internal/utils/ownValue';
import { findCardListAnchor } from '@ishibashi0112/spreadsheet-grid-core/internal/utils/cardListAnchor';
import { isActiveColumnFilterValue } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/filtering';
import {
  createColumnFilterDescribeOptions,
  describeColumnFilterValue,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/filterSummary';
import { formatLocaleText, type FeatureLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeText';
import type { DEFAULT_FILTERING_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextFeatures';
import { computeSinglePaneColumnExtent } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/geometry';
import { GROUP_AUTO_COLUMN_KEY } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/grouping';
import { computeHorizontalScrollTarget } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/scrollTargets';
import { isInsideDetailCardOf } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/detailRow';
import type { FilterManagementAddableColumn, FilterManagementEntry } from '../view/FilterManagementPanel';
import type { GridColumn } from '../model/gridTypes';
import type { FilterManagementFeatureArgs } from './types';

type FilteringTexts = FeatureLocaleText<typeof DEFAULT_FILTERING_LOCALE_TEXT>;

const toGroupColumnKeys = (groupColumns: readonly { key: string }[] | undefined) =>
  new Set((groupColumns ?? []).map((column) => column.key));

// 追加(FM-1): パネルへ渡す「適用中フィルター」一覧です。可視列(視覚順)→ 非表示列
//   (columns 定義順)の順で、isActiveColumnFilterValue な値だけを載せます。非表示列も
//   出すのは「見えない列に絞り込みが残っている」という発見性の穴を塞ぐのが本機能の主目的
//   のためです(非表示列はジャンプ先が無いため ✎ 不可・× のみ可 = isHidden で view が判別)。
export type FilterManagerEntriesArgs<T extends object> = Pick<
  FilterManagementFeatureArgs<T>,
  'columns' | 'orderedColumns' | 'columnFilters' | 'groupColumns' | 'localeTexts' | 'columnTitles'
>;

export const buildFilterManagerEntries = <T extends object,>({
  columns,
  orderedColumns,
  columnFilters,
  groupColumns,
  localeTexts,
  columnTitles,
}: FilterManagerEntriesArgs<T>): FilterManagementEntry[] => {
  const groupColumnKeys = toGroupColumnKeys(groupColumns);
  const entries: FilterManagementEntry[] = [];
  const pushEntry = (column: GridColumn<T>, isHidden: boolean, isGrouped = false) => {
    const value = ownValue(columnFilters, column.key);
    if (!value || !isActiveColumnFilterValue(value)) {
      return;
    }
    entries.push({
      columnKey: column.key,
      title: columnTitles?.get(column.key) ?? (column.title || column.key),
      // 変更(preset-opt): dateSet はカスタムプリセットのラベル逆引き用に列のプリセット
      //   構成を渡します(他 kind は未使用のため従来どおり)。
      // 変更(dogfood DU-07): select / set の値はラベルで、数値の条件は列の valueFormatter で出します
      //   (チップバーとフィルターの管理が共有)。
      summaryText: describeColumnFilterValue(value, createColumnFilterDescribeOptions(column, localeTexts)),
      isHidden,
      isGrouped,
    });
  };
  const shownKeys = new Set<string>();
  for (const column of orderedColumns) {
    shownKeys.add(column.key);
    pushEntry(column, false);
  }
  // 変更(1.0 前の最終チェック FC-08 の見直し): 表示から外れている列は visible: false の列だけでなく、グルーピング中の
  //   グループ元列も含めます(グループ元列のフィルターは効くので、出さないと外す手段が無い)。
  // 変更(段階 2 DU-11): グループ元の列は「(グループ化中)」として ✎ で開けます(自動グループ列の見出しの下)。
  for (const column of columns) {
    if (!shownKeys.has(column.key)) {
      const isGrouped = groupColumnKeys.has(column.key);
      pushEntry(column, !isGrouped, isGrouped);
    }
  }
  return entries;
};

// 追加(FM-1): 「フィルターを追加」の候補列です(可視・filterType あり・未適用)。
//   非表示列は除外します(追加 = ✎ と同じ「ジャンプ + popover」で、非表示列は開けないため)。
//   filterType 条件は列メニューの「フィルター…」項目(canFilter)と同じ規約です。
// 変更(段階 2 DU-11): 行グルーピング中はグループ元の列も候補に入れます(「地域(グループ化中)」。選ぶと自動グループ列の
//   見出しの下に開く)。これまでは画面から足す入口が無く、applyState でしか掛けられなかった。
export type FilterManagerAddableColumnsArgs<T extends object> = Pick<
  FilterManagementFeatureArgs<T>,
  'visibleColumns' | 'columnFilters' | 'groupColumns' | 'localeTexts' | 'columnTitles'
>;

export const buildFilterManagerAddableColumns = <T extends object,>({
  visibleColumns,
  columnFilters,
  groupColumns,
  localeTexts,
  columnTitles,
}: FilterManagerAddableColumnsArgs<T>): FilterManagementAddableColumn[] => {
  const groupColumnKeys = toGroupColumnKeys(groupColumns);
  return [...visibleColumns, ...(groupColumns ?? [])]
    .filter(
      (column) =>
        Boolean(column.filterType) &&
        !isActiveColumnFilterValue(ownValue(columnFilters, column.key)),
    )
    .map((column) => ({
      key: column.key,
      title: groupColumnKeys.has(column.key)
        ? formatLocaleText((localeTexts as FilteringTexts).groupedColumnTitle, { column: column.title || column.key })
        : (columnTitles?.get(column.key) ?? (column.title || column.key)),
    }));
};

// 追加(FM-1): 対象列まで横スクロールしてからフィルター popover を開きます(パネルの
//   ✎ 編集 / フィルターを追加)。openColumnFilterPopover は anchor(ヘッダーセル
//   data-ssg-col-key)を開いた時点の DOM から解決するため、列仮想化で対象列が未描画の
//   まま開くと layout=null で表示されません。そこで
//     ① 横スクロール(center ペインのみ。固定列は常時可視のためスクロール不要)
//     ② rAF リトライ(上限 8 フレーム)でヘッダーセルの出現を待つ
//     ③ open + ジャンプ先ヘッダーのフラッシュ(ssg-header-cell--jump-flash)
//   の順に組み立てます。リトライは上限付きの有限ループでゾンビ化しません(13-B3-7 の
//   自己停止ガードと同趣旨)。上限まで出現しなければ開かず終了します(非表示化直後など。
//   無表示 popover 状態を作らないため)。
export type JumpToColumnFilterArgs<T extends object> = Pick<
  FilterManagementFeatureArgs<T>,
  | 'scrollContainerRef'
  | 'gridRootRef'
  | 'orderedColumns'
  | 'groupColumns'
  | 'paneLayout'
  | 'leftPaneTotalWidth'
  | 'centerLeadingWidth'
  | 'rightPaneTotalWidth'
  | 'openColumnFilterPopover'
>;

export const jumpToColumnFilter = <T extends object,>(
  {
    scrollContainerRef,
    gridRootRef,
    orderedColumns,
    groupColumns,
    paneLayout,
    leftPaneTotalWidth,
    centerLeadingWidth,
    rightPaneTotalWidth,
    openColumnFilterPopover,
  }: JumpToColumnFilterArgs<T>,
  columnKey: string,
): void => {
  const el = scrollContainerRef.current;
  // 追加(段階 2 DU-11): グループ元の列は表示から外れているので、自動グループ列へスクロールしてその見出しの下に開きます。
  const groupColumn = groupColumns?.find((candidate) => candidate.key === columnKey);
  const anchorKey = groupColumn ? GROUP_AUTO_COLUMN_KEY : columnKey;
  const colIndex = orderedColumns.findIndex(
    (column) => column.key === anchorKey,
  );
  if (colIndex < 0) {
    return;
  }
  const column = groupColumn ?? orderedColumns[colIndex];
  if (el) {
    const single = computeSinglePaneColumnExtent(paneLayout, colIndex);
    if (single && single.pane === 'center') {
      const target = computeHorizontalScrollTarget({
        cellLeft:
          leftPaneTotalWidth + centerLeadingWidth + single.extent.start,
        cellWidth: single.extent.width,
        leftPaneWidth: leftPaneTotalWidth,
        rightPaneWidth: rightPaneTotalWidth,
        viewportWidth: el.clientWidth,
        currentScrollLeft: el.scrollLeft,
        align: 'auto',
        maxScrollLeft: el.scrollWidth - el.clientWidth,
      });
      if (target !== el.scrollLeft) {
        el.scrollTo({ left: target, behavior: 'auto' });
      }
    }
  }
  const findHeaderCell = (): HTMLElement | null => {
    const root = gridRootRef.current;
    const cells = root?.querySelectorAll<HTMLElement>('[data-ssg-col-key]');
    if (!root || !cells) {
      return null;
    }
    return (
      Array.from(cells).find(
        (cell) =>
          cell.dataset.ssgColKey === anchorKey &&
          // 追加(detail ④): 展開行カード内にネストしたグリッドの同名列は対象外です。
          !isInsideDetailCardOf(root, cell),
      ) ?? null
    );
  };
  const tryOpen = (attempt: number) => {
    // unmount 後の遅延実行ガードです(root が消えていたら何もしません)。
    if (!gridRootRef.current) {
      return;
    }
    const cell = findHeaderCell();
    if (cell === null) {
      // 追加(2.10.0 / カード表示): 列見出しの無い一覧では、待たずに一覧の上へ開きます(光らせる見出しも無い)。
      if (findCardListAnchor(gridRootRef.current) !== null) {
        openColumnFilterPopover(column);
      } else if (attempt < 8) {
        requestAnimationFrame(() => tryOpen(attempt + 1));
      }
      return;
    }
    openColumnFilterPopover(column);
    // ジャンプ先の視認補助フラッシュです。React はヘッダーセルの className prop が
    //   変化したときだけ属性を書き戻すため、直付けクラスは通常アニメ完了まで残ります
    //   (途中で hover 等により書き戻されても視認補助が早く消えるだけで実害なし)。
    cell.classList.remove('ssg-header-cell--jump-flash');
    // 追加(1.0 前の最終チェック FC-29): モーションを止めているときは付けません(CSS でも止める。animationend が来ず残るため)。
    if (cell.closest('.ssg-motion-off') !== null) {
      return;
    }
    // reflow を挟み、連続ジャンプでも再アニメーションさせます。
    void cell.offsetWidth;
    cell.classList.add('ssg-header-cell--jump-flash');
    cell.addEventListener(
      'animationend',
      () => {
        cell.classList.remove('ssg-header-cell--jump-flash');
      },
      { once: true },
    );
  };
  requestAnimationFrame(() => {
    tryOpen(0);
  });
};