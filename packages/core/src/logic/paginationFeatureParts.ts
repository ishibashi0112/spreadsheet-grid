// 追加(後から読む入口 2026-12-17): ページ送りの機能の部品(engine/paginationController・ページ送りの部品 GridPager・React 版と
//   Solid 版の features/pagination)だけが使う関数です(既定・設定の読み方・ページの窓・ページ送りの並び)。logic/pagination から
//   分けました。本体(ページの包み・選択の番号・読み込み中の骨組み)は pagination を使い、ここは後から読む入口 /lazy では
//   ページ送りを書いた表のときだけ読み込まれます。
import type { GridPageInfo, GridPaginationOptions } from '../model/gridTypes.unbound';
import { formatLocaleText } from './localeTextFilters';
import type { FeatureLocaleText } from './localeText';
import type { DEFAULT_PAGINATION_LOCALE_TEXT } from './localeTextOptionalFeatures';
import type { PageWindow } from './pagination';

// 1 ページの行の数の既定(AG Grid と MUI X の既定は 100。見本の A で決めた 50 にしています)と、「表示件数」の既定の選択肢。
export const DEFAULT_PAGE_SIZE = 50;


export const DEFAULT_PAGE_SIZE_OPTIONS: readonly number[] = [20, 50, 100];

export type ResolvedPaginationOptions = {
  // pagination.pageSize(正の整数に直した値。無ければ既定 50)。
  pageSize: number;
  // 「表示件数」の選択肢(false / autoPageSize は空 = 出さない)。
  pageSizeOptions: readonly number[];
  autoPageSize: boolean;
};

// 正の整数に直します(小数は切り捨て、1 未満・数でないものは fallback)。
export const normalizePageSize = (value: unknown, fallback: number): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const size = Math.floor(value);
  return size >= 1 ? size : fallback;
};

// pagination prop を解決します(false / undefined は null = ページ送りなし)。
export const resolvePaginationOptions = (
  pagination: boolean | GridPaginationOptions | null | undefined,
): ResolvedPaginationOptions | null => {
  if (pagination === undefined || pagination === null || pagination === false) {
    return null;
  }
  const options: GridPaginationOptions = pagination === true ? {} : pagination;
  const pageSize = normalizePageSize(options.pageSize, DEFAULT_PAGE_SIZE);
  const autoPageSize = options.autoPageSize === true;
  const rawOptions = options.pageSizeOptions;
  let pageSizeOptions: readonly number[];
  if (autoPageSize || rawOptions === false) {
    pageSizeOptions = [];
  } else {
    const source = rawOptions ?? DEFAULT_PAGE_SIZE_OPTIONS;
    // 正の整数だけを小さい順に、重ねずに並べます。
    const unique = new Set<number>();
    for (const value of source) {
      const size = normalizePageSize(value, 0);
      if (size > 0) {
        unique.add(size);
      }
    }
    pageSizeOptions = [...unique].sort((a, b) => a - b);
  }
  return { pageSize, pageSizeOptions, autoPageSize };
};

// 行の数・ページ・1 ページの行の数から今のページを決めます(ページは範囲の中へ寄せる。行が無いときもページは 1 つ)。
export const resolvePageWindow = (rowCount: number, page: number, pageSize: number): PageWindow => {
  const size = normalizePageSize(pageSize, DEFAULT_PAGE_SIZE);
  const rows = Math.max(0, Math.floor(rowCount));
  const pageCount = Math.max(1, Math.ceil(rows / size));
  const requested = Number.isFinite(page) ? Math.floor(page) : 0;
  const current = Math.min(Math.max(requested, 0), pageCount - 1);
  const firstRow = current * size;
  return {
    page: current,
    pageCount,
    pageSize: size,
    rowCount: rows,
    firstRow,
    count: Math.max(0, Math.min(size, rows - firstRow)),
  };
};

// 公開の形(count を落とす)。
export const toGridPageInfo = (window: PageWindow): GridPageInfo => ({
  page: window.page,
  pageCount: window.pageCount,
  pageSize: window.pageSize,
  rowCount: window.rowCount,
  firstRow: window.firstRow,
});

