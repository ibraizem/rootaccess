import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/terminal.css'
import './styles/terminal-public.css'
import App from './App.tsx'
import './i18n/config.ts'
import { ThemeProvider } from './contexts/ThemeContext.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <Suspense fallback={<div className="min-h-screen bg-[var(--ra-bg-0,#0a0a0a)] flex items-center justify-center"><div className="ra-mono text-sm ra-fg-2">loading...<span className="ra-caret" /></div></div>}>
        <App />
      </Suspense>
    </ThemeProvider>
  </StrictMode>,
)
