import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ErrorScreen } from './app/ErrorScreen'
import { applyUpdates } from './app/update'
import { App } from './App'
import { db } from './db/schema'
import './index.css'

// Leer todas las tablas espera a las escrituras que estén en curso.
applyUpdates(() => db.transaction('r', db.tables, () => db.settings.count()))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorScreen>
      <App />
    </ErrorScreen>
  </StrictMode>,
)
