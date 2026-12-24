// 追加(2.6.0 / カスタムした表も AI が扱えるように): 画面に見えているものと、AI エージェントの道具が読むものを比べる検査です。
//   列の `renderCell` で値と違うものを見せている・自前のボタンを置いた・自前の絞り込みを付けた、のに AI へ伝えていない所を
//   アプリのテストで見つけるために使います(`@ishibashi0112/spreadsheet-grid/testing`)。
//   比べるのは描かれている行のセルだけです(jsdom では installJsdomLayoutStubs が要る)。
import { CUSTOM_FILTER_USER_ONLY } from '../logic/gridAsk';
import { isSyntheticColumnKey } from '../logic/detailRow';
import type { GridAgentTools } from '../logic/gridAgentTools';

/** 画面と AI の見え方の違い 1 件(`findAiGaps` の結果。2.6.0 から)。 */
export type GridAiGap = {
  /** 列の key。 */
  column: string;
  /**
   * 何が伝わっていないか。
   * - `text`: AI の読む文字が画面と違う(列の `ai.read` で直す)
   * - `notReadable`: 画面にあるのに AI には読めない列(`exportable: false`。見せてよければ `ai.read`)
   * - `action`: セルの中のボタンなどの操作を AI が使えない(道具の `actions` で直す)
   * - `filter`: 自前の絞り込みを AI が使えない(列の `ai.filter` で直す)
   */
  kind: 'text' | 'notReadable' | 'action' | 'filter';
  /** 画面に見えているもの(`action` はボタンの名前、`filter` は空)。 */
  screen: string;
  /** AI の読む文字(`text` のとき)。 */
  ai: string;
  /** 見つけた最初の行のキー(`filter` には無い)。 */
  rowKey?: string | undefined;
};

export type FindAiGapsOptions = {
  /** 比べない列の key(AI に伝えないと決めた列)。 */
  ignoreColumns?: readonly string[] | undefined;
};

type ReadRowsOutput = {
  ok: boolean;
  error?: string;
  columns?: string[];
  rows?: { key: string | number | null; cells: (string | string[])[] }[];
  more?: boolean;
  notReadable?: { columns: string[] };
};

// セルの中の操作。リンク(<a>)は文字として読みます。グリッドが描いた部品(ssg- のクラス。開閉の印・チェックボックスなど)は数えません。
const CONTROLS =
  'button, input, select, textarea, [role="button"], [role="switch"], [role="checkbox"], [role="menuitem"], [role="combobox"], [role="slider"]';
const isGridPart = (element: Element) => /(?:^|\s)ssg-/u.test(element.getAttribute('class') ?? '');
const nameOf = (element: Element): string =>
  (element.getAttribute('aria-label') || element.textContent || element.getAttribute('title') || '').trim();

// 比べるための文字(全角と半角・大小・空白・区切り・通貨の記号・日付の書き方の違いは同じとみなす)。
const normalize = (text: string): string =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/(\d)\s*[-/.年月]\s*(?=\d)/gu, (match, digit: string) => (match.includes('.') ? match : digit))
    .replace(/(\d)日/gu, '$1')
    .replace(/[\s,/、・|¥$€£]/gu, '');

const NUMBER = /[-+−]?\d[\d,]*(?:\.\d+)?/gu;
// AI の読む数と、画面の数(単位・3 桁区切り・丸め・% が付いていてよい)が同じか。
const isSameNumber = (screen: string, ai: string): boolean => {
  const actual = Number(ai.replace(/,/gu, ''));
  const shown = screen.normalize('NFKC').match(NUMBER);
  if (ai.trim() === '' || Number.isNaN(actual) || shown?.length !== 1) {
    return false;
  }
  const text = (shown[0] as string).replace(/,/gu, '').replace('−', '-');
  const decimals = text.split('.')[1]?.length ?? 0;
  const isClose = (value: number) => Math.abs(value - Number(text)) <= 0.5 * 10 ** -decimals + Number.EPSILON;
  return isClose(actual) || (screen.includes('%') && isClose(actual * 100));
};
const isSameText = (screen: string, ai: string): boolean => normalize(screen) === normalize(ai) || isSameNumber(screen, ai);

// セルに見えている文字(操作を除く)。文字が無ければ、絵の読み上げの名前(aria-label / alt)。
const screenTextOf = (cell: Element): string => {
  const copy = cell.cloneNode(true) as Element;
  copy.querySelectorAll(`${CONTROLS}, script, style`).forEach((element) => element.remove());
  const text = (copy.textContent ?? '').trim();
  if (text !== '') {
    return text;
  }
  return [...copy.querySelectorAll('[aria-label], img[alt]')]
    .map((element) => (element.getAttribute('aria-label') || element.getAttribute('alt') || '').trim())
    .filter((name) => name !== '')
    .join(' ');
};

