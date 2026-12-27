export default defineNuxtConfig({
  ssr: false,
  devtools: { enabled: false },
  css: ['~/assets/css/game.css'],
  app: {
    head: {
      title: 'ROOM 27',
      htmlAttrs: { lang: 'ru' },
      meta: [
        { name: 'theme-color', content: '#100e18' },
        { name: 'description', content: 'Новогоднее приключение. У входа тебя уже ждут.' },
      ],
    },
  },
})
