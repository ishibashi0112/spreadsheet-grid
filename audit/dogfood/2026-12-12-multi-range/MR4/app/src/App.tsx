import { useState } from 'react'
import { ServerLedger } from './ServerLedger'
import { ClientList } from './ClientList'

const initialTab = new URLSearchParams(location.search).get('tab') === 'client' ? 'client' : 'server'

export function App() {
  const [tab, setTab] = useState<'server' | 'client'>(initialTab)
  return (
    <div className="app">
      <header className="app-header">
        <h1>顧客台帳</h1>
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'server'} onClick={() => setTab('server')}>全顧客(10 万件・サーバー)</button>
          <button role="tab" aria-selected={tab === 'client'} onClick={() => setTab('client')}>担当の顧客(3,000 件)</button>
        </div>
      </header>
      {tab === 'server' ? <ServerLedger /> : <ClientList />}
    </div>
  )
}