export const isSamePageWindow = (a: PageWindow | null, b: PageWindow | null): boolean =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.page === b.page &&
    a.pageCount === b.pageCount &&
    a.pageSize === b.pageSize &&
    a.rowCount === b.rowCount &&
    a.firstRow === b.firstRow &&
    a.count === b.count &&
    a.provisional === b.provisional &&
    a.keptPage === b.keptPage);

// ページの中の番号 → 全ページの通し番号(ページ送りが無い行モデルはそのまま)。
export const toAbsoluteRow = (rowModel: { readonly pageStart?: number | undefined }, row: number): number =>
  row + (rowModel.pageStart ?? 0);

// ページのボタンの並び(0 始まりのページ番号。null = 「…」)。MUI の Pagination と同じく、端の 1 つ・今のページの前後 1 つを出し、
//   ページが 7 つより多いときはいつも 7 つの枠にします(押すたびにボタンの位置がずれないように)。
export const resolvePagerItems = (page: number, pageCount: number): (number | null)[] => {
  const count = Math.max(1, Math.floor(pageCount));
  const current = Math.min(Math.max(Math.floor(page), 0), count - 1);
  if (count <= 7) {
    return Array.from({ length: count }, (_, index) => index);
  }
  const last = count - 1;
  if (current <= 3) {
    return [0, 1, 2, 3, 4, null, last];
  }
  if (current >= last - 3) {
    return [0, null, last - 4, last - 3, last - 2, last - 1, last];
  }
  return [0, null, current - 1, current, current + 1, null, last];
};

// 自動のページの大きさ(本体の見える高さに収まる行の数。少なくとも 1)。高さが決まらない間は null。
export const resolveAutoPageSize = (bodyHeight: number, rowHeight: number): number | null => {
  if (!(bodyHeight > 0) || !(rowHeight > 0)) {
    return null;
  }
  return Math.max(1, Math.floor(bodyHeight / rowHeight));
};

// 「表示件数」の選ぶ欄の数(選択肢に今の大きさが無ければ足して小さい順に。pageSize: 25 と既定の [20, 50, 100] など)。
export const resolvePageSizeChoices = (options: readonly number[], current: number): readonly number[] =>
  options.length === 0 || options.includes(current) ? options : [...options, current].sort((a, b) => a - b);

// 「{from}–{to} / {total} 行」の値(1 始まり。行が無いときは null = pageRangeEmpty)。
export const resolvePageRangeValues = (
  info: Pick<GridPageInfo, 'firstRow' | 'pageSize' | 'rowCount'>,
): { from: number; to: number; total: number } | null =>
  info.rowCount <= 0
    ? null
    : {
        from: info.firstRow + 1,
        to: Math.min(info.firstRow + info.pageSize, info.rowCount),
        total: info.rowCount,
      };

// 追加(1.15.0 の実アプリの点検 PG2-04 / PG3-02): ページ送りの幅をページで変えないための見本の文字(行の範囲と「3 / 25」の
//   一番長い形 = 数字は等幅なので、どれも行の数・ページの数の桁にそろえた形)と、番号のボタンの桁(ページの数の桁)。
//   ページ送りの部品は、見本の文字を見えない形で重ねて幅を取ります。
export const resolvePagerSizerTexts = (
  info: Pick<GridPageInfo, 'pageCount' | 'rowCount'>,
  texts: Pick<FeatureLocaleText<typeof DEFAULT_PAGINATION_LOCALE_TEXT>, 'pageRange' | 'pageRangeEmpty' | 'pageOfPages'>,
): { range: string; status: string; digits: number } => {
  const pageCount = Math.max(1, Math.floor(info.pageCount));
  const total = Math.max(0, Math.floor(info.rowCount));
  return {
    range: total <= 0 ? texts.pageRangeEmpty : formatLocaleText(texts.pageRange, { from: total, to: total, total }),
    status: formatLocaleText(texts.pageOfPages, { page: pageCount, pageCount }),
    digits: String(pageCount).length,
  };
};