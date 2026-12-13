import { useEffect, useState } from 'react'
import { ServerLedger } from './ServerLedger'
import { ClientLedger } from './ClientLedger'

type Tab = 'server' | 'client'

export function App() {
  const [tab, setTab] = useState<Tab>(location.hash === '#client' ? 'client' : 'server')
  useEffect(() => {
    const onHash = () => setTab(location.hash === '#client' ? 'client' : 'server')
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  return (
    <div className="app">
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'server'} onClick={() => (location.hash = '#server')}>
          顧客台帳(サーバー 100,000 件)
        </button>
        <button type="button" role="tab" aria-selected={tab === 'client'} onClick={() => (location.hash = '#client')}>
          手元の 3,000 件(検索と置換)
        </button>
      </div>
      {tab === 'server' ? <ServerLedger /> : <ClientLedger />}
    </div>
  )
}
