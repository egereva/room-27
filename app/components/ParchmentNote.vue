<script setup lang="ts">
import { texts } from '../data/texts'
import parchment from '../../ROOM27-polish/assets/parchment-note.png?url'
import { safeOrder } from '../game/scenes'
import Typewriter from './Typewriter.vue'
import TypewriterLine from './TypewriterLine.vue'

withDefaults(defineProps<{ read?: boolean }>(), { read: true })
defineEmits<{ finish: [] }>()
const hints = safeOrder.map(fragment => fragment.hint)
</script>

<template>
  <Typewriter class="parchment-sheet" :blocks="hints" :read="read" @finish="$emit('finish')">
    <template #copy="{ lines, visible }">
      <img class="parchment-art" :src="parchment" alt="" width="1448" height="1086" draggable="false">
      <ol class="parchment-note" :aria-label="texts.ui.noteOrder">
        <li v-for="(fragment, index) in safeOrder" :key="fragment.id" :data-source="fragment.id">
          <span class="note-symbol">{{ fragment.icon }}</span>
          <TypewriterLine :line="lines[index]!" :visible="visible" />
        </li>
      </ol>
    </template>
    <template #actions="{ done }"><slot name="actions" :done="done" /></template>
  </Typewriter>
</template>
