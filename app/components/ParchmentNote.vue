<script setup lang="ts">
import { texts } from '../data/texts'
import parchment from '../../ROOM27-polish/assets/parchment-note.png?url'
import { safeOrder } from '../game/scenes'
</script>

<template>
  <div class="parchment-sheet">
    <img class="parchment-art" :src="parchment" alt="" width="1448" height="1086" draggable="false">
    <ol class="parchment-note" :aria-label="texts.ui.noteOrder">
      <li v-for="fragment in safeOrder" :key="fragment.id" :data-source="fragment.id"><span class="note-symbol">{{ fragment.icon }}</span><span>{{ fragment.hint }}</span></li>
    </ol>
  </div>
</template>
