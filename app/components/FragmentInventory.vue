<script setup lang="ts">
import { texts } from '../data/texts'
import { fragments } from '../game/scenes'

defineProps<{ count: number }>()
</script>

<template>
  <ul class="fragment-inventory" :aria-label="texts.ui.collected">
    <li v-for="(fragment, index) in fragments" :key="fragment.id" :data-source="fragment.id">
      <span class="fragment-token" :class="{ missing: index >= count }">
        <span class="fragment-symbol" aria-hidden="true">{{ fragment.icon }}</span>
        <b v-if="index < count" class="fragment-digit">{{ fragment.digit }}</b>
        <span v-else class="sr-only">{{ texts.ui.missing }}</span>
      </span>
      <span class="fragment-place">{{ fragment.place }}</span>
    </li>
  </ul>
</template>
