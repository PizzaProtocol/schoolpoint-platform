import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import 'react-pdf/dist/Page/TextLayer.css'
import { AppRouter } from './app/router/AppRouter'
import { initAccentColor } from './features/account/managers/AccentColorManager'

initAccentColor();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppRouter />
  </StrictMode>,
)
