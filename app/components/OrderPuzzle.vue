<script setup lang="ts">
import { texts } from '../data/texts'
import type { OrderItem } from '../game/puzzles'

const props = defineProps<{ items: readonly OrderItem[]; picked: string[]; suggested?: string }>()
const emit = defineEmits<{ pick: [id: string]; undo: []; clear: []; check: [] }>()
const byId = computed(() => new Map(props.items.map(item => [item.id, item])))

const tileStyle = (item: OrderItem | undefined) => item && 'image' in item ? { backgroundImage: `url(${item.image})` } : undefined
</script>

<template>
  <div class="order-puzzle order-terminal">
    <div class="order-options" :aria-label="texts.ui.orderChoices">
      <button
        v-for="item in items" :key="item.id" type="button" class="order-option"
        :class="{ 'order-suggested': suggested === item.id }" :disabled="picked.includes(item.id)"
        :aria-label="item.label" :aria-description="item.id === 'plank' ? texts.cards.plankMotion : undefined" :data-item="item.id" @click="emit('pick', item.id)"
      >
        <span class="order-tile" aria-hidden="true" :style="tileStyle(item)" />
        <span v-if="picked.includes(item.id)" class="order-number" aria-hidden="true">{{ picked.indexOf(item.id) + 1 }}</span>
      </button>
    </div>
    <ol v-if="picked.length" class="order-picked" :aria-label="texts.ui.selectedOrder">
      <li v-for="id in picked" :key="id" :data-item="id"><span class="order-tile" :style="tileStyle(byId.get(id))" aria-hidden="true" /><span class="sr-only">{{ byId.get(id)?.label }}</span></li>
    </ol>
    <div class="order-actions">
      <button class="quiet-button" type="button" :disabled="!picked.length" @click="emit('undo')">{{ texts.ui.undo }}</button>
      <button class="quiet-button" type="button" :disabled="!picked.length" @click="emit('clear')">{{ texts.ui.clear }}</button>
      <button class="primary-button" type="button" :disabled="picked.length !== items.length" @click="emit('check')">{{ texts.ui.check }}</button>
    </div>
  </div>
</template>
