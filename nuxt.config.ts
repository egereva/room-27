import { texts } from './app/data/texts'

export default defineNuxtConfig({
  ssr: false,
  devtools: { enabled: false },
  css: ['~/assets/css/game.css'],
  app: {
    head: {
      title: texts.ui.brand,
      htmlAttrs: { lang: 'ru' },
      link: [{ rel: 'icon', href: 'data:,' }],
      meta: [
        { name: 'theme-color', content: '#100e18' },
        { name: 'description', content: texts.ui.description },
      ],
    },
  },
})
