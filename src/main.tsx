import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@rbe/orgme-ui/styles.css'
import { App } from './App'
import { navGroup } from './ui'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root')
document.title = navGroup.title
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
