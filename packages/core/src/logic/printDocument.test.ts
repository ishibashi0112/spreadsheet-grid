// 追加(1.21.0 / 印刷): 印刷の表・ページ・要約の行のテストです。
import { describe, expect, it } from 'vitest';
import {
  PRINT_ROW_CLASS,
  buildPrintDocument,
  buildPrintSummary,
  buildPrintTable,
  buildPrintTableHtml,
  formatPrintDate,
  PRINT_ROW_SPAN_CHUNK,
  PRINT_SAMPLE_HEAD_ROWS,
  type PrintSource,
  type PrintSummaryInput,
} from './printDocument';
import { DEFAULT_GRID_LOCALE_TEXT } from './localeText';
import { DEFAULT_ADVANCED_FILTER_LOCALE_TEXT, DEFAULT_PRINT_LOCALE_TEXT } from './localeTextOptionalFeatures';
import { localeTextEn } from '../locales/en';
import { buildColumnGroupTree } from './columnGroups';
import type { GridColumn } from '../model/gridTypes.unbound';

type Row = { id: number; name: string; amount: number | null; area: string };

const columns: GridColumn<Row>[] = [
  { key: 'name', title: '担当', width: 80, filterType: 'text' },
  { key: 'amount', title: '金額', width: 80, align: 'right', filterType: 'number', editor: { type: 'number' } },
  { key: 'area', title: '地域', width: 80, filterType: 'set' },
];

