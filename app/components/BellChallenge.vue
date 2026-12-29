<script setup lang="ts">
import { texts } from '../data/texts'
import sprites from '../../ROOM27-polish/assets/bells-sprites.png?url'
import { bells, bellPhrase } from '../game/puzzles'
import type { BellId } from '../game/puzzles'
import { playBellTone, stopBells } from '../game/sound'
import AssistButton from './AssistButton.vue'

const props = defineProps<{ count: number; heard: boolean; assistReady: boolean; prepareAudio: () => Promise<boolean> }>()
const emit = defineEmits<{ attempt: [value: { count: number; heard: boolean }]; complete: []; mute: [] }>()
type Phase = 'idle' | 'showing' | 'answer' | 'winning'
const phase = ref<Phase>(props.heard ? 'answer' : 'idle')
const matched = ref(props.count)
const active = ref<BellId | null>(null)
const flash = ref(0)
const slow = ref(false)
const assist = ref(false)
const message = ref('')
const checkingAudio = ref(false)
const soundBlocked = ref(false)
const next = computed(() => bellPhrase[matched.value])
let playbackTimer: ReturnType<typeof setTimeout> | undefined
let glowTimer: ReturnType<typeof setTimeout> | undefined
let generation = 0

// Coordinates of the suspension eyes inside the 768 × 512 sprite cells.
const anchors = [[428, 70, 1.45], [344, 65, 1.32], [429, 69, 1.10], [339, 88, .93]].map(([x, y, scale]) => ({
  '--eye-x': x! / 768 * 100 + '%',
  '--eye-y': y! / 512 * 100 + '%',
  '--bell-scale': scale,
}))

function saveAttempt(count: number, heard: boolean) {
  matched.value = count
  emit('attempt', { count, heard })
}

function ring(id: BellId) {
  const bell = bells.find(bell => bell.id === id)
  if (!bell) return
  active.value = id
  flash.value++
  clearTimeout(glowTimer)
  glowTimer = setTimeout(() => { active.value = null }, 320)
  playBellTone(bell.hz)
}

async function showPhrase(visualOnly = false) {
  if (checkingAudio.value || phase.value === 'showing' || phase.value === 'winning') return
  const before = generation
  if (!visualOnly) {
    checkingAudio.value = true
    const ready = await props.prepareAudio()
    checkingAudio.value = false
    if (before !== generation) return
    soundBlocked.value = !ready
    if (!ready) return
  }
  soundBlocked.value = false
  clearTimeout(playbackTimer)
  clearTimeout(glowTimer)
  const run = ++generation
  phase.value = 'showing'
  saveAttempt(0, false)
  message.value = ''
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
    ring(event.id)
    const gap = beat * (event.beats + (index === bellPhrase.length - 1 ? .5 : 0))
    playbackTimer = setTimeout(() => note(index + 1), 1000 * gap)
  }
  note(0)
}

function showWithoutSound() {
  emit('mute')
  void showPhrase(true)
}

function choose(id: BellId) {
  if (phase.value !== 'answer' || !next.value) return
  ring(id)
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
    <div class="bell-result">
      <div class="bell-progress" aria-hidden="true"><i v-for="(_, index) in bellPhrase" :key="index" :class="{ done: index < matched }" /></div>
      <div class="bell-status" role="status">
        <p class="bell-message">{{ soundBlocked ? texts.ui.bellSoundBlocked : phase === 'winning' ? texts.ui.bellSuccess : phase === 'showing' ? texts.ui.watch : message }}</p>
        <p class="bell-count">{{ texts.ui.count(matched, bellPhrase.length) }}</p>
      </div>
    </div>
    <div class="bell-actions">
      <button class="primary-button" type="button" :disabled="checkingAudio || phase === 'showing' || phase === 'winning'" @click="showPhrase()">{{ phase === 'answer' ? texts.ui.repeat : texts.ui.show }}</button>
      <button v-if="soundBlocked" class="quiet-button" type="button" data-audio-control @click="showWithoutSound">{{ texts.ui.bellWithoutSound }}</button>
      <button class="quiet-button" type="button" :aria-pressed="slow" :disabled="phase === 'showing' || phase === 'winning'" @click="slow = !slow">{{ texts.ui.slow }}</button>
      <AssistButton :visible="assistReady" :pressed="assist" :disabled="phase !== 'answer'" @activate="assist = !assist" />
    </div>
    <span v-if="assist && phase === 'answer' && next" class="sr-only" role="status">{{ texts.ui.nextBell(next.id) }}</span>
  </section>
</template>
