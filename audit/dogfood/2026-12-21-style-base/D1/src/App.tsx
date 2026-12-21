// 実アプリでの確かめ D1(2.3.0 の見た目なしの CSS): examples/basic の在庫表を style.base.css + 自分のテーマ(theme.css)で描く。
//   線・文字・外枠は自分で書き、色はトークンで決める。よく使う機能(フィルター・全体の絞り込み・行選択・右クリック・
//   フィルハンドル・検索・合計行・列のグループ)を入れて、ポップアップと印が崩れないかを見る。
import { useEffect, useRef, useState } from 'react'
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridColumn,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid'
import '@ishibashi0112/spreadsheet-grid/style.base.css'
import './theme.css'
import { CATEGORIES, STATUSES, createItem, createItems, type Item } from './data'

const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

const columns: GridColumn<Item>[] = [
  // pinned: 横にスクロールしても左に残る列
  { key: 'code', title: '品番', width: 100, pinned: 'left', filterType: 'text' },
  // flex: 横の余りを分け合って広がる列(minWidth より狭くはならない)
  { key: 'name', title: '品名', width: 180, minWidth: 180, flex: 1, editable: true, filterType: 'text' },
  {
    key: 'category',
    title: 'カテゴリ',
    width: 110,
    editable: true,
    editor: { type: 'select', options: toOptions(CATEGORIES) },
    filterType: 'set',
  },
  {
    key: 'qty',
    title: '在庫数',
    width: 120,
    align: 'right',
    editable: true,
    editor: { type: 'number', min: 0, step: 1 },
    // 文字列を返すと、そのセルに印とメッセージが付きます
    validate: ({ value }) =>
      value === null || (Number.isInteger(value) && Number(value) >= 0) || '0 以上の整数で入力してください',
    valueFormatter: numberFormatter(),
    filterType: 'number',
    aggFunc: 'sum', // 合計行に出す集計
    conditionalFormat: { dataBar: {} }, // 値の大きさを背景の帯で表す
  },
  {
    key: 'price',
    title: '単価',
    width: 110,
    align: 'right',
    editable: true,
    editor: { type: 'number', min: 0 },
    valueFormatter: numberFormatter({ maximumFractionDigits: 0 }), // 円単位で表示(合計行の平均も)
    filterType: 'number',
    aggFunc: 'avg',
  },
  { key: 'arrivedAt', title: '入荷日', width: 130, editable: true, editor: { type: 'date' }, filterType: 'dateSet' },
  {
    key: 'status',
    title: '状態',
    width: 120,
    editable: true,
    editor: { type: 'select', options: toOptions(STATUSES) },
    filterType: 'set',
    conditionalFormat: { chips: { 販売中: 'good', 入荷待ち: 'warning', 販売終了: 'critical' } },
  },
]

export function App() {
  const [rows, setRows] = useState(() => createItems(10_000))
  const gridRef = useRef<SpreadsheetGridHandle<Item>>(null)
  const [dark, setDark] = useState(() => new URLSearchParams(location.search).get('dark') === '1')
  // ?controls=1 のときだけ、見出しのフィルター欄(条件のボタンつき)とページ送りも入れる(入力欄と select の見た目を確かめる)
  const [controls] = useState(() => new URLSearchParams(location.search).get('controls') === '1')
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])

  const addRow = () => {
    setRows((current) => [createItem(Math.max(0, ...current.map((row) => row.id)) + 1), ...current])
  }

  return (
    <div className="app">
      <header className="toolbar">
        <h1>在庫一覧</h1>
        <button type="button" onClick={addRow}>
          先頭に行を追加
        </button>
        <button type="button" onClick={() => gridRef.current?.downloadCsv('inventory.csv')}>
          CSV をダウンロード
        </button>
        <button type="button" onClick={() => setDark((d) => !d)} aria-pressed={dark}>
          ダーク
        </button>
      </header>
      <p className="hint">
        ダブルクリックか文字の入力で編集 / ドラッグで範囲選択して Ctrl+C・Ctrl+V / 選択範囲の右下の四角を引いて連続データ /
        見出しのメニューでソート・フィルター / Ctrl+F で検索 / Ctrl+Z で元に戻す
      </p>
      <div className="grid-area">
        <SpreadsheetGrid
          ref={gridRef}
          rows={rows}
          columns={columns}
          onRowsChange={setRows}
          rowKeyGetter={(row) => row.id}
          height="100%" // 親要素(.grid-area)の高さいっぱいに広げる
          className="ledger"
          theme="class" // html の .dark に合わせる
          fillHandle // 右下の四角を引いて連続データ / コピーで埋める
          find // Ctrl+F のセル内検索
          totalRow // 下端に合計行を固定する(列の aggFunc で集計)
          enableRowSelection
          enableGlobalFilter
          enableContextMenu="standard"
          columnGroups={[{ key: 'stock', title: '在庫', children: ['qty', 'price'] }]}
          headerFilters={controls ? { operators: true } : undefined}
          pagination={controls}
        />
      </div>
    </div>
  )
}