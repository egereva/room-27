<script setup lang="ts">
import plateArt from '../assets/bju/plate-base.png?url'
import proteinArt from '../assets/bju/food-protein.png?url'
import fatArt from '../assets/bju/food-fat.png?url'
import carbsArt from '../assets/bju/food-carbs.png?url'
import { texts } from '../data/texts'
import { minimumShare, plateSectors } from '../game/plate'
import type { PlateShares } from '../game/plate'

const props = defineProps<{ shares: PlateShares; suggested?: string }>()
const emit = defineEmits<{ change: [values: PlateShares]; check: [] }>()
// Measure the opaque artwork separately from each PNG's transparent padding.
const foodArt = {
  protein: { src: proteinArt, size: [654, 625], bounds: [76, 68, 599, 584] },
  fat: { src: fatArt, size: [600, 629], bounds: [61, 66, 543, 564] },
  carbs: { src: carbsArt, size: [654, 629], bounds: [38, 73, 626, 556] },
} as const
const percentFormatter = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })
const formatShare = (share: number) => `${percentFormatter.format(share * 100)}%`
const percentValue = (share: number) => Number((share * 100).toFixed(2))
const plate = ref<HTMLElement>()
const dragging = ref<{ index: number; pointer: number }>()
const center = 160
const radius = 125
const rim = 143

function point(turn: number, distance: number) {
  const radians = turn * 2 * Math.PI
  return { x: center + Math.sin(radians) * distance, y: center - Math.cos(radians) * distance }
}

const dividers = computed(() => [props.shares.protein, props.shares.protein + props.shares.fat])
const sectors = computed(() => {
  let start = 0
  return plateSectors.map(id => {
    const share = props.shares[id]
    const from = point(start, radius)
    const to = point(start + share, radius)
    const art = foodArt[id]
    const [left, top, right, bottom] = art.bounds
    // Fit the visible food in a circle tangent to the wedge and the edge of the inner plate.
    const wedge = Math.sin(Math.PI * Math.min(share, .5))
    const distance = radius / (1 + wedge)
    const clearance = distance * wedge - 4
    const scale = 2 * clearance / Math.hypot(right - left, bottom - top)
    const position = point(start + share / 2, distance)
    const image = {
      href: art.src, x: position.x - (left + right) / 2 * scale, y: position.y - (top + bottom) / 2 * scale,
      width: art.size[0] * scale, height: art.size[1] * scale,
    }
    const path = `M ${center} ${center} L ${from.x} ${from.y} A ${radius} ${radius} 0 ${Number(share > .5)} 1 ${to.x} ${to.y} Z`
    start += share
    return { id, share, path, image, label: texts.cards[id] }
  })
})

const handles = computed(() => dividers.value.map((value, index) => {
  const position = point(value, rim)
  return {
    value, position, min: index === 0 ? minimumShare : dividers.value[0]! + minimumShare,
    max: index === 0 ? dividers.value[1]! - minimumShare : 1 - minimumShare,
    label: plateSectors.slice(index, index + 2).map(id => texts.cards[id]).join(' / '),
  }
}))

function move(index: number, requested: number) {
  const { min, max } = handles.value[index]!
  const snapped = requested === min || requested === max ? requested : Math.round(requested * 100) / 100
  const value = Math.max(min, Math.min(max, snapped))
  const first = index === 0 ? value : dividers.value[0]!
  const second = index === 1 ? value : dividers.value[1]!
  const fat = second - first
  if (value !== dividers.value[index]) emit('change', { protein: first, fat, carbs: 1 - (first + fat) })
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
  const turn = Math.atan2(x, -y) / (2 * Math.PI)
  const current = dividers.value[active.index]!
  const delta = ((turn - current + 2.5) % 1) - .5
  move(active.index, current + delta)
}

function stopDrag(event: PointerEvent) {
  if (dragging.value?.pointer === event.pointerId) dragging.value = undefined
}

function moveByKey(index: number, event: KeyboardEvent) {
  const { value, min, max } = handles.value[index]!
  let next: number
  switch (event.key) {
    case 'ArrowRight': case 'ArrowUp': next = value + .01; break
    case 'ArrowLeft': case 'ArrowDown': next = value - .01; break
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
    <div ref="plate" class="macro-plate">
      <svg viewBox="0 0 320 320" aria-hidden="true" focusable="false">
        <image :href="plateArt" x="-11.6" y="-17.925" width="341" height="343.75"/>
        <g v-for="sector in sectors" :key="sector.id" :data-macro="sector.id" :class="[`macro-${sector.id}`, { 'macro-suggested': suggested === sector.id }]">
          <path :d="sector.path" class="macro-slice"/>
          <image v-bind="sector.image"/>
        </g>
        <line x1="160" y1="160" x2="160" :y2="center - radius" class="macro-divider"/>
        <line v-for="(handle, index) in handles" :key="index" x1="160" y1="160" :x2="handle.position.x" :y2="handle.position.y" class="macro-divider"/>
        <circle cx="160" cy="160" r="3" class="macro-hub"/>
      </svg>
      <button
        v-for="(handle, index) in handles" :key="index" type="button" class="macro-handle" role="slider"
        :class="{ 'macro-handle-held': dragging?.index === index }"
        :style="{ left: `${handle.position.x / 3.2}%`, top: `${handle.position.y / 3.2}%` }"
        :aria-label="handle.label" aria-describedby="macro-instructions" :aria-valuemin="percentValue(handle.min)" :aria-valuemax="percentValue(handle.max)"
        :aria-valuenow="percentValue(handle.value)" :aria-valuetext="formatShare(handle.value)"
        @pointerdown="startDrag(index, $event)" @pointermove="drag" @pointerup="stopDrag" @pointercancel="stopDrag" @lostpointercapture="stopDrag"
        @keydown="moveByKey(index, $event)"
      ><span aria-hidden="true"/></button>
    </div>
    <p id="macro-instructions" class="macro-instructions">{{ texts.street.puzzle.drag }}</p>
    <ul class="macro-legend">
      <li v-for="sector in sectors" :key="sector.id" :class="`macro-${sector.id}`">
        {{ sector.label }} <strong :data-share="sector.id">{{ formatShare(sector.share) }}</strong>
      </li>
    </ul>
    <div class="order-actions"><button class="primary-button" type="button" @click="emit('check')">{{ texts.ui.check }}</button></div>
  </div>
</template>
