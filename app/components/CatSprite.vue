<script setup lang="ts">
import right from '../assets/newyear/cat-look-right.gif?url'
import rightStill from '../assets/cat-stills/cat-look-right.png?url'
import idle from '../../ROOM27-playtest-upgrade/assets/cat-festive-idle.gif?url'
import hungry from '../../ROOM27-playtest-upgrade/assets/cat-hungry.gif?url'
import pleased from '../../ROOM27-polish/assets/cat-pleased.gif?url'
import fed from '../../ROOM27-playtest-upgrade/assets/cat-fed.gif?url'
import dance from '../../ROOM27-playtest-upgrade/assets/cat-dance.gif?url'
import idleStill from '../assets/cat-stills/cat-festive-idle.png?url'
import hungryStill from '../assets/cat-stills/cat-hungry.png?url'
import pleasedStill from '../assets/cat-stills/cat-pleased.png?url'
import fedStill from '../assets/cat-stills/cat-fed.png?url'
import danceStill from '../assets/cat-stills/cat-dance.png?url'
import type { SceneId } from '../game/scenes'

const props = defineProps<{ scene: SceneId; roomPose: 'hungry' | 'pleased' | 'fed'; receptionPose: 'idle' | 'fed' | 'right' }>()
const poses = {
  right: { image: right, still: rightStill, foot: 97.7, axis: 46.5, dim: 440 },
  idle: { image: idle, still: idleStill, foot: 94, axis: 49, dim: 440 },
  hungry: { image: hungry, still: hungryStill, foot: 90, axis: 49, dim: 416 },
  pleased: { image: pleased, still: pleasedStill, foot: 96.6, axis: 53.1, dim: 352 },
  fed: { image: fed, still: fedStill, foot: 94, axis: 51, dim: 440 },
  dance: { image: dance, still: danceStill, foot: 93, axis: 51, dim: 352 },
}
const placements = {
  street: { x: 42, y: 83, size: 35 },
  reception: { x: 71, y: 79.2, size: 35 },
  corridor: { x: 64.6, y: 60.1, size: 23 },
  room: { x: 81, y: 63.4, size: 33 },
  bells: { x: 81, y: 63.4, size: 33 },
  reveal: { x: 83.8, y: 79.2, size: 34 },
}
const pose = computed(() => props.scene === 'reveal' ? 'dance' : props.scene === 'corridor' || props.scene === 'bells' ? 'fed' : props.scene === 'room' ? props.roomPose : props.scene === 'reception' ? props.receptionPose : 'idle')
const sprite = computed(() => poses[pose.value])
const position = computed(() => placements[props.scene])

onMounted(() => {
  const preloads = props.scene === 'room' ? [poses.pleased, poses.fed]
    : props.scene === 'reception' ? [poses.fed, poses.right] : props.scene === 'bells' ? [poses.dance] : []
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  for (const pose of preloads) {
    const image = new Image()
    if (props.scene === 'bells') image.fetchPriority = 'low'
    image.src = reduced ? pose.still : pose.image
    void image.decode().catch(() => undefined)
  }
})
</script>

<template>
  <div class="scene-cat" :style="{ left: `${position.x}%`, top: `${position.y}%`, width: `${position.size}%` }" :data-pose="pose" aria-hidden="true">
    <picture :key="pose" class="cat-picture" :style="{ '--cat-axis': `${sprite.axis}%`, '--cat-foot': `${sprite.foot}%` }">
      <source :srcset="sprite.still" media="(prefers-reduced-motion: reduce)">
      <img :src="sprite.image" alt="" :width="sprite.dim" :height="sprite.dim" draggable="false">
    </picture>
  </div>
</template>
