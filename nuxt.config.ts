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
  modules: [
    (_options, nuxt) => {
      const { baseURL, head } = nuxt.options.app
      const fontPath = `${baseURL.replace(/\/$/, '')}/fonts`
      head.link ??= []
      for (const font of ['pt-mono', 'handjet']) {
        head.link.push({ rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: 'anonymous', href: `${fontPath}/${font}.woff2` })
      }
    },
  ],
})
