<script setup lang="ts">
import { texts } from '../data/texts'
import dance from '../assets/newyear/reindeer-dance.gif?url'
import still from '../assets/newyear/reindeer-still.gif?url'

const emit = defineEmits<{ minimum: [] }>()
const lines = texts.finale.search
const index = ref(0)
const line = computed(() => lines[index.value]!)
const started = Date.now()
let timer: ReturnType<typeof setTimeout> | undefined
let announced = false

function update() {
  clearTimeout(timer)
  const seconds = Math.floor((Date.now() - started) / 1000)
  // Five four-second lines, then cycle through the last three every five seconds.
  index.value = seconds < 20 ? Math.floor(seconds / 4) : 5 + Math.floor((seconds - 20) / 5) % 3
  if (seconds >= 20 && !announced) {
    announced = true
    emit('minimum')
  }
  const interval = seconds < 20 ? 4 : 5
  const next = (Math.floor(seconds / interval) + 1) * interval
  timer = setTimeout(update, Math.max(0, started + next * 1000 - Date.now()))
}

onMounted(() => {
  update()
  document.addEventListener('visibilitychange', update)
  window.addEventListener('pageshow', update)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  document.removeEventListener('visibilitychange', update)
  window.removeEventListener('pageshow', update)
})
</script>

<template>
  <div class="gift-search">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" :srcset="still">
      <img :src="dance" width="362" height="362" alt="" draggable="false">
    </picture>
    <div id="dialog-title" tabindex="-1" autofocus role="status" aria-atomic="true">
      <span class="sr-only">{{ line }}</span>
      <span aria-hidden="true">{{ line.replace(/\.\.\.$/, '') }}<span v-if="line.endsWith('...')" class="dots"><i v-for="n in 3" :key="n">.</i></span></span>
    </div>
  </div>
</template>

<style scoped>
.gift-search {
  display: grid;
  justify-items: center;
  gap: .5rem;
  padding: 1.5rem 0 .25rem;
  color: var(--amber-bright);
  font: 400 clamp(1rem, 4.5vw, 1.18rem)/1.4 var(--text-font);
}
picture {
  width: min(100%, 362px, 54dvh);
  background: radial-gradient(ellipse closest-side, #d07c4226, transparent);
}
img { display: block; width: 100%; height: auto; }
[role=status] { display: grid; place-items: center; min-height: 2.8em; text-wrap: balance; }
.dots { white-space: nowrap; }
i { font-style: normal; }
@media (prefers-reduced-motion: no-preference) {
  i { animation: twinkle-dot 1.5s ease-in-out infinite; }
  i:nth-child(2) { animation-delay: .18s; }
  i:nth-child(3) { animation-delay: .36s; }
}
@keyframes twinkle-dot { 0%, 65%, 100% { opacity: 1; } 32% { opacity: .28; } }
</style>
