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
    image: street, width: 941, height: 1672, number: '01', name: 'Улица',
    description: 'Заснеженный переулок и дверь под вывеской 27.',
    targets: [
      { id: 'cat', label: 'Рыжий кот', x: 43, y: 75.5 },
      { id: 'entry', label: 'Входная дверь', x: 73, y: 49 },
      { id: 'panel', label: 'Входная панель', x: 89.5, y: 47 },
    ],
  },
  reception: {
    image: reception, width: 992, height: 1586, number: '02', name: 'Ресепшен',
    description: 'Стойка с терминалом и колокольчиком, за ней лифт. Кот сидит на ковре.',
    targets: [
      { id: 'terminal', label: 'Терминал', x: 43, y: 44.5 },
      { id: 'bell', label: 'Колокольчик на стойке', x: 28.5, y: 50.5 },
      { id: 'cat', label: 'Рыжий кот', x: 71, y: 70 },
      { id: 'lift', label: 'Лифт', x: 87, y: 36.5 },
    ],
  },
  corridor: {
    image: corridor, width: 941, height: 1670, number: '03', name: 'Коридор',
    description: 'В конце коридора дверь с номером 27, светящийся круглый замок и кот.',
    targets: [
      { id: 'door', label: 'Дверь комнаты 27', x: 63.5, y: 33.5 },
      { id: 'lock', label: 'Круглый замок', x: 64, y: 42.6 },
      { id: 'cat', label: 'Рыжий кот', x: 65, y: 55 },
    ],
  },
  room: {
    image: room, width: 941, height: 1671, number: '04', name: 'Комната 27',
    description: 'Под лампой стоит сейф. У кровати красный холодильник, на стене звёздная схема, рядом сидит кот.',
    targets: [
      { id: 'cat', label: 'Рыжий кот', x: 80, y: 59.4 },
      { id: 'fridge', label: 'Красный холодильник', x: 87.6, y: 42.8 },
      { id: 'atlas', label: 'Звёздный атлас', x: 38, y: 21.3 },
      { id: 'papers', label: 'Записка на столе', x: 29.5, y: 53.5 },
      { id: 'container', label: 'Панель сейфа', x: 57.8, y: 46.5 },
    ],
  },
  bells: {
    image: room, width: 941, height: 1671, number: '', name: 'Колокольчики',
    description: '', targets: [],
  },
  reveal: {
    image: reveal, width: 993, height: 1584, number: '05', name: 'Подарок',
    description: 'Барабанная установка в свете фонарей, кот и фейерверк над заснеженной крышей.',
    targets: [],
  },
}

export const story = {
  date: '31 декабря 2026',
  invitation: 'Ты получила приглашение в место, которого нет ни на одной карте. У входа тебя уже ждут.',
  identity: 'Последний замок. Ключ к нему ты знаешь с начала своей истории',
  reveal: 'Пусть новый год звучит именно так, как хочется тебе. С Новым 2027 годом!',
}

export const fragments = [
  { id: 'entry', digit: '2', icon: '◇', place: 'Улица', hint: 'Вернись к порогу' },
  { id: 'terminal', digit: '7', icon: '▣', place: 'Терминал', hint: 'А звонок оставь напоследок' },
  { id: 'lock', digit: '0', icon: '◎', place: 'Круглый замок', hint: 'Вспомни три кольца' },
  { id: 'atlas', digit: '1', icon: '✦', place: 'Звёздный атлас', hint: 'Начни со звёзд' },
] as const
export type FragmentId = typeof fragments[number]['id']
export const safeOrder = [fragments[3], fragments[0], fragments[2], fragments[1]] as const
export const containerCode = safeOrder.map(fragment => fragment.digit).join('')
