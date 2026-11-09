import 'normalize.css'
import './assets/main.scss'
import '@fontsource-variable/dm-sans'
import 'primeicons/primeicons.css'

import { createApp } from 'vue'
import PrimeVue from 'primevue/config'
import App from './app/App.vue'
import { router } from './router'
import RoamPreset from './theme'

const app = createApp(App)

app.use(PrimeVue, {
  theme: {
    preset: RoamPreset,
    options: {
      darkModeSelector: false,
    },
  },
})

app.use(router)

app.mount('#app')
