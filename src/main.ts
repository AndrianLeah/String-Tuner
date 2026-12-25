// The design system's global layer first (font, tokens, page defaults, materials). Each component
// carries its own scoped styles, which come after it.
import '@fontsource-variable/nunito'
import '@fontsource-variable/onest'
import './ui/index.css'
import { createApp } from 'vue'
import App from './App.vue'
import { i18n } from './i18n'
import { registerOffline } from './services/offline'

createApp(App).use(i18n).mount('#app')
registerOffline()
