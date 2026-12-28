<script setup lang="ts">
import { texts } from '../data/texts'
import type { OrderItem, OrderKind } from '../game/puzzles'
import macros from '../../ROOM27-playtest-upgrade/assets/macro-food-icons.png?url'
import burpees from '../../ROOM27-playtest-upgrade/assets/santa-burpee-grid.png?url'
import rise from '../assets/santa-burpee-rise.png?url'

const props = defineProps<{ kind: OrderKind; items: readonly OrderItem[]; picked: string[]; suggested?: string }>()
const emit = defineEmits<{ pick: [id: string]; undo: []; clear: []; check: [] }>()
const byId = computed(() => new Map(props.items.map(item => [item.id, item])))
const art = computed(() => props.kind === 'entry' ? macros : burpees)

function sprite(item: OrderItem | undefined) {
  if (!item) return undefined
  if (item.id === 'rise') return { backgroundImage: `url(${rise})`, backgroundSize: '100% 100%' }
  return { backgroundPosition: `${item.tile % 3 * 50}% ${item.tile < 3 ? '0%' : '100%'}` }
}

const direction: Partial<Record<string, string>> = { plank: '←', rise: '↑' }
</script>

<template>
  <div class="order-puzzle" :class="`order-${kind}`" :style="{ '--order-art': `url(${art})` }">
    <div class="order-options" :aria-label="texts.ui.orderChoices">
      <button
        v-for="item in items" :key="item.id" type="button" class="order-option"
        :class="{ 'order-suggested': suggested === item.id }" :disabled="picked.includes(item.id)"
        :aria-label="item.label" :aria-description="item.id === 'plank' ? texts.cards.plankMotion : undefined" :data-item="item.id" @click="emit('pick', item.id)"
      >
        <span class="order-tile" aria-hidden="true" :style="sprite(item)" :data-motion="direction[item.id]" />
        <span v-if="kind === 'entry'" class="order-caption" aria-hidden="true">{{ item.label }}</span>
        <span v-if="picked.includes(item.id)" class="order-number" aria-hidden="true">{{ picked.indexOf(item.id) + 1 }}</span>
      </button>
    </div>
    <ol v-if="picked.length" class="order-picked" :aria-label="texts.ui.selectedOrder">
      <li v-for="id in picked" :key="id" :data-item="id"><span class="order-tile" :style="sprite(byId.get(id))" :data-motion="direction[id]" aria-hidden="true" /><span class="sr-only">{{ byId.get(id)?.label }}</span></li>
    </ol>
    <div class="order-actions">
      <button class="quiet-button" type="button" :disabled="!picked.length" @click="emit('undo')">{{ texts.ui.undo }}</button>
      <button class="quiet-button" type="button" :disabled="!picked.length" @click="emit('clear')">{{ texts.ui.clear }}</button>
      <button class="primary-button" type="button" :disabled="picked.length !== items.length" @click="emit('check')">{{ texts.ui.check }}</button>
    </div>
  </div>
</template>