// 追加(2.7.1): 何も描いていないセルか(文字も操作も絵も無い。グリッドの描いた部品のあるセルは数えない)。
const isBlankCell = (cell: Element): boolean =>
  screenTextOf(cell) === '' &&
  cell.querySelector(`${CONTROLS}, svg, img, canvas, picture, video, progress, meter`) === null &&
  ![...cell.querySelectorAll('*')].some((element) => isGridPart(element) || (element as HTMLElement).style?.cssText);

const ROWS_PER_CALL = 100;

/**
 * 画面に見えている表と、AI エージェントの道具が読むものを比べて、伝わっていない所を返します(2.6.0 から)。
 * 空の配列なら、描かれている行に違いはありません。列と種類(操作は名前)ごとに最初の 1 件だけを返します。
 *
 * `tools` は `readRows` を許した道具(`useGridAgentTools` / `createGridAgentTools` の戻り値)。セルが 1 つも描かれて
 * いなければ投げます(jsdom では先に `installJsdomLayoutStubs()`)。
 */
export const findAiGaps = async (
  container: Element,
  tools: GridAgentTools,
  options: FindAiGapsOptions = {},
): Promise<GridAiGap[]> => {
  const readRows = tools.tools.find((tool) => tool.name.endsWith('_read_rows'));
  const getView = tools.tools.find((tool) => tool.name.endsWith('_get_view'));
  if (!readRows || !getView) {
    throw new Error('findAiGaps: 道具に readRows: true が要ります。 / The tools need readRows: true.');
  }
  // 描かれているセル(行のキー → セル。グリッドの合成列と、編集中のセルは除く)。
  const shown = new Map<string, HTMLElement[]>();
  for (const cell of container.querySelectorAll<HTMLElement>('[data-row-key] [data-ssg-col-key]')) {
    const rowKey = cell.closest('[data-row-key]')?.getAttribute('data-row-key');
    if (rowKey && !isSyntheticColumnKey(cell.dataset.ssgColKey ?? '')) {
      shown.set(rowKey, [...(shown.get(rowKey) ?? []), cell]);
    }
  }
  if (shown.size === 0) {
    throw new Error(
      'findAiGaps: 行が 1 つも描かれていません(jsdom では installJsdomLayoutStubs() を先に呼びます)。 / No rows are rendered (in jsdom, call installJsdomLayoutStubs() first).',
    );
  }

  const ignored = new Set(options.ignoreColumns ?? []);
  const actionTitles = tools.tools.flatMap((tool) => normalize(tool.title ?? '') || []);
  const gaps = new Map<string, GridAiGap>();
  const add = (gap: GridAiGap) => {
    const id = `${gap.column}\n${gap.kind}\n${gap.kind === 'action' ? gap.screen : ''}`;
    if (!ignored.has(gap.column) && !gaps.has(id)) {
      gaps.set(id, gap);
    }
  };

  let compared = 0;
  for (let start = 0; shown.size > 0; start += ROWS_PER_CALL) {
    const read = (await readRows.execute({ start, count: ROWS_PER_CALL, columns: null })) as ReadRowsOutput;
    if (!read.ok) {
      throw new Error(`findAiGaps: ${read.error ?? 'read_rows failed'}`);
    }
    for (const row of read.rows ?? []) {
      const rowKey = String(row.key);
      for (const cell of shown.get(rowKey) ?? []) {
        compared += 1;
        const column = cell.dataset.ssgColKey as string;
        for (const control of cell.querySelectorAll(CONTROLS)) {
          const name = nameOf(control);
          if (!isGridPart(control) && !actionTitles.some((title) => normalize(name).includes(title))) {
            add({ column, kind: 'action', screen: name, ai: '', rowKey });
          }
        }
        const screen = screenTextOf(cell);
        const index = read.columns?.indexOf(column) ?? -1;
        // 変更(2.7.1 / 2.7 の総点検 R3-18): 画面には何も出していないのに AI が文字を読むセルも知らせます。
        if (screen === '' && (index < 0 || !isBlankCell(cell))) {
          continue;
        }
        if (index < 0) {
          // columnHints で隠した列は、AI に見せないと決めた列なので数えません。
          if (read.notReadable?.columns.includes(column)) {
            add({ column, kind: 'notReadable', screen, ai: '', rowKey });
          }
          continue;
        }
        const value = row.cells[index] ?? '';
        const ai = Array.isArray(value) ? value.join('、') : value;
        if (!isSameText(screen, ai)) {
          add({ column, kind: 'text', screen, ai, rowKey });
        }
      }
      shown.delete(rowKey);
    }
    if (read.more !== true || (read.rows ?? []).length === 0) {
      break;
    }
  }
  if (compared === 0) {
    throw new Error(
      'findAiGaps: 描かれている行を道具が読めませんでした(container と tools が同じ表か確かめてください)。 / The tools read none of the rendered rows (check that container and tools are the same table).',
    );
  }

  const view = (await getView.execute({})) as { columns?: string[] };
  for (const line of view.columns ?? []) {
    if (line.includes(CUSTOM_FILTER_USER_ONLY)) {
      add({ column: /^- (.*?) "/u.exec(line)?.[1] ?? '', kind: 'filter', screen: '', ai: '' });
    }
  }
  return [...gaps.values()];
};