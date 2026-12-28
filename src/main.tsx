import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-500.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow/latin-700.css'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800.css'
import '@fontsource/barlow-condensed/latin-900-italic.css'
import '@fontsource/kaushan-script/latin-400.css'
import './ui/style.css'
import './ui/home.css'
import './ui/pages.css'
import './ui/plus.css'
import './ui/tac.css'
import { createRoot } from 'react-dom/client'
import { listen, music } from './audio/music'
import { bump, S, toast } from './state/store'
import { App } from './ui/App'

listen(); music.onChange = bump; music.onFirst = () => toast('Music is on. You can turn it off in Settings.')
createRoot(document.getElementById('root')!).render(<App />)
if (import.meta.env.DEV) (window as any).S = S
if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => { navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => {}) })
void navigator.storage?.persist?.().catch(() => {})
