<script setup lang="ts">
import BellChallenge from './components/BellChallenge.vue'
import CatSprite from './components/CatSprite.vue'
import LastLock from './components/LastLock.vue'
import FragmentInventory from './components/FragmentInventory.vue'
import ParchmentNote from './components/ParchmentNote.vue'
import RingLock from './components/RingLock.vue'
import GameDialog from './components/GameDialog.vue'
import OrderPuzzle from './components/OrderPuzzle.vue'
import StarPuzzle from './components/StarPuzzle.vue'
import { demoClaimKey, demoCode, giftService, resetDemoClaim } from './game/gift'
import { fragmentSteps, newProgress, readProgress, saveProgress, steps } from './game/progress'
import type { Step } from './game/progress'
import { orders, shuffledOrder, stars, treats } from './game/puzzles'
import type { OrderKind, TreatId } from './game/puzzles'
import { containerCode, fragments, scenes, story } from './game/scenes'
import type { FragmentId, SceneId, Target } from './game/scenes'
import { playEffect, playMechanismClick, playSound, prepareSound, readSoundPreference, revealBeatSeconds, saveSoundPreference, stopEffects, stopSound, warmEffects } from './game/sound'
import type { Effect } from './game/sound'
import openSafeArt from '../ROOM27-playtest-upgrade/assets/open-safe.png?url'
import trayArt from '../ROOM27-final-upgrade/assets/treat-tray.png?url'

type Panel = OrderKind | 'reward' | 'lock' | 'tray' | 'atlas' | 'papers' | 'container' | 'open-safe' | 'personal' | 'fragments' | 'settings'

const progress = ref(newProgress())
const ready = ref(false)
const claimed = ref(false)
const developer = ref(false)
const sound = ref(false)
const panel = ref<Panel | null>(null)
const sceneTitle = ref<HTMLElement>()
const startButton = ref<HTMLButtonElement>()
const feedback = ref('')
const hint = ref('')
const hintLevel = ref(0)
const input = ref('')
const orderItems = computed(() => {
  const kind = panel.value
  if (kind !== 'entry' && kind !== 'terminal') return []
  return progress.value.layout.flatMap(id => orders[kind].filter(item => item.id === id))
})
const suggested = ref<string>()
const starAssist = ref(false)
const demoFill = ref(0)
const catReply = ref('')
const catReplyKey = ref(0)
const safeReference = ref<'papers' | 'fragments'>()
const reward = computed(() => fragments.find(fragment => fragment.id === progress.value.reward))
const rewardPulse = ref(false)
const cueTarget = ref<Target | null>(null)
const notice = ref('')
const moving = ref(false)
const revealAnimation = ref(false)
const working = ref(false)
const fridgeGlow = ref(false)
const feedPhase = ref<'closing' | 'pleased' | 'settling'>()
const roomPose = computed(() => feedPhase.value === 'closing' ? 'hungry' : feedPhase.value === 'pleased' ? 'pleased' : atLeast('atlas') ? 'fed' : 'hungry')
const roomWave = ref(false)
let origin: HTMLElement | null = null
let revealSoundPending = false
let noticeTimer: ReturnType<typeof setTimeout> | undefined
let moveTimer: ReturnType<typeof setTimeout> | undefined
let attentionTimer: ReturnType<typeof setTimeout> | undefined
let idleTimer: ReturnType<typeof setTimeout> | undefined
let replyTimer: ReturnType<typeof setTimeout> | undefined
let unlockTimer: ReturnType<typeof setTimeout> | undefined
let wakeTimer: ReturnType<typeof setTimeout> | undefined
let inventoryTimer: ReturnType<typeof setTimeout> | undefined
let feedFrame = 0
let feedTimer: ReturnType<typeof setTimeout> | undefined

