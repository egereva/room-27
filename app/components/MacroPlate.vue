<script setup lang="ts">
import sprite from '../../ROOM27-playtest-upgrade/assets/macro-food-icons.png?url'
import { texts } from '../data/texts'
import { minimumShare, plateSectors } from '../game/plate'
import type { PlateShares } from '../game/plate'

const props = defineProps<{ shares: PlateShares; suggested?: string }>()
const emit = defineEmits<{ change: [values: PlateShares]; check: [] }>()
const artOffset = { fat: 0, protein: 724, carbs: 1448 }
const plate = ref<HTMLElement>()
const dragging = ref<{ index: number; pointer: number }>()
const center = 160
const radius = 130
const rim = 138

function point(turn: number, distance: number) {
  const radians = turn * 2 * Math.PI / 100
  return { x: center + Math.sin(radians) * distance, y: center - Math.cos(radians) * distance }
}

const dividers = computed(() => [props.shares.protein, props.shares.protein + props.shares.fat])
const sectors = computed(() => {
  let start = 0
  return plateSectors.map(id => {
    const share = props.shares[id]
    const from = point(start, radius)
    const to = point(start + share, radius)
    const food = point(start + share / 2, 78)
    const size = Math.min(115, share * 4.65)
    const path = `M ${center} ${center} L ${from.x} ${from.y} A ${radius} ${radius} 0 ${Number(share > 50)} 1 ${to.x} ${to.y} Z`
    start += share
    return { id, share, path, size, food, label: texts.cards[id] }
  })
})

const handles = computed(() => dividers.value.map((value, index) => {
  const position = point(value, rim)
  return {
    value, position, min: index === 0 ? minimumShare : dividers.value[0]! + minimumShare,
    max: index === 0 ? dividers.value[1]! - minimumShare : 100 - minimumShare,
    label: plateSectors.slice(index, index + 2).map(id => texts.cards[id]).join(' / '),
  }
}))

function move(index: number, requested: number) {
  const { min, max } = handles.value[index]!
  const value = Math.max(min, Math.min(max, Math.round(requested)))
  const first = index === 0 ? value : dividers.value[0]!
  const second = index === 1 ? value : dividers.value[1]!
  if (value !== dividers.value[index]) emit('change', { protein: first, fat: second - first, carbs: 100 - second })
}

function startDrag(index: number, event: PointerEvent) {
  if (dragging.value || event.button !== 0) return
  const target = event.currentTarget as HTMLButtonElement
  target.setPointerCapture(event.pointerId)
  dragging.value = { index, pointer: event.pointerId }
}

function drag(event: PointerEvent) {
  const active = dragging.value
  if (!active || active.pointer !== event.pointerId || !plate.value) return
  const bounds = plate.value.getBoundingClientRect()
  const x = event.clientX - bounds.left - bounds.width / 2
  const y = event.clientY - bounds.top - bounds.height / 2
  if (Math.hypot(x, y) < bounds.width * .08) return
  const turn = Math.atan2(x, -y) * 50 / Math.PI
  const current = dividers.value[active.index]!
  const delta = ((turn - current + 250) % 100) - 50
  move(active.index, current + delta)
}

function stopDrag(event: PointerEvent) {
  if (dragging.value?.pointer === event.pointerId) dragging.value = undefined
}

function moveByKey(index: number, event: KeyboardEvent) {
  const { value, min, max } = handles.value[index]!
  let next: number
  switch (event.key) {
    case 'ArrowRight': case 'ArrowUp': next = value + 1; break
    case 'ArrowLeft': case 'ArrowDown': next = value - 1; break
    case 'Home': next = min; break
    case 'End': next = max; break
    default: return
  }
  event.preventDefault()
  move(index, next)
}
</script>

<template>
  <div class="macro-puzzle">
    <p id="macro-instructions" class="macro-instructions">{{ texts.street.puzzle.drag }}</p>
    <div ref="plate" class="macro-plate">
      <svg viewBox="0 0 320 320" aria-hidden="true" focusable="false">
        <defs>
          <radialGradient id="plate-rim" cx="45%" cy="26%" r="78%">
            <stop stop-color="#6c467c"/><stop offset=".8" stop-color="#311b48"/><stop offset="1" stop-color="#160e24"/>
          </radialGradient>
          <radialGradient id="plate-protein"><stop stop-color="#285a68"/><stop offset="1" stop-color="#162c42"/></radialGradient>
          <radialGradient id="plate-fat"><stop stop-color="#743254"/><stop offset="1" stop-color="#421d3e"/></radialGradient>
          <radialGradient id="plate-carbs"><stop stop-color="#503c84"/><stop offset="1" stop-color="#302653"/></radialGradient>
          <clipPath v-for="sector in sectors" :id="`plate-clip-${sector.id}`" :key="sector.id"><path :d="sector.path"/></clipPath>
        </defs>
        <circle cx="160" cy="160" r="148" class="macro-rim"/>
        <circle cx="160" cy="160" r="140" class="macro-track"/>
        <circle cx="160" cy="160" r="135" class="macro-inner-rim"/>
        <g v-for="sector in sectors" :key="sector.id" :data-macro="sector.id" :class="[`macro-${sector.id}`, { 'macro-suggested': suggested === sector.id }]">
          <path :d="sector.path" :fill="`url(#plate-${sector.id})`" class="macro-slice"/>
          <g :clip-path="`url(#plate-clip-${sector.id})`">
            <svg :x="sector.food.x - sector.size / 2" :y="sector.food.y - sector.size / 2" :width="sector.size" :height="sector.size" :viewBox="`${artOffset[sector.id]} 0 724 724`">
              <image :href="sprite" width="2172" height="724"/>
            </svg>
          </g>
        </g>
        <path d="M160 30V160 M153 19H167" class="macro-anchor"/>
        <circle cx="160" cy="160" r="6" class="macro-hub"/>
      </svg>
      <button
        v-for="(handle, index) in handles" :key="index" type="button" class="macro-handle" role="slider"
        :class="{ 'macro-handle-held': dragging?.index === index }"
        :style="{ left: `${handle.position.x / 3.2}%`, top: `${handle.position.y / 3.2}%` }"
        :aria-label="handle.label" aria-describedby="macro-instructions" :aria-valuemin="handle.min" :aria-valuemax="handle.max"
        :aria-valuenow="handle.value" :aria-valuetext="`${handle.value}%`"
        @pointerdown="startDrag(index, $event)" @pointermove="drag" @pointerup="stopDrag" @pointercancel="stopDrag" @lostpointercapture="stopDrag"
        @keydown="moveByKey(index, $event)"
      ><span aria-hidden="true"/></button>
    </div>
    <ul class="macro-legend">
      <li v-for="sector in sectors" :key="sector.id" :class="`macro-${sector.id}`">
        {{ sector.label }} <strong :data-share="sector.id">{{ sector.share }}%</strong>
      </li>
    </ul>
    <div class="order-actions"><button class="primary-button" type="button" @click="emit('check')">{{ texts.ui.check }}</button></div>
  </div>
</template>
