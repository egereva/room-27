<script setup lang="ts">
import { texts } from '../data/texts'
import TypewriterLine from './TypewriterLine.vue'

defineOptions({ inheritAttrs: false })
const props = defineProps<{ blocks: readonly string[]; read?: boolean; passive?: boolean }>()
const emit = defineEmits<{ finish: [] }>()
const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : undefined
const beats: number[] = []
let time = 0
const lines = props.blocks.map(block => {
  const start = beats.length
  const glyphs = segmenter ? Array.from(segmenter.segment(block), part => part.segment) : Array.from(block)
  for (const glyph of glyphs) {
    beats.push(time)
    if (glyph === '\n') time += 5
    else if (/[.!?…]/u.test(glyph)) time += 3
    else time += /^\s$/u.test(glyph) ? .45 : 1
  }
  time += 6
  return { glyphs, start }
})

const duration = Math.min(20, 2300 / Math.max(1, time))
const done = ref(!!props.read || motion.matches || !beats.length)
const visible = ref(done.value ? beats.length : 0)
const copy = ref<HTMLElement>()
let frame = 0
let elapsed = 0
let previous: number | undefined

function finish() {
  if (done.value) return
  cancelAnimationFrame(frame)
  visible.value = beats.length
  done.value = true
  emit('finish')
}

function skip(event: MouseEvent) {
  if (event.detail === 0) copy.value?.focus({ preventScroll: true })
  finish()
}

function updateMotion(event: MediaQueryListEvent) {
  if (event.matches && !done.value) finish()
}

function tick(now: number) {
  if (previous !== undefined) elapsed += Math.min(now - previous, 80)
  previous = now
  let count = visible.value
  while (count < beats.length && beats[count]! * duration <= elapsed) count++
  visible.value = count
  if (count === beats.length) finish()
  else frame = requestAnimationFrame(tick)
}

function updateVisibility() {
  cancelAnimationFrame(frame)
  previous = undefined
  if (!document.hidden && !done.value) frame = requestAnimationFrame(tick)
}

onMounted(() => {
  if (props.read) return
  if (done.value) return emit('finish')
  motion.addEventListener('change', updateMotion)
  document.addEventListener('visibilitychange', updateVisibility)
  updateVisibility()
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  motion.removeEventListener('change', updateMotion)
  document.removeEventListener('visibilitychange', updateVisibility)
})
</script>

<template>
  <div ref="copy" class="typing-copy" :data-typing="done ? 'done' : 'active'" :tabindex="passive ? undefined : -1" v-bind="$attrs">
    <slot name="copy" :lines="lines" :visible="visible">
      <p v-for="(line, index) in lines" :key="index"><TypewriterLine :line="line" :visible="visible" /></p>
    </slot>
    <button v-if="!done && !passive" class="typing-skip" type="button" :aria-label="texts.ui.skipTyping" @click="skip" />
  </div>
  <slot name="actions" :done="done" />
</template>