const sceneOrder: Record<Step, SceneId> = {
  intro: 'street', street: 'street', 'street-open': 'street', reception: 'reception', 'reception-awake': 'reception', key: 'reception',
  corridor: 'corridor', 'corridor-open': 'corridor', room: 'room', atlas: 'room', note: 'room', safe: 'room',
  'safe-open': 'room', personal: 'room', 'pass-open': 'room',
  bells: 'bells', reveal: 'reveal',
}
const sceneId = computed(() => sceneOrder[progress.value.step])
const scene = computed(() => scenes[sceneId.value])
const intro = computed(() => progress.value.step === 'intro')
const atLeast = (step: Step) => steps.indexOf(progress.value.step) >= steps.indexOf(step)
const fragmentCount = computed(() => fragments.filter(fragment => atLeast(fragmentSteps[fragment.id])).length)
const guideTargets: Partial<Record<Step, Target>> = {
  'street-open': 'entry', 'reception-awake': 'terminal', key: 'lift', 'corridor-open': 'door', atlas: 'atlas', note: 'papers', safe: 'container',
}
const guideTarget = computed(() => feedPhase.value || reward.value ? undefined : guideTargets[progress.value.step])
const visibleTargets = computed(() => scene.value.targets.filter(({ id }) => {
  if (id === 'atlas') return atLeast('atlas') && !feedPhase.value
  if (id === 'papers') return atLeast('note') && !reward.value
  if (id === 'container') return atLeast('safe') && !feedPhase.value
  return true
}))
const nextScene = computed(() => {
  if (intro.value || sceneId.value === 'room') return undefined
  const ids: SceneId[] = ['street', 'reception', 'corridor', 'room', 'bells', 'reveal']
  const next = ids[ids.indexOf(sceneId.value) + 1]
  return next ? scenes[next].image : undefined
})
const progressMessage = computed(() => {
  switch (progress.value.step) {
    case 'street': return 'Найди вход.'
    case 'street-open': return 'Вход открыт. Заходи.'
    case 'reception': return 'У стойки тихо.'
    case 'reception-awake': return 'Терминал проснулся.'
    case 'key': return 'Электронный ключ у тебя. Пора к лифту.'
    case 'corridor': return 'Найди комнату 27.'
    case 'corridor-open': return 'Замок открыт. Войди в комнату 27.'
    case 'room': return 'Осмотрись.'
    case 'atlas': return 'На стене висит звёздная схема.'
    case 'note': return 'На столе стала видна записка.'
    case 'safe': return 'Сейф на столе готов к вводу кода.'
    case 'safe-open': return 'Сейф открыт.'
    case 'personal': return 'Остался личный пропуск.'
    default: return ''
  }
})
const panelTitles: Record<Panel, string> = {
  entry: 'Энергетический замок', terminal: 'Терминал', reward: 'Цифра найдена', lock: 'Замок комнаты 27',
  tray: 'Чем угостим?', atlas: 'Звёздный атлас', papers: 'Записка на столе',
  container: 'Сейф', 'open-safe': 'Открытый сейф', personal: 'Последний замок', fragments: 'Фрагменты кода', settings: 'Настройки',
}
const snow = Array.from({ length: 22 }, (_, index) => ({
  left: `${(index * 47 + 13) % 103}%`, '--fall-time': `${10 + index % 8}s`, '--fall-delay': `${-index * 1.57}s`,
  '--flake-size': `${1 + index % 3}px`, '--drift': `${8 + index % 5 * 6}px`,
}))

watch(progress, value => {
  if (ready.value) saveProgress(value)
}, { deep: true, flush: 'sync' })
watch(() => progress.value.step, armFridgeLight)

function refreshClaim(event: StorageEvent) {
  if (event.key === demoClaimKey || event.key === null) void giftService.isClaimed().then(value => { claimed.value = value })
}

onMounted(async () => {
  progress.value = readProgress()
  sound.value = readSoundPreference()
  developer.value = new URLSearchParams(location.search).get('dev') === '1'
  claimed.value = await giftService.isClaimed()
  ready.value = true
  if (progress.value.step === 'safe-open') open('open-safe')
  if (progress.value.step === 'personal' || progress.value.step === 'pass-open') open('personal')
  if (reward.value) open('reward')
  window.addEventListener('storage', refreshClaim)
})

onBeforeUnmount(() => {
  window.removeEventListener('storage', refreshClaim)
  clearSceneTimers()
  stopSound()
  stopEffects()
})

function toggleSound() {
  sound.value = !sound.value
  saveSoundPreference(sound.value)
  if (!sound.value) {
    revealSoundPending = false
    stopSound()
    stopEffects()
  } else if (sceneId.value === 'bells') prepareSound()
  else warmEffects()
}

function startAmbience(event: MouseEvent) {
  if (!event.isTrusted || !sound.value || intro.value || sceneId.value === 'reveal' || sceneId.value === 'bells') return
  warmEffects()
  playSound('ambience')
}

function startGame(enabled: boolean) {
  sound.value = enabled
  saveSoundPreference(enabled)
  if (enabled) {
    warmEffects()
    playSound('ambience')
  } else {
    stopEffects()
    stopSound()
  }
  go('street')
  speak('Ну наконец-то. Пойдём, тут кое-что есть')
}

function clearSceneTimers() {
  for (const timer of [noticeTimer, moveTimer, attentionTimer, idleTimer, replyTimer, feedTimer, unlockTimer, wakeTimer, inventoryTimer]) clearTimeout(timer)
  cancelAnimationFrame(feedFrame)
}

function armFridgeLight() {
  clearTimeout(idleTimer)
  fridgeGlow.value = false
  if (progress.value.step === 'room' && !panel.value) {
    idleTimer = setTimeout(() => { fridgeGlow.value = true }, 22500)
  }
}

