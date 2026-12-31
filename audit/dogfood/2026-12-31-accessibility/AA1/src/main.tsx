import '@mantine/core/styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MantineProvider } from '@mantine/core'
import { App } from './App'

const dark = new URLSearchParams(location.search).has('dark')
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MantineProvider forceColorScheme={dark ? 'dark' : 'light'}><App /></MantineProvider>
  </StrictMode>,
)