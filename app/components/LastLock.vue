<script setup lang="ts">
import { texts } from '../data/texts'
import frame from '../../ROOM27-polish/assets/last-lock-frame.png?url'
import { demoCode } from '../game/gift'

const props = defineProps<{ claimed: boolean; unlocked: boolean; demoMode: boolean; demoFill: number; checking: boolean }>()
const emit = defineEmits<{ verify: [value: string]; activate: []; continue: []; click: [] }>()
const digits = ref(Array<number>(8).fill(0))
const direction = ref('up')
const lock = ref<HTMLElement>()
let gesture: { index: number; pointer: number; x: number; y: number } | undefined
let suppressedClick: number | undefined
let lastWheelEvent = -Infinity

watch(() => props.demoFill, value => { if (props.demoMode && value) fill(demoCode) })

function fill(code: string) {
  const values = [...code].map(Number)
  if (digits.value.some((digit, index) => digit !== values[index])) {
    direction.value = 'up'
    digits.value = values
    emit('click')
  }
}

function setDigit(index: number, value: number, step = 1) {
  if (digits.value[index] === value) return
  direction.value = step > 0 ? 'up' : 'down'
  digits.value[index] = value
  emit('click')
}

function spin(index: number, step: number) {
  setDigit(index, ((digits.value[index] ?? 0) + step + 10) % 10, step)
}

function key(event: KeyboardEvent, index: number) {
  if (/^\d$/.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault()
    return setDigit(index, Number(event.key))
  }
  if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    event.preventDefault()
    return spin(index, event.key === 'ArrowUp' ? 1 : -1)
  }
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    lock.value?.querySelectorAll<HTMLButtonElement>('.digit-wheel')[index + (event.key === 'ArrowRight' ? 1 : -1)]?.focus()
  }
}

function paste(event: ClipboardEvent) {
  const code = event.clipboardData?.getData('text').trim()
  if (!code || !/^\d{8}$/.test(code)) return
  event.preventDefault()
  fill(code)
}

function tap(event: MouseEvent, index: number) {
  if (suppressedClick === index && event.detail !== 0) {
    suppressedClick = undefined
    return
  }
  if (event.detail === 0) spin(index, 1)
  else spinAtPointer(event, index)
}

function spinAtPointer(event: MouseEvent, index: number) {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  spin(index, event.clientY < box.top + box.height / 2 ? 1 : -1)
}

function pointerDown(event: PointerEvent, index: number) {
  if (!event.isPrimary || event.button !== 0) return
  suppressedClick = undefined
  gesture = { index, pointer: event.pointerId, x: event.clientX, y: event.clientY }
  const wheel = event.currentTarget as HTMLElement
  wheel.setPointerCapture(event.pointerId)
}

function pointerUp(event: PointerEvent, index: number) {
  const start = gesture
  if (!start || start.index !== index || start.pointer !== event.pointerId) return
  gesture = undefined
  const delta = event.clientY - start.y
  const horizontal = Math.abs(event.clientX - start.x)
  if (Math.abs(delta) >= 14 && Math.abs(delta) > horizontal) {
    suppressedClick = index
    spin(index, delta < 0 ? 1 : -1)
  } else if (event.pointerType === 'touch' && Math.abs(delta) < 14 && horizontal < 14) {
    suppressedClick = index
    spinAtPointer(event, index)
  }
}

function scroll(event: WheelEvent, index: number) {
  const now = performance.now()
  const interval = now - lastWheelEvent
  lastWheelEvent = now
  if (interval > 140 && Math.abs(event.deltaY) >= 4) spin(index, event.deltaY < 0 ? 1 : -1)
}

function submit() {
  if (props.unlocked) emit('continue')
  else if (props.claimed) emit('activate')
  else emit('verify', digits.value.join(''))
}
</script>

<template>
  <div class="last-lock" :class="{ 'last-lock-open': unlocked }">
    <p>{{ texts.room.personalLock.instruction }}</p>
    <form class="last-lock-form" @submit.prevent="submit">
      <div v-if="!claimed && !unlocked" ref="lock" class="lock-frame" :style="{ '--lock-art': `url(${frame})` }" role="group" :aria-label="texts.ui.wheels" @paste="paste">
        <button
          v-for="(digit, index) in digits" :key="index" type="button" class="digit-wheel"
          role="spinbutton" :aria-label="texts.ui.wheel(index + 1)" aria-valuemin="0" aria-valuemax="9" :aria-valuenow="digit"
          @keydown="key($event, index)" @wheel.prevent="scroll($event, index)" @click="tap($event, index)"
          @pointerdown="pointerDown($event, index)" @pointerup="pointerUp($event, index)" @pointercancel="gesture = undefined"
        >
          <span class="wheel-window" aria-hidden="true"><Transition :name="`digit-${direction}`"><b :key="digit">{{ digit }}</b></Transition></span>
        </button>
      </div>
      <div v-else class="lock-frame lock-status" :style="{ '--lock-art': `url(${frame})` }"><span>{{ unlocked ? texts.room.personalLock.success : texts.ui.cardActive }}</span></div>
      <button type="submit" class="primary-button wide-button" :disabled="checking">{{ unlocked ? texts.room.personalLock.nextButton : texts.room.personalLock.openButton }} <span aria-hidden="true">→</span></button>
    </form>
    <p v-if="demoMode && !claimed && !unlocked" class="demo-note"><strong>{{ texts.ui.demo }}</strong> {{ texts.ui.demoHint }}</p>
  </div>
</template>