function say(text: string, target?: Target) {
  notice.value = text
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => { notice.value = '' }, 6200)
  if (target) {
    cueTarget.value = target
    clearTimeout(attentionTimer)
    attentionTimer = setTimeout(() => { cueTarget.value = null }, 2000)
  }
}

function speak(text: string, target: Target = 'cat') {
  catReply.value = text
  catReplyKey.value++
  clearTimeout(replyTimer)
  replyTimer = setTimeout(() => { catReply.value = '' }, text.length > 38 ? 6200 : 4300)
  if (target !== 'cat') {
    cueTarget.value = target
    clearTimeout(attentionTimer)
    attentionTimer = setTimeout(() => { cueTarget.value = null }, 2200)
  }
}

function effect(name: Effect, duration?: number) {
  if (sound.value) playEffect(name, duration)
}

function mechanismClick() {
  if (sound.value) playMechanismClick()
}

function open(next: Panel, target?: EventTarget | null) {
  if (!panel.value) origin = target instanceof HTMLElement ? target : null
  if ((next === 'terminal' || next === 'entry') && !progress.value.layout.length) progress.value.layout = shuffledOrder(next)
  suggested.value = undefined
  safeReference.value = undefined
  starAssist.value = false
  demoFill.value = 0
  feedback.value = ''
  hint.value = ''
  hintLevel.value = 0
  input.value = ''
  panel.value = next
  armFridgeLight()
}

async function close(restoreFocus = true) {
  const returnTo = origin
  const trayClosed = panel.value === 'tray'
  const acknowledged = panel.value === 'reward' ? progress.value.reward : null
  origin = null
  if (panel.value === 'papers' && progress.value.step === 'note') setStep('safe')
  if (acknowledged) progress.value.reward = null
  panel.value = null
  armFridgeLight()
  await nextTick()
  if (trayClosed) effect('doorClose')
  if (acknowledged) {
    rewardPulse.value = true
    clearTimeout(inventoryTimer)
    inventoryTimer = setTimeout(() => { rewardPulse.value = false }, 1100)
    if (acknowledged === 'terminal') speak('Вот это разминка. Нам — в лифт', 'lift')
    if (acknowledged === 'lock') speak('Открыто. Заходи!', 'door')
    if (acknowledged === 'atlas') speak('Теперь у тебя всё. Посмотри, что на столе', 'papers')
  }
  if (restoreFocus) {
    const next = acknowledged && document.querySelector<HTMLElement>('.hotspot-guide')
    const target = next || (returnTo?.isConnected ? returnTo : sceneTitle.value ?? startButton.value)
    target?.focus()
  }
}

function setStep(step: Step, reward: FragmentId | null = null) {
  progress.value = { ...progress.value, step, reward, order: [], layout: [] }
}

function grantFragment(id: FragmentId) {
  if (atLeast(fragmentSteps[id])) return
  setStep(fragmentSteps[id], id)
  const acknowledge = () => {
    if (progress.value.reward !== id) return
    open('reward')
    void nextTick(() => id === 'lock' ? effect('safeUnlock') : effect('deskBell', .64))
  }
  if (id === 'lock' && !matchMedia('(prefers-reduced-motion: reduce)').matches) unlockTimer = setTimeout(acknowledge, 230)
  else acknowledge()
}

function go(step: Step) {
  const changedScene = sceneOrder[step] !== sceneId.value
  moving.value = changedScene
  notice.value = ''
  cueTarget.value = null
  revealAnimation.value = step === 'reveal'
  if (changedScene) catReply.value = ''
  if (step === 'bells') {
    stopSound()
    stopEffects()
  }
  setStep(step)
  void close(false)
  clearTimeout(moveTimer)
  const focusScene = () => {
    moving.value = false
    if (sceneId.value === 'bells') document.getElementById('bells-title')?.focus()
    else sceneTitle.value?.focus()
    if (step === 'reception') speak('Тихо-то как. Может, позвоним?')
    if (step === 'corridor') speak('Нам сюда', 'lock')
  }
  if (changedScene) {
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : step === 'reveal' ? 1000 : 510
    moveTimer = setTimeout(focusScene, duration)
  } else void nextTick(focusScene)
}

