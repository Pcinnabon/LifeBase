import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './showcase.css'
import { ShowcaseApp } from './App'
import { initShowcaseI18n } from './i18n'

const root = document.getElementById('root')
if (!root) {
  throw new Error('Element #root is missing in showcase/index.html')
}

void initShowcaseI18n().then(() => {
  createRoot(root).render(
    <StrictMode>
      <ShowcaseApp />
    </StrictMode>,
  )
})
