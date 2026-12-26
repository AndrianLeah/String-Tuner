// The design system's global layer first (font, tokens, page defaults). Each component
// carries its own scoped styles, which come after it.
import '@fontsource-variable/onest'
import './ui/index.css'
import { createApp } from 'vue'
import App from './App.vue'
import { loadSettings } from './composables/useSettings'
import { i18n, showLanguage } from './i18n'
import { registerOffline } from './services/offline'

/** Longer than this for the texts of a language, on a poor connection: start in English meanwhile */
const PATIENCE_MS = 1500

const speaking = showLanguage(loadSettings().language)
const patience = new Promise((over) => setTimeout(over, PATIENCE_MS))
void Promise.race([speaking, patience]).then(() => createApp(App).use(i18n).mount('#app'))
registerOffline()