function catHint() {
  if (feedPhase.value) return
  switch (progress.value.step) {
    case 'street': return speak('Сначала нужно открыть дверь', 'panel')
    case 'street-open': return speak('Дверь открыта.', 'entry')
    case 'reception': return speak('Тихо-то как. Может, позвоним?')
    case 'reception-awake': return speak('О, проснулся!', 'terminal')
    case 'key': return speak('Вот это разминка. Нам — в лифт', 'lift')
    case 'corridor': return speak('Нам сюда', 'lock')
    case 'corridor-open': return speak('Открыто. Заходи!', 'door')
    case 'room': return speak('Без перекуса не работаю. Поищи тут что-нибудь сносное')
    case 'atlas': return speak('Взгляни на звёзды', 'atlas')
    case 'note': return speak('Теперь у тебя всё. Посмотри, что на столе', 'papers')
    case 'safe': return speak('Сейф ждёт.', 'container')
    case 'safe-open':
    case 'personal': return speak('Так-так. Это уже кое-что интересное')
  }
}

function enterDoor(step: Step) {
  effect('doorOpen')
  go(step)
}

function interact(target: Target, event: MouseEvent) {
  if (moving.value || progress.value.reward || feedPhase.value) return
  armFridgeLight()
  const opener = event.currentTarget
  const step = progress.value.step
  switch (target) {
    case 'cat': return catHint()
    case 'entry':
      if (step === 'street-open') return enterDoor('reception')
      return speak('Сначала нужно открыть дверь', 'panel')
    case 'panel':
      return step === 'street-open' ? say('Доступ открыт. Дверь ждёт.', 'entry') : open('entry', opener)
    case 'terminal':
      if (step === 'reception') return say('Нет сигнала.')
      return step === 'key' ? speak('Нам — в лифт', 'lift') : open('terminal', opener)
    case 'bell':
      if (step !== 'reception') return
      setStep('reception-awake')
      void nextTick(() => effect('deskBell'))
      wakeTimer = setTimeout(() => {
        if (progress.value.step === 'reception-awake' && !panel.value) speak('О, проснулся!', 'terminal')
      }, 630)
      return
    case 'lift':
      if (step === 'key') return enterDoor('corridor')
      return say('Лифту нужен электронный ключ.')
    case 'door':
      if (step === 'corridor-open') return enterDoor('room')
      return say('Дверь заперта. Круглый замок ещё светится.', 'lock')
    case 'lock':
      return step === 'corridor-open' ? say('Замок открыт.', 'door') : open('lock', opener)
    case 'fridge':
      if (step === 'room') {
        open('tray', opener)
        return void nextTick(() => effect('doorOpen'))
      }
      return speak('Кот уже перекусил.')
    case 'atlas':
      return step === 'atlas' ? open('atlas', opener) : say('В атласе уже собрана фигура.', 'papers')
    case 'papers': return open('papers', opener)
    case 'container':
      if (step === 'personal' || step === 'pass-open') return open('personal', opener)
      if (step === 'safe-open') return open('open-safe', opener)
      return open('container', opener)
  }
}

function rotateRing(index: number) {
  if (progress.value.step !== 'corridor') return
  const value = progress.value.rings[index]
  if (value === undefined) return
  mechanismClick()
  const rings = [...progress.value.rings] as typeof progress.value.rings
  rings[index] = (value + 1) % 4
  if (rings.every(position => position === 0)) {
    grantFragment('lock')
    progress.value.rings = rings
  } else progress.value.rings = rings
}

function pickOrder(id: string) {
  if (progress.value.order.includes(id)) return
  progress.value.order.push(id)
  feedback.value = ''
  suggested.value = undefined
}

function clearOrder(all = false) {
  if (all) progress.value.order = []
  else progress.value.order.pop()
  feedback.value = ''
  suggested.value = undefined
}

function checkOrder() {
  const kind = panel.value
  if (kind !== 'terminal' && kind !== 'entry') return
  if (orders[kind].every((item, index) => item.id === progress.value.order[index])) grantFragment(kind)
  else feedback.value = kind === 'entry' ? 'Не совсем. Начни с самой маленькой доли' : 'Кажется, Дед Мороз немного запутался. Попробуй ещё'
}

async function selectTreat(id: TreatId) {
  if (panel.value !== 'tray' || progress.value.step !== 'room') return
  const treat = treats.find(item => item.id === id)
  if (!treat) return
  if (id === 'cake') {
    feedPhase.value = 'closing'
    setStep('atlas')
  } else if (!progress.value.tried.includes(id)) progress.value.tried.push(id)

  await close(false)
  feedFrame = requestAnimationFrame(() => {
    if (id !== 'cake') {
      speak(treat.reply)
      void nextTick(() => effect('catReject'))
      return
    }
    feedPhase.value = 'pleased'
    speak(treat.reply)
    void nextTick(() => effect('catPurr'))
    feedTimer = setTimeout(() => {
      feedPhase.value = 'settling'
      feedTimer = setTimeout(() => {
        feedPhase.value = undefined
        roomWave.value = true
        speak('Ну вот. Теперь можно и поработать. Взгляни на звёзды', 'atlas')
      }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450)
    }, 2240)
  })
}

