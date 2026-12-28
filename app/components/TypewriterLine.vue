<script setup lang="ts">
defineProps<{ line: { glyphs: readonly string[]; start: number }; visible: number }>()
</script>

<template>
  <span><span v-for="(glyph, index) in line.glyphs" :key="index" :class="{ 'typing-pending': line.start + index >= visible }">{{ glyph }}</span></span>
</template>
