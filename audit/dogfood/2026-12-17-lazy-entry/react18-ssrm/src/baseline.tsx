// 大きさの比較の基準: React 18 + react-dom だけ(グリッドなし)
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <div>baseline</div>
  </StrictMode>,
)
