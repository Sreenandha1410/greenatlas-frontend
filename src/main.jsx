// greenatlas-frontend/src/main.jsx
import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import './index.css'
import { DarkModeProvider } from './context/DarkModeContext'
import SeasonalEffectsCanvas from './components/SeasonalEffectsCanvas'

ReactDOM.createRoot(document.getElementById('root')).render(
  <DarkModeProvider>
    <BrowserRouter>
      <App />
    </BrowserRouter>
    <SeasonalEffectsCanvas />
  </DarkModeProvider>
)