const literal = (css: string) => (/^#[0-9a-f]{6}$/i.test(css) ? css.toLowerCase() : null);
const colors = { background: literal, text: literal };
const texts = { ...DEFAULT_GRID_LOCALE_TEXT, ...DEFAULT_ADVANCED_FILTER_LOCALE_TEXT, ...DEFAULT_PRINT_LOCALE_TEXT };

const dataRow = (row: Row, index: number, level: number | null = null) =>
  ({ kind: 'data', row, index, rowKey: row.id, level, aggregates: undefined }) as const;

const source = (rows: PrintSource<Row>['rows'], extra: Partial<PrintSource<Row>> = {}): PrintSource<Row> => ({
  columns,
  rows,
  cellSpans: [],
  unloadedRows: 0,
  rowIndexOffset: 0,
  ...extra,
});

const sato: Row = { id: 1, name: '佐藤 <A>', amount: 1200, area: '東京' };
const suzuki: Row = { id: 2, name: '鈴木', amount: null, area: '大阪' };

describe('buildPrintTableHtml', () => {
  it('見出しは <thead>(各ページに繰り返す)、セルは画面と同じ文字で、文字を逃がす', () => {
    const html = buildPrintTableHtml<Row>({ source: source([dataRow(sato, 0), dataRow(suzuki, 1)]), columnGroupTree: null, colors, texts });
    expect(html.startsWith('<table class="ssg-print-table"><thead>')).toBe(true);
    expect(html).toContain('>担当</th>');
    expect(html).toContain('>金額</th>');
    expect(html).toContain('佐藤 &lt;A&gt;');
    expect(html).toContain('>1200</td>');
    // 数の列は右寄せで折り返さない、文字の列は折り返す(Excel の書式は書かない)。
    expect(html).toMatch(/text-align:right;white-space:nowrap;'>1200</);
    expect(html).toMatch(/text-align:left;min-width:5.5em;'>佐藤/);
    expect(html).not.toContain('mso-number-format');
    expect(html.match(/<tr/g)?.length).toBe(3);
  });

  it('固定行・ラベル行(1 つの文字は幅いっぱい)・小計の行・合計行を目印のクラスで描く', () => {
    const cells = new Map([['amount', { kind: 'sum' as const, value: 1200 }]]);
    const html = buildPrintTableHtml<Row>({
      source: source([
        { kind: 'pinned', row: { id: 0, name: '目標', amount: 5000, area: '' } },
        { kind: 'label', texts: ['東日本', '', ''], full: true },
        dataRow(sato, 0),
        { kind: 'group', texts: ['東京 小計', '1200', ''] },
        { kind: 'total', cells, label: '合計' },
      ]),
      columnGroupTree: null,
      colors,
      texts,
    });
    expect(html).toContain(`<tr class="${PRINT_ROW_CLASS.pinned}">`);
    expect(html).toContain('目標');
    expect(html).toMatch(new RegExp(`<tr class="${PRINT_ROW_CLASS.label}"><td colspan="3"[^>]*>東日本</td></tr>`));
    expect(html).toMatch(new RegExp(`<tr class="${PRINT_ROW_CLASS.group}"><td[^>]*>東京 小計</td>`));
    // 合計行: 集計の無い最初の列は見出し、集計の列は値(和は見出しを付けない)。
    expect(html).toMatch(new RegExp(`<tr class="${PRINT_ROW_CLASS.total}"><td[^>]*>合計</td><td[^>]*>1,200</td><td[^>]*></td></tr>`));
  });

  it('小計の行の集計の列は合計行と同じ書式(合計以外は種類を前に)、合計行の上は太い線(セルの style)', () => {
    const aggColumns: GridColumn<Row>[] = [columns[0]!, { ...columns[1]!, aggFunc: 'avg' }, columns[2]!];
    const html = buildPrintTableHtml<Row>({
      source: source(
        [
          dataRow(sato, 0),
          { kind: 'group', texts: ['東京', '600', ''], aggregates: [undefined, 600.5, undefined] },
          { kind: 'total', cells: new Map([['amount', { kind: 'sum' as const, value: 1200 }]]), label: '合計' },
        ],
        { columns: aggColumns },
      ),
      columnGroupTree: null,
      colors,
      texts,
    });
    const group = html.match(new RegExp(`<tr class="${PRINT_ROW_CLASS.group}">(.*?)</tr>`))?.[1] ?? '';
    expect(group).toContain('>東京</td>');
    expect(group).toMatch(/text-align:right;'>平均 600\.5<\/td>/);
    const total = html.match(new RegExp(`<tr class="${PRINT_ROW_CLASS.total}">(.*?)</tr>`))?.[1] ?? '';
    expect(total.match(/border-top-width:2px;/g)?.length).toBe(3);
  });

  it('チェックボックスの列は ✓ と空(書式つきのコピーは true / false のまま)', () => {
    type CheckRow = { id: number; done: boolean };
    const checkColumns: GridColumn<CheckRow>[] = [{ key: 'done', title: '済', width: 40, editor: { type: 'checkbox' } }];
    const html = buildPrintTableHtml<CheckRow>({
      source: {
        columns: checkColumns,
        rows: [
          { kind: 'data', row: { id: 1, done: true }, index: 0, rowKey: 1, level: null, aggregates: undefined },
          { kind: 'data', row: { id: 2, done: false }, index: 1, rowKey: 2, level: null, aggregates: undefined },
        ],
        cellSpans: [],
        unloadedRows: 0,
        rowIndexOffset: 0,
      },
      columnGroupTree: null,
      colors,
      texts,
    });
    const cells = [...html.matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map((match) => match[1]);
    expect(cells).toEqual(['✓', '']);
    expect(html).not.toContain('true');
  });

  it('列のグループは見出しの段を足し、結合は rowspan、木の列は深さぶん字下げ', () => {
    const tree = buildColumnGroupTree([{ key: 'g', title: '売上', children: ['amount', 'area'] }]);
    const html = buildPrintTableHtml<Row>({
      source: source([dataRow(sato, 0, 0), dataRow({ ...sato, id: 3, name: '子' }, 1, 2)], {
        cellSpans: [{ row: 0, col: 2, rowSpan: 2, colSpan: 1 }],
      }),
      columnGroupTree: tree,
      treeColumnKey: 'name',
      colors,
      texts,
    });
    expect(html).toContain('>売上</th>');
    expect(html).toContain('rowspan="2"');
    expect(html.match(/>東京</g)?.length).toBe(1);
    expect(html).toContain('padding-left:40px');
  });
});

describe('buildPrintDocument', () => {
  it('紙の向き・題名・要約・言語と、地の色を印刷する指定', () => {
    const html = buildPrintDocument({
      table: '<table class="ssg-print-table"></table>',
      title: '売上 <2026>',
      summary: '3 行',
      orientation: 'landscape',
      lang: 'ja',
      fontFamily: 'Noto Sans JP, sans-serif',
      colors: { text: '#111111', muted: '#eeeeee', faint: null },
    });
    expect(html.startsWith('<!DOCTYPE html><html lang="ja">')).toBe(true);
    expect(html).toContain('@page { size: landscape; margin: 10mm; }');
    expect(html).toContain('print-color-adjust: exact');
    expect(html).toContain('<title>売上 &lt;2026&gt;</title>');
    expect(html).toContain('<h1 class="ssg-print-title">売上 &lt;2026&gt;</h1>');
    expect(html).toContain('<p class="ssg-print-summary">3 行</p>');
    expect(html).toContain('font-family: Noto Sans JP, sans-serif');
    expect(html).toContain('display: table-header-group');
  });

  it('題名と要約を省くと書かない・字体に記号があれば既定の字体', () => {
    const html = buildPrintDocument({
      table: '<table></table>',
      orientation: 'portrait',
      fontFamily: 'x}</style><script>',
      colors: { text: null, muted: null, faint: null },
    });
    expect(html).toContain('@page { size: portrait;');
    expect(html).not.toContain('ssg-print-title"');
    expect(html).not.toContain('<script>');
    expect(html).toContain('font-family: system-ui, sans-serif');
  });
});

describe('buildPrintSummary', () => {
  const now = new Date(2026, 11, 14, 9, 5);
  const base: PrintSummaryInput<Row> = {
    filters: { columnFilters: {}, globalText: '' },
    columns,
    globalFilter: true,
    advancedFilter: true,
    rowCount: 120,
    unloadedRows: 0,
    now,
    texts,
  };

  it('条件が無ければ行の数と印刷した日時だけ', () => {
    expect(buildPrintSummary(base)).toBe('120 行・印刷 2026-12-14 09:05');
  });

  it('列フィルター → 詳細フィルター(括弧)を「かつ」でつなぎ、検索と読み込んでいない行を足す', () => {
    expect(
      buildPrintSummary({
        ...base,
        filters: {
          columnFilters: { area: { kind: 'set', values: ['東京'] } },
          globalText: ' 佐藤 ',
          advancedFilter: {
            join: 'or',
            items: [
              { columnKey: 'name', filter: { kind: 'text', value: '佐藤' } },
              { columnKey: 'name', filter: { kind: 'text', value: '鈴木' } },
            ],
          },
        },
        unloadedRows: 40,
      }),
    ).toBe(
      '絞り込み: 地域: "東京" かつ 詳細: (担当: "佐藤" を含む または 担当: "鈴木" を含む)・検索: "佐藤"・120 行・' +
        '読み込んでいない 40 行は入っていません・印刷 2026-12-14 09:05',
    );
  });

  it('詳細フィルターの機能が無い・全体の検索が効かない表は書かない、条件が詳細フィルターだけなら括弧なし', () => {
    const advancedFilter = {
      join: 'and' as const,
      items: [{ columnKey: 'name', filter: { kind: 'text' as const, value: '佐藤' } }],
    };
    expect(
      buildPrintSummary({ ...base, advancedFilter: false, globalFilter: false, filters: { columnFilters: {}, globalText: 'x', advancedFilter } }),
    ).toBe('120 行・印刷 2026-12-14 09:05');
    expect(buildPrintSummary({ ...base, filters: { columnFilters: {}, globalText: '', advancedFilter } })).toBe(
      '絞り込み: 詳細: 担当: "佐藤" を含む・120 行・印刷 2026-12-14 09:05',
    );
  });

  it('行の数は 3 桁ごとに区切る(読み込んでいない行も)', () => {
    expect(buildPrintSummary({ ...base, rowCount: 12000, unloadedRows: 1500 })).toBe(
      '12,000 行・読み込んでいない 1,500 行は入っていません・印刷 2026-12-14 09:05',
    );
  });

  it('英語の文言', () => {
    const en = { ...texts, ...localeTextEn };
    expect(buildPrintSummary({ ...base, rowCount: 1200, texts: en })).toBe('1,200 rows · Printed 2026-12-14 09:05');
  });
});

describe('formatPrintDate', () => {
  it('YYYY-MM-DD HH:mm', () => {
    expect(formatPrintDate(new Date(2026, 0, 2, 3, 4))).toBe('2026-01-02 03:04');
  });
});

describe('印刷の点検の直し(段 6c)', () => {
  const many = (count: number, name = (index: number) => `担当 ${index}`) =>
    Array.from({ length: count }, (_, index) => dataRow({ id: index, name: name(index), amount: index * 100, area: '東京' }, index));

  it('長い縦の結合は PRINT_ROW_SPAN_CHUNK 行ごとに分け、分けた所にも値を書く(AF3-01)', () => {
    const rows = many(20);
    const { html } = buildPrintTable<Row>({
      source: source(rows, { cellSpans: [{ row: 0, col: 2, rowSpan: 20, colSpan: 1 }] }),
      columnGroupTree: null,
      colors,
      texts,
    });
    const spans = [...html.matchAll(/rowspan="(\d+)"/g)].map((match) => Number(match[1]));
    expect(PRINT_ROW_SPAN_CHUNK).toBe(8);
    expect(spans).toEqual([8, 8, 4]);
    // 結合の値(東京)は分けた 3 つの塊の先頭に 1 つずつ。
    expect(html.match(/>東京</g)?.length).toBe(3);
    // 行ごとのセルの数: 塊の先頭は 3、ほかは 2。
    const cellCounts = html.split('<tr>').slice(2).map((row) => (row.match(/<td/g) ?? []).length);
    expect(cellCounts.filter((count) => count === 3)).toHaveLength(3);
  });

  it('測る見本は見出し・先頭の行・列ごとに一番長い文字の行だけで、縦に結ばない(AF1-02)', () => {
    const rows = many(200, (index) => (index === 150 ? 'とても長い担当者の名前がここに入ります' : `担当 ${index}`));
    const { html, sample } = buildPrintTable<Row>({
      source: source(rows, { cellSpans: [{ row: 0, col: 2, rowSpan: 200, colSpan: 1 }] }),
      columnGroupTree: null,
      colors,
      texts,
    });
    expect(html).toContain('担当 199');
    expect(sample).toContain('<thead>');
    expect(sample).toContain('とても長い担当者の名前がここに入ります');
    expect(sample).toContain(`担当 ${PRINT_SAMPLE_HEAD_ROWS - 1}`);
    expect(sample).not.toContain(`担当 ${PRINT_SAMPLE_HEAD_ROWS}<`);
    expect(sample).not.toContain('rowspan');
    // 見本の行はどれも 3 つのセル(縦の結合を外して書き直す)。
    const sampleRows = sample.split('<tbody>')[1]!.split('<tr>').slice(1);
    expect(sampleRows.length).toBeLessThanOrEqual(PRINT_SAMPLE_HEAD_ROWS + columns.length);
    expect(sampleRows.every((row) => (row.match(/<td/g) ?? []).length === 3)).toBe(true);
  });

  it('合計行・小計の行の集計と、数・日付の絞り込みの列の文字は折り返さない(AF1-01 / AF4-01)', () => {
    type DateRow = { id: number; day: string; amount: number };
    const dateColumns: GridColumn<DateRow>[] = [
      { key: 'day', title: '日付', width: 80, filterType: 'date' },
      { key: 'amount', title: '金額', width: 80, align: 'right', aggFunc: 'sum' },
    ];
    const { html } = buildPrintTable<DateRow>({
      source: {
        columns: dateColumns,
        rows: [
          { kind: 'data', row: { id: 1, day: '2026-12-14', amount: 1000 }, index: 0, rowKey: 1, level: null, aggregates: undefined },
          { kind: 'group', texts: ['東京', ''], aggregates: [undefined, 1000] },
          { kind: 'total', cells: new Map([['amount', { value: 1000, kind: 'sum' }]]), label: '合計' },
        ],
        cellSpans: [],
        unloadedRows: 0,
        rowIndexOffset: 0,
      },
      columnGroupTree: null,
      colors,
      texts,
    });
    const cellOf = (text: string) => html.match(new RegExp(`<td[^>]*>${text}</td>`))?.[0] ?? '';
    expect(cellOf('2026-12-14')).toContain('white-space:nowrap;');
    expect(cellOf('2026-12-14')).not.toContain('min-width');
    // 小計の行と合計行の集計(1,000)。
    expect(html.match(/<td[^>]*white-space:nowrap;[^>]*>1,000<\/td>/g)?.length).toBe(2);
  });

  it('印刷のページは長い語だけを折る(overflow-wrap: break-word。AF2-02)', () => {
    const doc = buildPrintDocument({ table: '<table></table>', orientation: 'portrait', colors: { text: null, muted: null, faint: null } });
    expect(doc).toContain('overflow-wrap: break-word');
    expect(doc).not.toContain('anywhere');
  });
});