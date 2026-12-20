import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import './style.css'
import './arcade.css'
import './journey.css'
import './strike.css'
import { App } from './components/App'

createRoot(document.getElementById('root')!).render(<App />)
