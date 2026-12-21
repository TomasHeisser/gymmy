import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ErrorScreen } from './app/ErrorScreen'
import { App } from './App'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorScreen>
      <App />
    </ErrorScreen>
  </StrictMode>,
)
