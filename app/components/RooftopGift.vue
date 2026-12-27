<script setup lang="ts">
import { texts } from '../data/texts'
import sheet from '../assets/newyear/gift-box-states.png?url'

defineProps<{ opened: boolean; busy: boolean; moving: boolean }>()
defineEmits<{ open: [event: MouseEvent] }>()
const hidden = ref(false)
function updateVisibility() { hidden.value = document.hidden }
onMounted(() => {
  updateVisibility()
  document.addEventListener('visibilitychange', updateVisibility)
})
onBeforeUnmount(() => document.removeEventListener('visibilitychange', updateVisibility))
</script>

<template>
  <div class="roof-fx" :class="{ 'roof-paused': hidden }" aria-hidden="true">
    <i class="roof-fireworks" /><i class="roof-garland" /><i class="roof-spotlight" />
    <slot />
  </div>
  <button
    type="button" class="roof-box" :class="{ 'roof-box-open': opened, 'roof-box-opening': busy, 'roof-paused': hidden }"
    :style="{ '--gift-sheet': 'url(' + sheet + ')' }" :aria-label="texts.finale.openGiftLabel"
    :disabled="busy || moving" @click="$emit('open', $event)"
  ><span aria-hidden="true" /></button>
</template>
