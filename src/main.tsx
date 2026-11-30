import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import BeyondStarsApp from './BeyondStarsApp.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BeyondStarsApp />
  </StrictMode>,
)
