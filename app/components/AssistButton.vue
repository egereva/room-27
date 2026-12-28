<script setup lang="ts">
import { texts } from '../data/texts'

const props = defineProps<{ visible: boolean; disabled?: boolean; pressed?: boolean; arrow?: boolean }>()
const emit = defineEmits<{ activate: [] }>()

function activate() {
  if (props.visible && !props.disabled) emit('activate')
}
</script>

<template>
  <component
    :is="visible ? 'button' : 'span'" class="quiet-button"
    :class="visible ? 'assist-reveal' : 'assist-placeholder'"
    :type="visible ? 'button' : undefined" :disabled="visible ? disabled : undefined"
    :aria-hidden="visible ? undefined : true" :aria-pressed="visible ? pressed : undefined"
    @click="activate"
  >{{ texts.ui.assist }}<span v-if="arrow" aria-hidden="true">↗</span></component>
</template>