function connectStar(index: number) {
  if (index < progress.value.starCount) return
  if (index !== progress.value.starCount) {
    feedback.value = `Продолжи со звезды ${progress.value.starCount + 1}.`
    return
  }
  progress.value.starCount++
  starAssist.value = false
  feedback.value = ''
  if (progress.value.starCount === stars.length) {
    hintLevel.value = 0
    hint.value = ''
  }
}

function undoStar() {
  if (progress.value.starCount > 0) progress.value.starCount--
  hintLevel.value = 0
  starAssist.value = false
  feedback.value = ''
  hint.value = ''
  input.value = ''
}

function showReveal() {
  if (progress.value.step !== 'bells') return
  stopSound()
  revealSoundPending = sound.value
  if (revealSoundPending) prepareSound()
  go('reveal')
}

function startRevealSound(element: Element) {
  if (!revealSoundPending || element.getAttribute('data-scene') !== 'reveal') return
  revealSoundPending = false
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  playSound('reveal', reducedMotion ? revealBeatSeconds : 0)
}

function submitCode() {
  if (panel.value === 'atlas' && progress.value.starCount === stars.length) {
    const answer = input.value.toLocaleLowerCase('ru').replace(/\s/g, '')
    if (['кассиопея', 'касиопея', 'cassiopeia'].includes(answer)) {
      grantFragment('atlas')
    } else feedback.value = 'Атлас пока молчит. Попробуй другое название.'
  } else if (panel.value === 'container') {
    if (input.value.trim() !== containerCode) {
      feedback.value = 'Не открылся. Может, записка подскажет порядок?'
      return
    }
    setStep('safe-open')
    open('open-safe')
    speak('Так-так. Это уже кое-что интересное')
    void nextTick(() => effect('safeUnlock'))
  }
}

function openEnvelope() {
  if (progress.value.step !== 'safe-open') return
  setStep('personal')
  open('personal')
}

function activatePass() {
  if (panel.value !== 'personal' || progress.value.step !== 'personal') return
  setStep('pass-open')
  feedback.value = ''
  hint.value = ''
  void nextTick(() => effect('safeUnlock', .7))
}

function saveBellAttempt(attempt: { count: number; heard: boolean }) {
  progress.value = { ...progress.value, heardPhrase: attempt.heard, bellCount: attempt.count }
}

async function verifyPass(code: string) {
  if (working.value || panel.value !== 'personal' || progress.value.step !== 'personal') return
  working.value = true
  try {
    if (await giftService.verify(code)) activatePass()
    else feedback.value = 'Нет, не подходит. Попробуй вспомнить'
  } catch {
    feedback.value = 'Не удалось проверить код. Попробуй ещё раз.'
  } finally {
    working.value = false
  }
}

function showHint() {
  hintLevel.value++
  switch (panel.value) {
    case 'entry': hint.value = 'Проценты — только код этой панели. Начни с самой маленькой доли.'; break
    case 'terminal': hint.value = 'Смотри на положение рук и ног между кадрами.'; break
    case 'lock': hint.value = 'Поворачивай кольца, пока все три метки не встанут под верхним ориентиром.'; break
    case 'atlas':
      if (progress.value.starCount < stars.length) {
        starAssist.value = true
        hint.value = 'Ищи следующую цифру на небе.'
      } else hint.value = (['Фигура похожа на букву W.', 'Название начинается с «Кас…».', 'Это Кассиопея.'][Math.min(hintLevel.value - 1, 2)] ?? '')
      break
    case 'personal': hint.value = hintLevel.value === 1 ? 'Эти цифры связаны с твоим рождением' : `В демо используй ${demoCode}`; break
  }
}

function help() {
  const kind = panel.value
  switch (kind) {
    case 'entry':
    case 'terminal': {
      const answer = orders[kind]
      const mismatch = progress.value.order.findIndex((id, index) => id !== answer[index]?.id)
      if (mismatch >= 0) progress.value.order = progress.value.order.slice(0, mismatch)
      const next = answer[progress.value.order.length]
      if (next) {
        const alreadySuggested = suggested.value === next.id
        if (alreadySuggested) {
          pickOrder(next.id)
          hint.value = `Добавлен следующий вариант. ${progress.value.order.length} из ${answer.length}.`
        } else {
          suggested.value = next.id
          hint.value = 'Подсвечен следующий вариант.'
        }
      } else checkOrder()
      return
    }
    case 'lock': {
      const next = progress.value.rings.findIndex(position => position !== 0)
      if (next < 0) return
      const rings = [...progress.value.rings] as typeof progress.value.rings
      rings[next] = 0
      mechanismClick()
      if (rings.every(position => position === 0)) grantFragment('lock')
      progress.value.rings = rings
      return
    }
    case 'atlas':
      if (progress.value.starCount < stars.length) {
        if (!starAssist.value) return showHint()
        return connectStar(progress.value.starCount)
      }
      input.value = 'Кассиопея'
      return submitCode()
    case 'personal':
      demoFill.value++
      hint.value = 'Демо-код подставлен.'
      return
  }
}

