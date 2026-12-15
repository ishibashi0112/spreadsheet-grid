import { useEffect, useState } from 'react'
import { LedgerPage } from './LedgerPage'
import { ManualPage } from './ManualPage'

const read = () => (location.hash === '#/manual' ? 'manual' : 'ledger')

export function App() {
  const [page, setPage] = useState(read)
  useEffect(() => {
    const on = () => setPage(read())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return (
    <>
      <nav className="tabs">
        <a href="#/" aria-current={page === 'ledger' ? 'page' : undefined}>
          顧客台帳(serverSide)
        </a>
        <a href="#/manual" aria-current={page === 'manual' ? 'page' : undefined}>
          手動の絞り込み(clientSide)
        </a>
      </nav>
      {page === 'ledger' ? <LedgerPage /> : <ManualPage />}
    </>
  )
}
