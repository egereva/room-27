<script setup lang="ts">
const dialog = ref<HTMLDialogElement>()
const emit = defineEmits<{ close: [] }>()

onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <dialog ref="dialog" class="game-dialog" aria-labelledby="dialog-title" @cancel.prevent="emit('close')">
    <div class="dialog-inner">
      <button class="icon-button dialog-close" type="button" aria-label="Закрыть окно" @click="emit('close')">×</button>
      <slot />
    </div>
  </dialog>
</template>
