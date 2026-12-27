<script setup lang="ts">
import { texts } from '../data/texts'
const dialog = ref<HTMLDialogElement>()
const emit = defineEmits<{ close: [] }>()

onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <dialog ref="dialog" class="game-dialog" aria-labelledby="dialog-title" @cancel.prevent="emit('close')">
    <div class="dialog-inner">
      <button class="icon-button dialog-close" type="button" :aria-label="texts.ui.close" @click="emit('close')">×</button>
      <slot />
    </div>
  </dialog>
</template>
