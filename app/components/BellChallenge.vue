<script setup lang="ts">
import { texts } from '../data/texts'
import sprites from '../../ROOM27-polish/assets/bells-sprites.png?url'
import { bells, bellPhrase } from '../game/puzzles'
import type { BellId } from '../game/puzzles'
import { playBellTone, prepareSound, stopBells } from '../game/sound'

const props = defineProps<{ count: number; heard: boolean }>()
const emit = defineEmits<{ attempt: [value: { count: number; heard: boolean }]; complete: [] }>()
type Phase = 'idle' | 'showing' | 'answer' | 'winning'
const phase = ref<Phase>(props.heard ? 'answer' : 'idle')
const matched = ref(props.count)
const active = ref<BellId | null>(null)
const flash = ref(0)
const slow = ref(false)
const assist = ref(false)
const message = ref('')
const next = computed(() => bellPhrase[matched.value])
let playbackTimer: ReturnType<typeof setTimeout> | undefined
let glowTimer: ReturnType<typeof setTimeout> | undefined
let generation = 0

// Coordinates of the suspension eyes inside the 768 × 512 sprite cells.
const anchors = [[428, 70, 116], [344, 65, 130], [429, 69, 135], [339, 88, 158]].map(([x, y, size]) => ({
  '--eye-x': x! / 768 * 100 + '%',
  '--eye-y': y! / 512 * 100 + '%',
  '--bell-width': size + '%',
}))

function saveAttempt(count: number, heard: boolean) {
  matched.value = count
  emit('attempt', { count, heard })
}

function ring(id: BellId, seconds: number) {
  const bell = bells.find(bell => bell.id === id)
  if (!bell) return
  active.value = id
  flash.value++
  clearTimeout(glowTimer)
  glowTimer = setTimeout(() => { active.value = null }, Math.min(280, seconds * 780))
  playBellTone(bell.hz, seconds)
}

function showPhrase() {
  if (phase.value === 'showing' || phase.value === 'winning') return
  clearTimeout(playbackTimer)
  clearTimeout(glowTimer)
  stopBells()
  const run = ++generation
  phase.value = 'showing'
  saveAttempt(0, false)
  message.value = ''
  prepareSound()
  const beat = slow.value ? .88 : .64

  function note(index: number) {
    if (run !== generation) return
    const event = bellPhrase[index]
    if (!event) {
      phase.value = 'answer'
      saveAttempt(0, true)
      message.value = texts.ui.yourTurn
      return
    }
    const seconds = beat * event.beats
    ring(event.id, seconds)
    playbackTimer = setTimeout(() => note(index + 1), 1000 * (seconds + (index === bellPhrase.length - 1 ? beat / 2 : 0)))
  }
  note(0)
}

function choose(id: BellId) {
  if (phase.value !== 'answer' || !next.value) return
  ring(id, .3)
  if (id !== next.value.id) {
    saveAttempt(0, true)
    message.value = texts.ui.bellError
    return
  }
  const count = matched.value + 1
  if (count === bellPhrase.length) phase.value = 'winning'
  saveAttempt(count, true)
  message.value = ''
  if (phase.value === 'winning') playbackTimer = setTimeout(() => emit('complete'), 850)
}

onBeforeUnmount(() => {
  generation++
  clearTimeout(playbackTimer)
  clearTimeout(glowTimer)
  stopBells()
})
</script>

<template>
  <section class="bell-challenge" :class="{ 'bell-success': phase === 'winning' }" :data-phase="phase" aria-labelledby="bells-title">
    <div class="bell-heading">
      <p class="eyebrow">{{ texts.bells.eyebrow }}</p>
      <h1 id="bells-title" tabindex="-1">{{ texts.bells.title }}</h1>
      <p>{{ texts.bells.instruction }}</p>
    </div>
    <div class="bell-rack" :aria-label="texts.ui.bellRack" :style="{ '--bell-art': `url(${sprites})` }">
      <button
        v-for="bell in bells" :key="bell.id" type="button" class="bell-button"
        :style="{ '--bell-color': bell.color }"
        :class="{ 'bell-lit': active === bell.id, 'bell-hint': assist && phase === 'answer' && next?.id === bell.id }"
        :aria-label="texts.ui.bellLabel(bell.id, bell.height)" :aria-disabled="phase !== 'answer'" @click="choose(bell.id)"
      >
        <span class="bell-hanging" aria-hidden="true" />
        <span class="bell-anchor" :style="anchors[bell.id - 1]"><span :key="active === bell.id ? flash : 0" class="bell-metal" aria-hidden="true" :style="{ backgroundPosition: `${(bell.id - 1) % 2 * 100}% ${bell.id > 2 ? 100 : 0}%` }" /></span>
        <span v-if="active === bell.id" :key="`flash-${flash}`" class="bell-flash" aria-hidden="true" />
        <span class="bell-number" aria-hidden="true">{{ bell.id }}</span>
      </button>
    </div>
    <div class="bell-progress" aria-hidden="true"><i v-for="(_, index) in bellPhrase" :key="index" :class="{ done: index < matched }" /></div>
    <p class="bell-status" role="status">{{ phase === 'winning' ? texts.ui.bellSuccess : phase === 'showing' ? texts.ui.watch : message }} <span>{{ texts.ui.count(matched, bellPhrase.length) }}</span></p>
    <div class="bell-actions">
      <button class="primary-button" type="button" :disabled="phase === 'showing' || phase === 'winning'" @click="showPhrase">{{ phase === 'answer' ? texts.ui.repeat : texts.ui.show }}</button>
      <button class="quiet-button" type="button" :aria-pressed="slow" :disabled="phase === 'showing' || phase === 'winning'" @click="slow = !slow">{{ texts.ui.slow }}</button>
      <button class="quiet-button" type="button" :aria-pressed="assist" :disabled="phase !== 'answer'" @click="assist = !assist">{{ texts.ui.assist }}</button>
    </div>
    <span v-if="assist && phase === 'answer' && next" class="sr-only" role="status">{{ texts.ui.nextBell(next.id) }}</span>
  </section>
</template>
