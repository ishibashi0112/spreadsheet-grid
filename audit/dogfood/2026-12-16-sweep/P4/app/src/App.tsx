// 顧客台帳(serverSide)。80,000 件の顧客をブラウザの中の擬似サーバーから少しずつ読み、セルの編集はサーバーへ書き戻す。
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Card, Chip } from '@heroui/react'
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridColumn,
  type GridColumnGroup,
  type GridContextMenuItem,
  type ServerSideDataSource,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid'
import { GridAskBar, useGridAgentTools, type GridAsk, type GridAgentConfirmRequest } from '@ishibashi0112/spreadsheet-grid/ai'
import { gridAskLocaleTextEn, localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en'
import {
  PREFECTURES,
  RANKS,
  SALES_REPS,
  STATUSES,
  TOTAL_CUSTOMERS,
  fetchContactHistory,
  fetchCustomers,
  saveCustomers,
  serverConfig,
  type ContactHistory,
  type Customer,
} from './fakeServer'
import { mockAsk } from './mockAi'
import { runMockAgent, type AgentLog } from './mockAgent'

type Lang = 'ja' | 'en'

const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

// dataSource はコンポーネントの外で 1 回だけ作る(作り直すと読み込み直しになる)
const dataSource: ServerSideDataSource<Customer> = {
  getRows: ({ startIndex, endIndex, query, signal }) => fetchCustomers({ startIndex, endIndex, query, signal }),
  updateRows: async ({ updates }) => {
    await saveCustomers(
      updates.map((update) => ({
        id: update.row.id,
        changes: Object.fromEntries(update.changes.map((change) => [change.columnKey, change.newValue])) as Partial<Customer>,
      })),
    )
  },
  initialRowCount: TOTAL_CUSTOMERS,
  blockSize: 100,
}

const TITLES: Record<Lang, Record<keyof Customer | string, string>> = {
  ja: {
    code: '顧客コード',
    name: '会社名',
    prefecture: '都道府県',
    city: '市区町村',
    rank: 'ランク',
    status: '状態',
    salesRep: '担当',
    annualSales: '年商',
    creditLimit: '与信限度額',
    lastOrderDate: '最終受注日',
    email: 'メール',
    phone: '電話',
    note: '備考',
    g_basic: '基本',
    g_location: '所在地',
    g_deal: '取引',
    g_money: '金額',
    g_contact: '連絡先',
  },
  en: {
    code: 'Code',
    name: 'Company',
    prefecture: 'Prefecture',
    city: 'City',
    rank: 'Rank',
    status: 'Status',
    salesRep: 'Rep',
    annualSales: 'Annual sales',
    creditLimit: 'Credit limit',
    lastOrderDate: 'Last order',
    email: 'Email',
    phone: 'Phone',
    note: 'Note',
    g_basic: 'Basics',
    g_location: 'Location',
    g_deal: 'Deal',
    g_money: 'Amounts',
    g_contact: 'Contact',
  },
}

const RANK_COLOR: Record<string, 'success' | 'accent' | 'warning' | 'default'> = { S: 'success', A: 'accent', B: 'warning', C: 'default' }

function buildColumns(reps: string[]): GridColumn<Customer>[] {
  return [
    { key: 'code', title: '', width: 120, pinned: 'left', editable: false, filterType: 'text' },
    { key: 'name', title: '', width: 200, filterType: 'textSet', headerFilter: { operators: true } },
    {
      key: 'prefecture',
      title: '',
      width: 110,
      filterType: 'set',
      filterOptions: toOptions(PREFECTURES),
      editor: { type: 'select', options: toOptions(PREFECTURES) },
    },
    { key: 'city', title: '', width: 110, filterType: 'text', filterOptions: [{ value: '', label: '(空白)' }] },
    {
      key: 'rank',
      title: '',
      width: 90,
      filterType: 'set',
      filterOptions: toOptions(RANKS),
      editor: { type: 'select', options: toOptions(RANKS) },
      renderCell: ({ value }) =>
        value ? (
          <Chip size="sm" color={RANK_COLOR[String(value)] ?? 'default'} variant="soft">
            {String(value)}
          </Chip>
        ) : null,
    },
    {
      key: 'status',
      title: '',
      width: 100,
      filterType: 'set',
      filterOptions: toOptions(STATUSES),
      editor: { type: 'select', options: toOptions(STATUSES) },
    },
    {
      key: 'salesRep',
      title: '',
      width: 90,
      filterType: 'set',
      filterOptions: toOptions(reps),
      editor: { type: 'select', options: toOptions(reps) },
    },
    {
      key: 'annualSales',
      title: '',
      width: 140,
      align: 'right',
      filterType: 'number',
      editor: { type: 'number', min: 0 },
      valueFormatter: numberFormatter(),
    },
    {
      key: 'creditLimit',
      title: '',
      width: 130,
      align: 'right',
      filterType: 'number',
      editor: { type: 'number', min: 0, integer: true },
      valueFormatter: numberFormatter(),
    },
    { key: 'lastOrderDate', title: '', width: 130, filterType: 'dateSet', editor: { type: 'date' } },
    { key: 'email', title: '', width: 200, filterType: 'text' },
    { key: 'phone', title: '', width: 140, filterType: 'text' },
    { key: 'note', title: '', width: 160, filterType: 'text' },
  ]
}

function buildGroups(lang: Lang): GridColumnGroup[] {
  const t = TITLES[lang]
  return [
    { key: 'basic', title: t.g_basic, children: ['code', 'name'] },
    { key: 'location', title: t.g_location, collapsible: { keep: ['prefecture'] }, children: ['prefecture', 'city'] },
    {
      key: 'deal',
      title: t.g_deal,
      children: ['rank', 'status', 'salesRep', { key: 'money', title: t.g_money, collapsible: true, children: ['annualSales', 'creditLimit'] }, 'lastOrderDate'],
    },
    { key: 'contact', title: t.g_contact, children: ['email', 'phone', 'note'] },
  ]
}

function ContactHistoryCard({ row, lang, onClose }: { row: Customer; lang: Lang; onClose: () => void }) {
  const [history, setHistory] = useState<ContactHistory[] | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    fetchContactHistory(row.id, controller.signal).then(setHistory, () => {})
    return () => controller.abort()
  }, [row.id])
  return (
    <Card className="h-full p-3">
      <div className="flex items-center justify-between">
        <strong>
          {row.name}({lang === 'en' ? 'contact history' : '接触履歴'})
        </strong>
        <Button size="sm" variant="ghost" onPress={onClose}>
          {lang === 'en' ? 'Close' : '閉じる'}
        </Button>
      </div>
      {history === null ? (
        <p className="text-sm">{lang === 'en' ? 'Loading…' : '読み込み中…'}</p>
      ) : (
        <ul className="text-sm" data-testid="history">
          {history.map((h) => (
            <li key={h.memo}>
              {h.date} {h.channel} {h.memo}
            </li>
          ))}
        </ul>
      )}
      <input className="border px-1 text-sm" placeholder={lang === 'en' ? 'memo' : 'メモ'} aria-label="detail-memo" />
    </Card>
  )
}

