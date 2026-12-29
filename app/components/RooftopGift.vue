<script setup lang="ts">
import { texts } from '../data/texts'

defineProps<{ opened: boolean; busy: boolean; sheet?: string }>()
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
    type="button" class="roof-box" :class="{ 'roof-box-open': opened, 'roof-paused': hidden }"
    :style="sheet ? { '--gift-sheet': `url(${sheet})` } : undefined" :aria-label="texts.finale.openGiftLabel"
    :disabled="busy" @click="$emit('open', $event)"
  >
    <span v-if="sheet" class="roof-box-art" aria-hidden="true" />
    <span v-else class="roof-box-fallback">Забирай!</span>
    <span class="roof-box-mark" aria-hidden="true">✦</span>
  </button>
</template>
