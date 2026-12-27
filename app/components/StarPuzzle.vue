<script setup lang="ts">
import { texts } from '../data/texts'
import { stars } from '../game/puzzles'

const props = defineProps<{ count: number; assisted: boolean }>()
const emit = defineEmits<{ pick: [index: number]; undo: [] }>()
const skyAspect = 1.65
const sky = ref<HTMLElement>()
const dust = Array.from({ length: 43 }, (_, index) => ({
  x: (index * 47 + 7) % 97 + 1,
  y: (index * 31 + index % 5 * 3 + 11) % 93 + 3,
  opacity: .2 + index % 7 * .09,
  size: 1 + index % 3,
}))
const lines = computed(() => stars.slice(1, props.count).map((end, index) => {
  const start = stars[index]!
  const dx = end.x - start.x
  const dy = (end.y - start.y) / skyAspect
  return {
    left: `${start.x}%`, top: `${start.y}%`, width: `${Math.hypot(dx, dy)}%`,
    transform: `rotate(${Math.atan2(dy, dx)}rad)`,
  }
}))

function pick(index: number, event: MouseEvent) {
  emit('pick', index)
  if (event.detail === 0) void nextTick(() => {
    const next = sky.value?.querySelector<HTMLButtonElement>('.sky-star-next')
    const answer = sky.value?.closest('dialog')?.querySelector<HTMLInputElement>('#atlas-answer')
    const target = next ?? answer
    target?.focus()
  })
}
</script>

<template>
  <div class="star-puzzle">
    <div ref="sky" class="star-sky" :aria-label="texts.ui.sky">
      <i v-for="(speck, index) in dust" :key="`dust-${index}`" class="sky-dust" aria-hidden="true" :style="{ left: `${speck.x}%`, top: `${speck.y}%`, opacity: speck.opacity, width: `${speck.size}px`, height: `${speck.size}px` }" />
      <i v-for="(line, index) in lines" :key="`line-${index}`" class="sky-line" aria-hidden="true" :style="line" />
      <template v-for="(star, index) in stars" :key="index">
        <button v-if="index === count" type="button" class="sky-star sky-star-next" :class="{ 'sky-star-assisted': assisted }" :style="{ left: `${star.x}%`, top: `${star.y}%` }" :aria-label="texts.ui.star(index + 1)" @click="pick(index, $event)"><span aria-hidden="true">✦</span><small aria-hidden="true">{{ index + 1 }}</small></button>
        <span v-else class="sky-point" :class="{ 'sky-point-joined': index < count }" :style="{ left: `${star.x}%`, top: `${star.y}%` }" aria-hidden="true" />
      </template>
    </div>
    <div class="star-actions">
      <span class="field-label" role="status">{{ count }} / {{ stars.length }}</span>
      <button class="quiet-button" type="button" :disabled="count === 0" @click="emit('undo')">{{ texts.ui.undoStar }}</button>
    </div>
  </div>
</template>
