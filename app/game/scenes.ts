import { texts } from '../data/texts'
import street from '../../ROOM27-final-upgrade/assets/01-street-no-cat.png?url'
import reception from '../../ROOM27-playtest-upgrade/assets/02-reception-clean.png?url'
import corridor from '../../ROOM27-playtest-upgrade/assets/03-corridor-clean.png?url'
import room from '../../ROOM27-playtest-upgrade/assets/04-room-clean.png?url'
import reveal from '../../ROOM27-playtest-upgrade/assets/05-rooftop-clean.png?url'

export type SceneId = 'street' | 'reception' | 'corridor' | 'room' | 'bells' | 'reveal'
export type Target = 'cat' | 'entry' | 'panel' | 'terminal' | 'bell' | 'lift' | 'door' | 'lock' | 'fridge' | 'atlas' | 'papers' | 'container'

export interface Hotspot {
  id: Target
  label: string
  x: number
  y: number
}

interface Scene {
  image: string
  width: number
  height: number
  number: string
  name: string
  description: string
  targets: Hotspot[]
}

export const scenes: Record<SceneId, Scene> = {
  street: {
    image: street, width: 941, height: 1672, number: '01', ...texts.location.street,
    targets: [
      { id: 'cat', label: texts.hotspots.cat, x: 43, y: 75.5 },
      { id: 'entry', label: texts.hotspots.entry, x: 73, y: 49 },
      { id: 'panel', label: texts.hotspots.panel, x: 89.5, y: 47 },
    ],
  },
  reception: {
    image: reception, width: 992, height: 1586, number: '02', ...texts.location.reception,
    targets: [
      { id: 'terminal', label: texts.hotspots.terminal, x: 43, y: 44.5 },
      { id: 'bell', label: texts.hotspots.bell, x: 28.5, y: 50.5 },
      { id: 'cat', label: texts.hotspots.cat, x: 71, y: 70 },
      { id: 'lift', label: texts.hotspots.lift, x: 87, y: 36.5 },
    ],
  },
  corridor: {
    image: corridor, width: 941, height: 1670, number: '03', ...texts.location.corridor,
    targets: [
      { id: 'door', label: texts.hotspots.door, x: 63.5, y: 33.5 },
      { id: 'lock', label: texts.hotspots.lock, x: 64, y: 42.6 },
      { id: 'cat', label: texts.hotspots.cat, x: 65, y: 55 },
    ],
  },
  room: {
    image: room, width: 941, height: 1671, number: '04', ...texts.location.room,
    targets: [
      { id: 'cat', label: texts.hotspots.cat, x: 80, y: 59.4 },
      { id: 'fridge', label: texts.hotspots.fridge, x: 87.6, y: 42.8 },
      { id: 'atlas', label: texts.hotspots.atlas, x: 38, y: 21.3 },
      { id: 'papers', label: texts.hotspots.papers, x: 29.5, y: 53.5 },
      { id: 'container', label: texts.hotspots.container, x: 57.8, y: 46.5 },
    ],
  },
  bells: {
    image: room, width: 941, height: 1671, number: '', ...texts.location.bells, targets: [],
  },
  reveal: {
    image: reveal, width: 993, height: 1584, number: '05', ...texts.location.reveal,
    targets: [],
  },
}

export const fragments = [
  { id: 'entry', digit: '2', icon: texts.room.note.lines[1].symbol, place: texts.location.street.name, hint: texts.room.note.lines[1].text },
  { id: 'terminal', digit: '7', icon: texts.room.note.lines[3].symbol, place: texts.hotspots.terminal, hint: texts.room.note.lines[3].text },
  { id: 'lock', digit: '0', icon: texts.room.note.lines[2].symbol, place: texts.hotspots.lock, hint: texts.room.note.lines[2].text },
  { id: 'atlas', digit: '1', icon: texts.room.note.lines[0].symbol, place: texts.hotspots.atlas, hint: texts.room.note.lines[0].text },
] as const
export type FragmentId = typeof fragments[number]['id']
export const safeOrder = [fragments[3], fragments[0], fragments[2], fragments[1]] as const
export const containerCode = safeOrder.map(fragment => fragment.digit).join('')
