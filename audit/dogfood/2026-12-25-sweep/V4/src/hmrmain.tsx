import { createRoot } from 'react-dom/client'
import { StrictMode } from 'react'
import { HmrGrid } from './HmrGrid'
createRoot(document.getElementById('root')!).render(<StrictMode><HmrGrid /></StrictMode>)