async function giftAction(action: 'download' | 'confirm') {
  if (working.value || progress.value.step !== 'reveal') return
  working.value = true
  try {
    await giftService[action]()
    claimed.value = await giftService.isClaimed()
  } catch {
    say('Действие не завершилось. Попробуй ещё раз.')
  } finally {
    working.value = false
  }
}

async function restart(resetClaim = false) {
  revealSoundPending = false
  stopSound()
  stopEffects()
  clearSceneTimers()
  if (resetClaim) {
    resetDemoClaim()
    claimed.value = false
  }
  progress.value = newProgress()
  revealAnimation.value = false
  feedPhase.value = undefined
  rewardPulse.value = false
  catReply.value = ''
  roomWave.value = false
  moving.value = false
  notice.value = ''
  await close(false)
  startButton.value?.focus()
}
</script>

<template>
  <div v-if="ready" class="game-shell" :class="[`at-${sceneId}`, { 'is-intro': intro }]" @click="startAmbience">
    <header class="hud">
      <div class="hud-brand" aria-label="ROOM 27"><span class="brand-mark" aria-hidden="true">✦</span> ROOM <b>27</b></div>
      <div class="hud-controls">
        <button class="hud-button sound-button" type="button" :aria-pressed="sound" aria-label="Звук" @click="toggleSound">
          <span class="sound-icon" aria-hidden="true"><i /><i /><i /></span>
          <span>Звук <span>{{ sound ? 'вкл.' : 'выкл.' }}</span></span>
        </button>
        <button class="hud-button settings-button" type="button" aria-label="Настройки" @click="open('settings', $event.currentTarget)"><span aria-hidden="true">⚙</span></button>
      </div>
    </header>

    <main class="stage" :aria-label="intro ? 'Приглашение' : scene.name">
      <div class="stage-rails" aria-hidden="true"><i /><i /><i /><i /></div>
      <Transition name="location" @enter="startRevealSound">
        <div
          :key="sceneId" class="scene-frame"
          :class="{ 'reveal-light': sceneId === 'reveal' && revealAnimation, 'fridge-zoom': panel === 'tray', 'room-wave': sceneId === 'room' && roomWave }"
          :style="{ '--art-width': scene.width, '--art-height': scene.height, '--reveal-beat': `${revealBeatSeconds}s` }"
          :data-scene="sceneId"
        >
          <img class="scene-art" :src="scene.image" :width="scene.width" :height="scene.height" :alt="scene.description" fetchpriority="high" draggable="false">
          <CatSprite :scene="sceneId" :room-pose="roomPose" />
          <div v-if="sceneId === 'street'" class="snow" aria-hidden="true"><i v-for="(flake, index) in snow" :key="index" :style="flake" /></div>
          <span v-if="progress.step === 'reception-awake'" class="terminal-signal" aria-hidden="true" />
          <span v-if="progress.step === 'note' && !reward" class="atlas-reward" aria-hidden="true">✦</span>
          <div v-if="catReply && sceneId !== 'bells' && sceneId !== 'reveal'" :key="catReplyKey" class="cat-bubble" aria-hidden="true">{{ catReply }}</div>
          <div v-if="intro" class="invitation">
            <div class="invitation-heading"><p class="eyebrow">{{ story.date }}</p><h1>ROOM <em>27</em></h1></div>
            <div class="invitation-actions">
              <p class="invitation-text">{{ story.invitation }}</p>
              <div class="intro-audio">
                <button ref="startButton" type="button" class="primary-button start-button" @click="startGame(true)">Начать со звуком <span aria-hidden="true">→</span></button>
                <button type="button" class="quiet-button" @click="startGame(false)">Без звука</button>
              </div>
            </div>
          </div>
          <BellChallenge
            v-else-if="sceneId === 'bells'" :count="progress.bellCount" :heard="progress.heardPhrase" :sound="sound"
            @attempt="saveBellAttempt" @complete="showReveal"
          />
          <template v-else-if="sceneId !== 'reveal'">
            <button
              v-for="target in visibleTargets" :key="target.id" type="button" class="hotspot"
              :class="{
                'hotspot-cat': target.id === 'cat', 'hotspot-attention': cueTarget === target.id,
                'hotspot-guide': guideTarget === target.id, 'hotspot-sleeping': target.id === 'terminal' && progress.step === 'reception',
                'hotspot-unmarked': target.id === 'fridge',
                'hotspot-finished-bell': target.id === 'bell' && atLeast('reception-awake'), 'hotspot-fridge-glow': target.id === 'fridge' && fridgeGlow,
                'hotspot-cleared': (target.id === 'panel' && progress.step === 'street-open') || (target.id === 'terminal' && progress.step === 'key') || (target.id === 'lock' && progress.step === 'corridor-open') || (target.id === 'atlas' && atLeast('note')),
                'hotspot-new': roomWave && target.id === 'atlas',
              }"
              :style="{ left: `${target.x}%`, top: `${target.y}%` }" :aria-label="target.label" :data-target="target.id" :disabled="moving"
              @click="interact(target.id, $event)"
            ><span class="hotspot-mark" aria-hidden="true" /><span class="hotspot-label" aria-hidden="true">{{ target.label }}</span></button>
          </template>
          <section v-else class="reveal-copy" aria-labelledby="reveal-title">
            <p class="eyebrow">А теперь твоя очередь</p>
            <h1 id="reveal-title" ref="sceneTitle" tabindex="-1">Сертификат на урок игры на барабанах</h1>
            <p>{{ story.reveal }}</p>
          </section>
        </div>
      </Transition>
      <img v-if="nextScene" :src="nextScene" alt="" hidden fetchpriority="low" decoding="async">
      <img v-if="sceneId === 'room' && atLeast('note')" :src="openSafeArt" alt="" hidden fetchpriority="low" decoding="async">
    </main>

    <span class="sr-only" role="status" aria-atomic="true"><span :key="catReplyKey">{{ catReply }}</span></span>
    <footer class="game-footer" :class="{ 'intro-footer': intro || sceneId === 'bells' }">
      <template v-if="!intro && sceneId !== 'reveal' && sceneId !== 'bells'">
        <div class="footer-location">
          <span class="scene-number" aria-hidden="true">{{ scene.number }}</span>
          <div class="location-text"><h2 ref="sceneTitle" tabindex="-1">{{ scene.name }}</h2><p role="status">{{ notice || (catReply ? '' : progressMessage) }}</p></div>
        </div>
        <button v-if="fragmentCount" class="hud-button fragment-button" :class="{ 'fragment-arrival': rewardPulse }" type="button" :aria-label="`Фрагменты кода: ${fragmentCount} из 4`" @click="open('fragments', $event.currentTarget)"><span class="fragment-icon" aria-hidden="true">▦</span> {{ fragmentCount }}/4</button>
      </template>
      <div v-else-if="sceneId === 'reveal'" class="reveal-actions">
        <template v-if="!claimed">
          <button type="button" class="primary-button" :disabled="working || moving" @click="giftAction('download')">Скачать сертификат <span aria-hidden="true">↓</span></button>
          <button type="button" class="quiet-button" :disabled="working || moving" @click="giftAction('confirm')">Я сохранила сертификат</button>
        </template>
        <p v-else class="claimed-note" role="status">Подарок уже нашёл свою владелицу</p>
        <button type="button" class="quiet-button restart-button" :disabled="working || moving" @click="restart()">Пройти ещё раз</button>
      </div>
      <div v-if="(intro || sceneId === 'reveal') && notice" class="general-notice" role="status">{{ notice }}</div>
    </footer>

    <GameDialog v-if="panel" :key="panel" :class="{ 'tray-dialog': panel === 'tray', 'safe-dialog': panel === 'open-safe', 'pass-dialog': panel === 'personal', 'reward-dialog': panel === 'reward', 'parchment-dialog': panel === 'papers' }" @close="close()">
      <p class="eyebrow dialog-kicker">{{ panel === 'settings' ? 'ROOM 27' : scene.name }}</p>
      <h2 id="dialog-title" tabindex="-1" autofocus>{{ panelTitles[panel] }}</h2>

      <template v-if="panel === 'entry' || panel === 'terminal'">
        <p v-if="panel === 'entry'">Расставь доли БЖУ на карточках от меньшей к большей</p>
        <p v-else>Дед Мороз перепутал кадры своего бёрпи. Собери упражнение в правильном порядке!</p>
        <OrderPuzzle :kind="panel" :items="orderItems" :picked="progress.order" :suggested="suggested" @pick="pickOrder" @undo="clearOrder()" @clear="clearOrder(true)" @check="checkOrder" />
      </template>
      <template v-else-if="panel === 'lock'">
        <p>Поверни кольца так, чтобы все три огонька встретились наверху</p>
        <RingLock :rings="progress.rings" @rotate="rotateRing" />
      </template>
      <template v-else-if="panel === 'reward' && reward">
        <div class="reward-card" :data-source="reward.id">
          <span class="reward-symbol">{{ reward.icon }}</span><strong class="reward-digit">{{ reward.digit }}</strong>
        </div>
        <p>Запомни эту цифру. Ещё пригодится</p>
        <button class="primary-button wide-button reward-next" type="button" @click="close()">Дальше <span aria-hidden="true">→</span></button>
      </template>
      <div v-else-if="panel === 'tray'" class="treat-tray">
        <img :src="trayArt" alt="" width="1448" height="1086" draggable="false">
        <button
          v-for="treat in treats" :key="treat.id" class="treat-option" type="button"
          :class="{ 'treat-tried': progress.tried.length >= 2 && progress.tried.includes(treat.id) }"
          :aria-label="treat.label"
          :style="{ left: `${treat.x}%`, top: `${treat.y}%` }" @click="selectTreat(treat.id)"
        />
      </div>
      <template v-else-if="panel === 'atlas'">
        <p>Соедини звёзды по порядку. Посмотрим, что получится</p>
        <StarPuzzle :count="progress.starCount" :assisted="starAssist" @pick="connectStar" @undo="undoStar" />
        <form v-if="progress.starCount === stars.length" class="code-form" @submit.prevent="submitCode">
          <label for="atlas-answer">Узнаёшь созвездие?</label>
          <div class="code-field"><input id="atlas-answer" v-model="input" type="text" autocomplete="off" maxlength="40"><button type="submit" class="primary-button">Проверить</button></div>
        </form>
      </template>
      <template v-else-if="panel === 'papers'">
        <ParchmentNote />
        <button class="primary-button wide-button" type="button" @click="close()">Закрыть записку</button>
      </template>
      <FragmentInventory v-else-if="panel === 'fragments'" :count="fragmentCount" />
      <template v-else-if="panel === 'container'">
        <form class="code-form" @submit.prevent="submitCode">
          <label for="code">Четыре цифры. Но в правильном ли они порядке?</label>
          <div class="code-field">
            <input id="code" v-model="input" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="4" placeholder="••••">
            <button type="submit" class="primary-button">Открыть <span aria-hidden="true">→</span></button>
          </div>
        </form>
        <p v-if="feedback" class="inline-message" role="status">{{ feedback }}</p>
        <div class="safe-reference-actions">
          <button class="quiet-button" type="button" :aria-expanded="safeReference === 'papers'" @click="safeReference = safeReference === 'papers' ? undefined : 'papers'">Записка</button>
          <button class="quiet-button" type="button" :aria-expanded="safeReference === 'fragments'" @click="safeReference = safeReference === 'fragments' ? undefined : 'fragments'">Инвентарь</button>
        </div>
        <ParchmentNote v-if="safeReference === 'papers'" />
        <FragmentInventory v-if="safeReference === 'fragments'" :count="fragmentCount" />
      </template>
      <div v-else-if="panel === 'open-safe'" class="open-safe-art">
        <span class="sr-only" role="status">{{ catReply }}</span>
        <img :src="openSafeArt" alt="Открытый сейф с опечатанным конвертом и гостиничной картой" width="1536" height="1024" draggable="false">
        <button class="hotspot envelope-hotspot hotspot-guide" type="button" aria-label="Открыть конверт" @click="openEnvelope"><span class="hotspot-mark" aria-hidden="true" /></button>
      </div>
      <LastLock v-else-if="panel === 'personal'" :claimed="claimed" :unlocked="progress.step === 'pass-open'" :checking="working" :demo="demoFill" @verify="verifyPass" @activate="activatePass" @continue="go('bells')" @click="mechanismClick" />
      <template v-else-if="panel === 'settings'">
        <p>Включи или выключи звуки игры.</p>
        <button class="secondary-button" type="button" :aria-pressed="sound" @click="toggleSound">{{ sound ? 'Выключить звук' : 'Включить звук' }}</button>
        <div v-if="developer" class="developer-controls"><p>Демо · режим разработчика</p><button class="quiet-button" type="button" @click="restart(true)">Сбросить демо целиком</button></div>
      </template>

      <template v-if="['entry', 'terminal', 'lock', 'atlas', 'personal'].includes(panel) && !(panel === 'personal' && (claimed || progress.step === 'pass-open'))">
        <p v-if="feedback" class="inline-message" role="status">{{ feedback }}</p>
        <p v-if="hint" class="inline-message hint-message" role="status">{{ hint }}</p>
        <div class="puzzle-help">
          <button class="quiet-button" type="button" @click="showHint">Подсказка</button>
          <button class="quiet-button" type="button" :disabled="working" @click="help">Автопомощь <span aria-hidden="true">↗</span></button>
        </div>
      </template>
    </GameDialog>
  </div>
</template>
