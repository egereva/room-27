<script setup lang="ts">
const props = defineProps<{ rings: readonly number[] }>()
const emit = defineEmits<{ rotate: [index: number] }>()
const directions = ['сверху', 'справа', 'снизу', 'слева']
const names = ['Внешнее кольцо', 'Среднее кольцо', 'Внутреннее кольцо']
const turns = ref([...props.rings])

watch(() => [...props.rings], positions => {
  turns.value = positions.map((position, index) => {
    const previous = turns.value[index] ?? 0
    return previous + (position - previous % 4 + 4) % 4
  })
})

function pickRing(event: MouseEvent) {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const radius = Math.hypot(event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2) / box.width
  emit('rotate', radius > .295 ? 0 : radius > .165 ? 1 : 2)
}
</script>

<template>
  <div class="ring-puzzle">
    <div class="lock-dial" aria-hidden="true" @click="pickRing">
      <span class="dial-target" />
      <span class="dial-ticks" />
      <span v-for="(position, index) in rings" :key="index" class="dial-ring" :style="{ '--ring-inset': `${14 + index * 13}%`, '--ring-turn': `${(turns[index] ?? 0) * 90}deg` }">
        <i :class="{ aligned: position === 0 }" />
      </span>
      <span class="dial-center">✦</span>
    </div>
    <div class="ring-controls" aria-label="Управление кольцами">
      <button v-for="(position, index) in rings" :key="index" type="button" class="ring-button" :class="{ aligned: position === 0 }" :aria-label="`${names[index]}. Метка ${directions[position]}. Повернуть на 90 градусов`" @click="emit('rotate', index)">
        <span>{{ names[index] }}</span><span aria-hidden="true">↻</span>
      </button>
    </div>
  </div>
</template>