type LogLine = { at: string; text: string }

export function App() {
  const gridRef = useRef<SpreadsheetGridHandle<Customer>>(null)
  const [lang, setLang] = useState<Lang>('ja')
  const [reps, setReps] = useState<string[] | null>(null)
  const [failReads, setFailReads] = useState(false)
  const [failSaves, setFailSaves] = useState(false)
  const [logs, setLogs] = useState<LogLine[]>([])
  const [panel, setPanel] = useState<string>('')
  const [agentLogs, setAgentLogs] = useState<AgentLog[]>([])
  const [pendingConfirm, setPendingConfirm] = useState<{ req: GridAgentConfirmRequest; resolve: (ok: boolean) => void } | null>(null)

  const log = (text: string) =>
    setLogs((prev) => [{ at: new Date().toLocaleTimeString(), text }, ...prev].slice(0, 30))

  // 担当者の一覧(マスター)を読む間は loading
  useEffect(() => {
    const timer = setTimeout(() => setReps([...SALES_REPS]), 800)
    return () => clearTimeout(timer)
  }, [])

  const [columnState, setColumnState] = useState<GridColumn<Customer>[] | null>(null)
  const baseColumns = useMemo(() => buildColumns(reps ?? SALES_REPS), [reps])
  const columns = useMemo(() => {
    const t = TITLES[lang]
    const source = columnState ?? baseColumns
    return source.map((c) => ({ ...c, title: t[c.key] ?? c.key }))
  }, [lang, columnState, baseColumns])
  const columnGroups = useMemo(() => buildGroups(lang), [lang])

  const localeText = lang === 'en' ? localeTextEn : undefined
  const askLocaleText = lang === 'en' ? gridAskLocaleTextEn : undefined

  const columnHints = useMemo(() => ({ creditLimit: false as const, annualSales: lang === 'en' ? 'JPY' : '円' }), [lang])

  const ask: GridAsk = (request, { signal }) => mockAsk(request, signal)

  const agentTools = useGridAgentTools({
    grid: gridRef,
    columns,
    name: 'customers',
    description: lang === 'en' ? 'Customer ledger' : '顧客台帳',
    columnHints,
    readRows: true,
    readSelection: true,
    editCells: true,
    localeText: askLocaleText,
    confirm: (req) =>
      new Promise<boolean>((resolve) => {
        setPendingConfirm({ req, resolve })
      }),
    onToolCall: (call) => setAgentLogs((prev) => [...prev, { name: call.name, input: call.input, output: call.output }]),
  })

  useEffect(() => {
    const w = window as unknown as Record<string, unknown>
    w.__grid = gridRef
    w.__agentTools = agentTools
    w.__setLang = setLang
  }, [agentTools])

  return (
    <div className="flex h-full flex-col gap-2 p-3" data-lang={lang}>
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="mr-4 text-lg font-bold">{lang === 'en' ? 'Customer ledger' : '顧客台帳'}</h1>
        <Button size="sm" variant={lang === 'ja' ? 'primary' : 'outline'} onPress={() => setLang('ja')} data-testid="lang-ja">
          日本語
        </Button>
        <Button size="sm" variant={lang === 'en' ? 'primary' : 'outline'} onPress={() => setLang('en')} data-testid="lang-en">
          English
        </Button>
        <Button size="sm" variant="secondary" onPress={() => gridRef.current?.refreshServerSide()} data-testid="refresh">
          {lang === 'en' ? 'Reload' : '再読み込み'}
        </Button>
        <Button size="sm" variant="secondary" onPress={() => gridRef.current?.retryServerSideLoads()} data-testid="retry">
          {lang === 'en' ? 'Retry' : '再試行'}
        </Button>
        <Button size="sm" variant="secondary" onPress={() => gridRef.current?.openAdvancedFilter()} data-testid="adv">
          {lang === 'en' ? 'Advanced filter' : '詳細フィルター'}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          data-testid="export"
          onPress={() => {
            const data = gridRef.current?.getExportData({ scope: 'view', includeRowKeys: true })
            if (!data) return
            setPanel(
              JSON.stringify(
                { rows: data.rows.length, unloadedRows: data.unloadedRows ?? null, firstKeys: data.rowKeys?.slice(0, 3), columns: data.columns.map((c) => c.key) },
                null,
                1,
              ),
            )
          }}
        >
          {lang === 'en' ? 'Export (view)' : 'エクスポート'}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          data-testid="state"
          onPress={() => setPanel(JSON.stringify(gridRef.current?.getState(), null, 1))}
        >
          getState()
        </Button>
        <Button
          size="sm"
          variant="secondary"
          data-testid="agent"
          onPress={() => {
            setAgentLogs([])
            void runMockAgent(agentTools, lang).then((result) => log(`agent: ${result}`))
          }}
        >
          {lang === 'en' ? 'Run AI agent' : 'AI エージェント'}
        </Button>
        <label className="text-sm">
          <input
            type="checkbox"
            checked={failReads}
            data-testid="fail-reads"
            onChange={(e) => {
              setFailReads(e.target.checked)
              serverConfig.failReadsAlways = e.target.checked
            }}
          />{' '}
          {lang === 'en' ? 'Fail reads' : '取得を失敗させる'}
        </label>
        <label className="text-sm">
          <input
            type="checkbox"
            checked={failSaves}
            data-testid="fail-saves"
            onChange={(e) => {
              setFailSaves(e.target.checked)
              serverConfig.failSaves = e.target.checked
            }}
          />{' '}
          {lang === 'en' ? 'Fail saves' : '保存を失敗させる'}
        </label>
      </header>

      <GridAskBar
        grid={gridRef}
        columns={columns}
        ask={ask}
        columnHints={columnHints}
        localeText={askLocaleText}
        theme="class"
        examples={
          lang === 'en'
            ? ['Active customers in Tokyo by sales', 'Rank S only', 'Credit limit over 10M']
            : ['東京の取引中の顧客を年商の高い順に', 'ランク S だけ', '与信限度額が 1000 万以上']
        }
        onError={(error) => log(`ask error: ${String(error)}`)}
      />

      {pendingConfirm ? (
        <Card className="p-3" data-testid="confirm">
          <p>{pendingConfirm.req.summary}</p>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="primary"
              data-testid="confirm-ok"
              onPress={() => {
                pendingConfirm.resolve(true)
                setPendingConfirm(null)
              }}
            >
              OK
            </Button>
            <Button
              size="sm"
              variant="outline"
              data-testid="confirm-cancel"
              onPress={() => {
                pendingConfirm.resolve(false)
                setPendingConfirm(null)
              }}
            >
              {lang === 'en' ? 'Cancel' : 'やめる'}
            </Button>
          </div>
        </Card>
      ) : null}

      <div className="min-h-0 flex-1" data-testid="grid-area">
        <SpreadsheetGrid<Customer>
          ref={gridRef}
          dataSource={dataSource}
          columns={columns}
          onColumnsChange={(next) => setColumnState(next)}
          columnGroups={columnGroups}
          rowKeyGetter={(row) => row.id}
          height="100%"
          theme="class"
          localeText={localeText}
          loading={reps === null}
          serverSideRefetch="keep"
          headerFilters={{ operators: true }}
          filterConditions={2}
          enableAdvancedFilter
          showFilterChipBar
          enableContextMenu="standard"
          getContextMenuItems={(params) => {
            const items: (GridContextMenuItem | (typeof params.defaultItems)[number])[] = [...params.defaultItems]
            items.push('separator', {
              label: lang === 'en' ? 'Open details' : '詳細を開く',
              onSelect: () => gridRef.current?.setDetailRowExpanded(params.target.rowKey, true),
            })
            return items
          }}
          find={{ replace: true }}
          detailRow={{
            height: 170,
            render: ({ row, collapse }) => <ContactHistoryCard row={row} lang={lang} onClose={collapse} />,
          }}
          onServerSideLoadError={(error, range) => log(`load error ${range.startIndex}-${range.endIndex}: ${String(error)}`)}
          onServerSideWriteError={(error, { updates }) => log(`write error ${updates.length} rows: ${String(error)}`)}
        />
      </div>

      <div className="grid max-h-40 grid-cols-3 gap-2 overflow-auto text-xs">
        <pre data-testid="panel" className="overflow-auto">
          {panel}
        </pre>
        <ul data-testid="logs">
          {logs.map((l, i) => (
            <li key={i}>
              {l.at} {l.text}
            </li>
          ))}
        </ul>
        <ul data-testid="agent-logs">
          {agentLogs.map((l, i) => (
            <li key={i}>
              {l.name}: {JSON.stringify(l.output).slice(0, 200)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
