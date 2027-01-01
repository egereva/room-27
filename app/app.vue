<script setup lang="ts">
import { texts } from './data/texts'
import GiftSearch from './components/GiftSearch.vue'
import dancingDeer from './assets/newyear/reindeer-dance.gif?url'
import stillDeer from './assets/newyear/reindeer-still.gif?url'
import RooftopGift from './components/RooftopGift.vue'
import BellChallenge from './components/BellChallenge.vue'
import CatSprite from './components/CatSprite.vue'
import LastLock from './components/LastLock.vue'
import FragmentInventory from './components/FragmentInventory.vue'
import ParchmentNote from './components/ParchmentNote.vue'
import RingLock from './components/RingLock.vue'
import GameDialog from './components/GameDialog.vue'
import OrderPuzzle from './components/OrderPuzzle.vue'
import MacroPlate from './components/MacroPlate.vue'
import StarPuzzle from './components/StarPuzzle.vue'
import AssistButton from './components/AssistButton.vue'
import Typewriter from './components/Typewriter.vue'
import { useAssistClock } from './game/assistClock'
import type { AssistPuzzle } from './game/assistClock'
import { useDemoNotifications } from './game/demoNotifications'
import { personalGift } from './game/personalGift'
import { demoCertificateStage, demoClaimKey, demoCode, giftService, prepareDemoCertificate, qaGiftService } from './game/gift'
import { fragmentSteps, newProgress, readProgress, saveProgress, steps } from './game/progress'
import type { ReadableCopy, Step, StoryCopy } from './game/progress'
import { bellPhrase, orders, shuffledOrder, stars, treats } from './game/puzzles'
import type { OrderKind, TreatId } from './game/puzzles'
import { orderByShare, sharesForOrder } from './game/plate'
import type { PlateShares } from './game/plate'
import { containerCode, fragments, scenes } from './game/scenes'
import type { FragmentId, SceneId, Target } from './game/scenes'
import { getAudioDiagnostics, loadAudioMute, observeAudioDiagnostics, playEffect, playMechanismClick, playSound, resumeSound, revealBeatSeconds, setAmbienceQuiet, setAudioMute, soundNeedsResume, stopEffects, stopSound, suspendSound, unlockSound, warmEffects } from './game/sound'
import type { Effect } from './game/sound'
import openSafeArt from '../ROOM27-playtest-upgrade/assets/open-safe.png?url'
import trayArt from '../ROOM27-final-upgrade/assets/treat-tray.png?url'
import certificatePreview from './assets/demo-certificate.png?url'
import giftSheet from './assets/newyear/gift-box-states.png?url'

type Panel = OrderKind | 'reward' | 'lock' | 'tray' | 'atlas' | 'papers' | 'container' | 'open-safe' | 'personal' | 'fragments' | 'settings' | 'gift' | 'certificate' | 'acknowledgement' | 'completion'

const progress = ref(newProgress())
const ready = ref(false)
const claimed = ref(false)
const developer = ref(false)
const audioStarted = ref(false)
const audioMuted = ref(false)
const audioStatus = ref<'idle' | 'starting' | 'ready' | 'retry' | 'muted'>('idle')
const audioDiagnostics = ref(getAudioDiagnostics())
const soundButtonLabel = computed(() => audioStatus.value === 'ready' ? texts.ui.soundMute
  : audioStatus.value === 'starting' ? texts.ui.soundStarting : texts.ui.soundRetry)
const telegramBrowser = ref(false)
const openingGift = ref(false)
const { room27NotifyUrl, room27Build } = useRuntimeConfig().public
const privateGift = personalGift(room27NotifyUrl)
const personalRequested = ref(false)
const personalChecking = ref(false)
const personalInput = ref('')
let personalProgressKey: string | undefined
const demoMode = computed(() => !personalRequested.value)
const notifications = useDemoNotifications(room27NotifyUrl)
const { authorized: notificationAuthorized, retryable: retryableNotifications } = notifications
const notificationEvent = computed(() => notifications.eventFor(progress.value.playthroughId))
const qaRequested = ref(false)
const qaChecking = ref(false)
const qaError = ref(false)
const qaInput = ref('')
const activeGiftService = computed(() => qaRequested.value ? qaGiftService : giftService)
const personalReceived = ref(false)
const certificateStage = computed(() => personalReceived.value ? 'complete'
  : demoCertificateStage(progress.value.downloadStarted, claimed.value))
const certificateFile = shallowRef<File>()
const certificateDownload = ref('')
const privatePreview = ref('')
const shareUnavailable = ref(false)
const downloadLoading = ref(false)
const downloadError = ref(false)
const sharing = ref(false)
const canShareCertificate = computed(() => {
  const file = certificateFile.value
  if (!file || shareUnavailable.value || typeof navigator.share !== 'function') return false
  try { return navigator.canShare?.({ files: [file] }) === true } catch { return false }
})
const giftArtwork = ref<string>()
let warmingGiftArtwork = false
const acknowledgementDuration = 1200
const panel = ref<Panel | null>(null)
const grantReady = ref(false)
const minimumElapsed = ref(false)
const publicDemo = computed(() => demoMode.value && !qaRequested.value && !notificationAuthorized.value)
const searchWindow = computed(() => panel.value === 'certificate' && (personalRequested.value
  || (publicDemo.value && !progress.value.downloadStarted)))
const searchFailed = computed(() => searchWindow.value && downloadError.value)
const searching = computed(() => searchWindow.value && !downloadError.value && (!certificateFile.value
  || (!progress.value.giftSearchDone && !progress.value.downloadStarted && !minimumElapsed.value)))
watch([searchWindow, searching, searchFailed], ([active, loading, failed]) => {
  if (!active) return
  if (!loading && !failed && certificateFile.value) progress.value.giftSearchDone = true
  document.querySelector<HTMLElement>('.certificate-dialog #dialog-title')?.focus({ preventScroll: true })
}, { flush: 'post' })
const awaitingCertificateConfirmation = computed(() => panel.value === 'certificate' && certificateStage.value === 'pending')
const sceneTitle = ref<HTMLElement>()
const startButton = ref<HTMLButtonElement>()
const certificateButton = ref<HTMLButtonElement>()
const certificateConfirm = ref<HTMLButtonElement>()
const feedback = ref('')
const hint = ref('')
const hintLevel = ref(0)
const input = ref('')
const entryShares = computed(() => progress.value.plateShares ?? sharesForOrder(progress.value.order))
const orderItems = computed(() => progress.value.layout.flatMap(id => orders.terminal.filter(item => item.id === id)))
const suggested = ref<string>()
const starAssist = ref(false)
const demoFill = ref(0)
const catReply = ref('')
const catReplyKey = ref(0)
const safeReference = ref<'papers' | 'fragments'>()
const reward = computed(() => fragments.find(fragment => fragment.id === progress.value.reward))
const rewardPulse = ref(false)
const rewardCopy = { entry: texts.street.reward, terminal: texts.reception.reward, lock: texts.corridor.reward, atlas: texts.room.reward }
const currentRewardCopy = computed(() => reward.value && rewardCopy[reward.value.id])
const receptionPose = computed(() => progress.value.step === 'key' && !reward.value ? 'right' : atLeast('reception-awake') ? 'fed' : 'idle')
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
let audioAttempt = 0
let audioActivation: Promise<boolean> | undefined
let wakingAudio = false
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
let giftTimer: ReturnType<typeof setTimeout> | undefined
let downloadRequest: AbortController | undefined
let confirmationTimer: ReturnType<typeof setTimeout> | undefined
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
const assistSteps = { entry: 'street', terminal: 'reception-awake', lock: 'corridor', atlas: 'atlas', personal: 'personal' } as const
const activeAssistPuzzle = computed<AssistPuzzle | null>(() => {
  if (!ready.value) return null
  const kind = panel.value
  const step = progress.value.step
  if (kind === 'entry' || kind === 'terminal' || kind === 'lock' || kind === 'atlas' || kind === 'personal') {
    return step === assistSteps[kind] && (kind !== 'personal' || demoMode.value) ? kind : null
  }
  return !kind && step === 'bells' && progress.value.bellCount < bellPhrase.length ? 'bells' : null
})
const { isReady: assistReady, reset: resetAssist } = useAssistClock(() => activeAssistPuzzle.value)

const storyBlocks = { intro: [texts.intro.story], gift: texts.finale.congratulation } as const
function storyRevision(blocks: readonly string[]) {
  let fingerprint = 2166136261
  for (const character of JSON.stringify(blocks)) fingerprint = Math.imul(fingerprint ^ character.codePointAt(0)!, 16777619)
  return (fingerprint >>> 0).toString(36)
}
const storyRevisions = { intro: storyRevision(storyBlocks.intro), gift: storyRevision(storyBlocks.gift) }

function storyRead(copy: StoryCopy) {
  return progress.value.readStory[copy] === storyRevisions[copy]
}

function markRead(copy: ReadableCopy) {
  const { readCopy, readStory } = progress.value
  if (readCopy.includes(copy) && (copy === 'note' || storyRead(copy))) return
  progress.value = {
    ...progress.value,
    readCopy: readCopy.includes(copy) ? readCopy : [...readCopy, copy],
    readStory: copy === 'note' ? readStory : { ...readStory, [copy]: storyRevisions[copy] },
  }
}
const atLeast = (step: Step) => steps.indexOf(progress.value.step) >= steps.indexOf(step)
const fragmentCount = computed(() => fragments.filter(fragment => atLeast(fragmentSteps[fragment.id])).length)
const guideTargets: Partial<Record<Step, Target>> = {
  'street-open': 'entry', 'reception-awake': 'terminal', key: 'lift', 'corridor-open': 'door', atlas: 'atlas', note: 'papers', safe: 'container',
}
const guideTarget = computed(() => feedPhase.value || reward.value ? undefined : guideTargets[progress.value.step])
const taskSteps: Partial<Record<Target, Step>> = {
  panel: fragmentSteps.entry, terminal: fragmentSteps.terminal, lock: fragmentSteps.lock,
  atlas: fragmentSteps.atlas, bell: 'reception-awake',
}
const taskReplies: Partial<Record<Target, string>> = texts.completed

function completedTask(target: Target) {
  const step = taskSteps[target]
  return step !== undefined && atLeast(step)
}

function availableTask(target: Target) {
  if (target === 'terminal') return progress.value.step === 'reception-awake'
  if (target === 'container') return progress.value.step === 'safe'
  return taskSteps[target] !== undefined && !completedTask(target)
}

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
  return next && next !== 'reveal' ? scenes[next].image : undefined
})
const progressMessage = computed(() => {
  switch (progress.value.step) {
    case 'street-open': return texts.status.entryReady
    case 'reception': return texts.status.receptionQuiet
    case 'reception-awake': return texts.status.monitorAwake
    case 'key': return texts.status.liftReady
    case 'corridor': return texts.status.findRoom
    case 'corridor-open': return texts.status.roomReady
    case 'room': return texts.status.lookAround
    case 'atlas': return texts.status.atlasReady
    case 'note': return texts.status.noteReady
    case 'safe': return texts.status.safeReady
    case 'safe-open': return texts.status.safeOpen
    case 'personal': return texts.status.passReady
    default: return ''
  }
})
const panelTitles: Record<Panel, string> = {
  entry: texts.street.puzzle.title, terminal: texts.reception.puzzle.title, reward: '', lock: texts.corridor.ringLock.title,
  tray: texts.ui.tray, atlas: texts.room.atlas.title, papers: texts.room.note.title, container: texts.room.safe.title,
  'open-safe': texts.room.safe.openedTitle, personal: texts.room.personalLock.title, fragments: texts.ui.fragments,
  settings: texts.ui.settings, gift: texts.finale.title, certificate: texts.finale.certificateTitle,
  acknowledgement: texts.finale.confirmed, completion: texts.finale.completion,
}
const snow = Array.from({ length: 22 }, (_, index) => ({
  left: `${(index * 47 + 13) % 103}%`, '--fall-time': `${10 + index % 8}s`, '--fall-delay': `${-index * 1.57}s`,
  '--flake-size': `${1 + index % 3}px`, '--drift': `${8 + index % 5 * 6}px`,
}))

watch(progress, value => {
  if (ready.value) saveProgress(value, qaRequested.value, personalProgressKey)
}, { deep: true, flush: 'sync' })
watch(() => progress.value.step, armFridgeLight)
watch(sceneId, scene => setAmbienceQuiet(scene === 'bells'), { flush: 'sync' })
watch([ready, sceneId], ([active, scene]) => {
  if (active && (scene === 'bells' || scene === 'reveal')) warmRevealArt(scene === 'reveal')
})

function refreshClaim(event: StorageEvent) {
  if (demoMode.value && !qaRequested.value && (event.key === demoClaimKey || event.key === null)) {
    void giftService.isClaimed().then(value => { claimed.value = value })
  }
}

onMounted(() => {
  const search = new URLSearchParams(location.search)
  personalRequested.value = privateGift.initialize()
  qaRequested.value = demoMode.value && search.get('qa') === '1'
  if (demoMode.value) notifications.initialize(qaRequested.value)
  telegramBrowser.value = /Telegram/i.test(navigator.userAgent)
  developer.value = demoMode.value && (qaRequested.value || search.get('dev') === '1')
  window.addEventListener('storage', refreshClaim)
  document.addEventListener('visibilitychange', updateAudioVisibility)
  window.addEventListener('focus', updateAudioVisibility)
  window.addEventListener('pageshow', updateAudioVisibility)
  window.addEventListener('pagehide', pauseAudio)
  if (personalRequested.value) {
    void unlockPersonal()
  } else if (qaRequested.value) {
    if (notificationAuthorized.value) void unlockQa()
  } else {
    window.addEventListener('online', notifications.resumeNetwork)
    notifications.resumeNetwork()
    void restoreGame()
  }
})

function freshProgress() {
  const progress = newProgress()
  return qaRequested.value ? { ...progress, step: 'reveal' as const, readStory: { gift: storyRevisions.gift } } : progress
}

async function unlockQa(pasted?: string) {
  if (qaChecking.value || ready.value) return
  qaChecking.value = true
  qaError.value = false
  qaInput.value = ''
  try {
    if (await notifications.checkAccess(pasted)) await restoreGame()
    else qaError.value = true
  } finally {
    qaChecking.value = false
  }
}

async function unlockPersonal() {
  if (personalChecking.value || ready.value) return
  const pasted = personalInput.value
  personalInput.value = ''
  if (pasted && !privateGift.paste(pasted)) return
  personalChecking.value = true
  try {
    const { inviteId } = await privateGift.session()
    personalProgressKey = `room27:personal-progress:v1:${inviteId}`
    await restoreGame()
  } catch { /* Keep the invitation available for another attempt. */ }
  finally { personalChecking.value = false }
}

async function restoreGame() {
  const saved = readProgress(qaRequested.value, personalProgressKey)
  progress.value = qaRequested.value && saved.step !== 'reveal' ? freshProgress() : saved
  saveProgress(progress.value, qaRequested.value, personalProgressKey)
  audioMuted.value = loadAudioMute(personalProgressKey, qaRequested.value)
  if (saved.step === 'intro') resetRunAudioMute()
  audioStatus.value = audioMuted.value ? 'muted' : intro.value ? 'idle' : 'retry'
  observeAudioDiagnostics(() => {
    audioDiagnostics.value = getAudioDiagnostics()
    if (audioStatus.value === 'ready' && soundNeedsResume() && !document.hidden) audioStatus.value = 'retry'
  })
  if (demoMode.value) claimed.value = await activeGiftService.value.isClaimed()
  ready.value = true
  if (progress.value.step === 'safe-open') open('open-safe')
  if (progress.value.step === 'personal' || progress.value.step === 'pass-open') open('personal')
  if (reward.value) open('reward')
  if (progress.value.step === 'reveal') {
    if (progress.value.certificateOpen) openCertificate()
    else if (progress.value.giftOpened) open('gift')
    else roofGreeting()
  }
  switch (progress.value.step) {
    case 'street': speak(texts.street.cat); break
    case 'reception': speak(texts.reception.cat); break
    case 'reception-awake': speak(texts.reception.bellAwake); break
    case 'key': if (!reward.value) speak(texts.reception.readyElevator); break
    case 'corridor': speak(texts.corridor.cat); break
    case 'room': speak(texts.room.catHungry); break
  }
}

onBeforeUnmount(() => {
  window.removeEventListener('online', notifications.resumeNetwork)
  window.removeEventListener('storage', refreshClaim)
  document.removeEventListener('visibilitychange', updateAudioVisibility)
  window.removeEventListener('focus', updateAudioVisibility)
  window.removeEventListener('pageshow', updateAudioVisibility)
  window.removeEventListener('pagehide', pauseAudio)
  observeAudioDiagnostics(undefined)
  audioAttempt++
  suspendSound()
  clearSceneTimers()
  resetPreparedCertificate()
  stopSound()
  stopEffects()
})

function startAudio(event: Event) {
  if (!event.isTrusted || intro.value || audioMuted.value) return
  if (event.target instanceof Element && event.target.closest('.sound-button, [data-audio-control]')) return
  if (event.type === 'pointerup' && (event as PointerEvent).pointerType === 'mouse') return
  if (event instanceof KeyboardEvent && (event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.key === 'Escape' || event.key === 'Tab')) return
  if (audioStatus.value === 'ready' && !soundNeedsResume()) return
  void enableAudio()
}

function enableAudio() {
  if (audioMuted.value) return Promise.resolve(false)
  if (audioActivation && !wakingAudio) return audioActivation
  audioStarted.value = true
  const attempt = ++audioAttempt
  audioStatus.value = 'starting'
  const running = unlockSound(() => {
    if (attempt === audioAttempt) audioStatus.value = 'retry'
  })
  return finishAudioActivation(running, attempt)
}

function finishAudioActivation(running: Promise<boolean>, attempt: number, waking = false) {
  const activation = running.then(active => {
    if (attempt !== audioAttempt || document.hidden || audioMuted.value) return false
    if (!active) {
      audioStatus.value = 'retry'
      return false
    }
    if (audioStatus.value !== 'retry') audioStatus.value = 'ready'
    playSound('ambience')
    warmEffects()
    return true
  })
  audioActivation = activation
  wakingAudio = waking
  void activation.then(() => {
    if (audioActivation === activation) {
      audioActivation = undefined
      wakingAudio = false
    }
  })
  return activation
}

function muteAudio() {
  audioAttempt++
  audioActivation = undefined
  audioStarted.value = false
  audioMuted.value = true
  audioStatus.value = 'muted'
  setAudioMute(true)
}

function resetRunAudioMute() {
  if (!audioMuted.value) return
  audioMuted.value = false
  setAudioMute(false)
}

function toggleAudio() {
  if (audioActivation) return
  if (audioStatus.value === 'ready' && !soundNeedsResume()) return muteAudio()
  audioMuted.value = false
  setAudioMute(false)
  void enableAudio()
}

function pauseAudio() {
  audioAttempt++
  audioActivation = undefined
  if (audioStarted.value) audioStatus.value = 'idle'
  suspendSound()
}

function updateAudioVisibility() {
  if (document.hidden) {
    pauseAudio()
  } else if (audioStarted.value && !audioMuted.value && !intro.value && !audioActivation) {
    if (audioStatus.value === 'ready' && !soundNeedsResume()) return
    audioStatus.value = 'starting'
    void finishAudioActivation(resumeSound(), ++audioAttempt, true)
  }
}

function prepareBellAudio() {
  if (audioMuted.value || (audioStatus.value === 'ready' && !soundNeedsResume())) return Promise.resolve(true)
  return enableAudio()
}

function startGame() {
  audioMuted.value = false
  setAudioMute(false)
  void enableAudio()
  resetAssist()
  go('street')
}

function roofGreeting() {
  clearTimeout(replyTimer)
  catReply.value = texts.finale.cat
  catReplyKey.value++
}

function warmRevealArt(visible: boolean) {
  if (giftArtwork.value || warmingGiftArtwork) return
  warmingGiftArtwork = true
  if (personalRequested.value || publicDemo.value) {
    const deer = new Image()
    deer.src = matchMedia('(prefers-reduced-motion: reduce)').matches ? stillDeer : dancingDeer
    void deer.decode?.().catch(() => undefined)
  }
  const background = new Image()
  background.fetchPriority = 'low'
  background.src = scenes.reveal.image
  void background.decode?.().catch(() => undefined)

  const box = new Image()
  box.fetchPriority = visible ? 'high' : 'low'
  box.onload = async () => {
    try { await box.decode?.(); giftArtwork.value = giftSheet } catch { /* The button is already available. */ }
    warmingGiftArtwork = false
  }
  box.onerror = () => { warmingGiftArtwork = false }
  box.src = giftSheet
}

function clearSceneTimers() {
  for (const timer of [noticeTimer, moveTimer, attentionTimer, idleTimer, replyTimer, feedTimer, unlockTimer, wakeTimer, inventoryTimer, giftTimer, confirmationTimer]) clearTimeout(timer)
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
  if (audioStarted.value) playEffect(name, duration)
}

function mechanismClick() {
  if (audioStarted.value) playMechanismClick()
}

function open(next: Panel, target?: EventTarget | null) {
  if (!panel.value) origin = target instanceof HTMLElement ? target : null
  if (next === 'terminal' && !progress.value.layout.length) progress.value.layout = shuffledOrder(next)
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

async function closeDialog() {
  if (panel.value !== 'certificate') return close()
  if (personalRequested.value || (publicDemo.value && !certificateFile.value)) resetPreparedCertificate()
  progress.value.certificateOpen = false
  open('gift')
  await nextTick()
  certificateButton.value?.focus()
}

async function close(restoreFocus = true) {
  const returnTo = origin ?? (panel.value === 'gift' || panel.value === 'acknowledgement' || panel.value === 'completion' ? document.querySelector<HTMLElement>('.roof-box') : null)
  clearTimeout(confirmationTimer)
  if (personalRequested.value && panel.value === 'gift') resetPreparedCertificate()
  if (progress.value.certificateOpen) progress.value.certificateOpen = false
  if (panel.value === 'acknowledgement') progress.value.certificateAcknowledgementUntil = undefined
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
    if (acknowledged === 'terminal') speak(texts.reception.readyElevator, 'lift')
    if (acknowledged === 'lock') speak(texts.corridor.readyDoor, 'door')
    if (acknowledged === 'atlas') speak(texts.status.seeTable, 'papers')
  }
  if (restoreFocus) {
    const next = acknowledged && document.querySelector<HTMLElement>('.hotspot-guide')
    const target = next || (returnTo?.isConnected ? returnTo : sceneTitle.value ?? startButton.value)
    target?.focus()
  }
}

function setStep(step: Step, reward: FragmentId | null = null) {
  progress.value = { ...progress.value, step, reward, order: [], layout: [], plateShares: undefined }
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
  if (step === 'bells') stopEffects()
  setStep(step)
  void close(false)
  clearTimeout(moveTimer)
  const focusScene = () => {
    moving.value = false
    if (sceneId.value === 'bells') document.getElementById('bells-title')?.focus()
    else if (!panel.value) sceneTitle.value?.focus()
    if (step === 'street') speak(texts.street.cat, 'panel')
    if (step === 'reception') speak(texts.reception.cat)
    if (step === 'corridor') speak(texts.corridor.cat, 'lock')
    if (step === 'room') speak(texts.room.catHungry)
    if (step === 'reveal' && !progress.value.giftOpened && !openingGift.value) roofGreeting()
  }
  if (changedScene) {
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : step === 'reveal' ? 1000 : 510
    moveTimer = setTimeout(focusScene, duration)
  } else void nextTick(focusScene)
}

function catHint() {
  if (feedPhase.value) return
  switch (progress.value.step) {
    case 'street': return speak(texts.street.cat, 'panel')
    case 'street-open': return speak(texts.status.entryOpen, 'entry')
    case 'reception': return speak(texts.reception.cat)
    case 'reception-awake': return speak(texts.reception.bellAwake, 'terminal')
    case 'key': return speak(texts.reception.readyElevator, 'lift')
    case 'corridor': return speak(texts.corridor.cat, 'lock')
    case 'corridor-open': return speak(texts.corridor.readyDoor, 'door')
    case 'room': return speak(texts.room.catHungry)
    case 'atlas': return speak(texts.room.catAtlas, 'atlas')
    case 'note': return speak(texts.status.seeTable, 'papers')
    case 'safe': return speak(texts.status.safeWaits, 'container')
    case 'safe-open':
    case 'personal':
    case 'pass-open': return speak(texts.status.safeCat)
  }
}

function enterDoor(step: Step) {
  go(step)
  void nextTick(() => effect('doorOpen'))
}

function interact(target: Target, event: MouseEvent) {
  if (moving.value || progress.value.reward || feedPhase.value) return
  armFridgeLight()
  const opener = event.currentTarget
  const step = progress.value.step
  if (completedTask(target)) {
    const reply = target === 'bell' && !atLeast('key') ? texts.reception.bellAwake
      : target === 'bell' ? texts.completed.terminal : taskReplies[target]
    if (reply) return say(reply)
  }
  switch (target) {
    case 'cat': return catHint()
    case 'entry':
      if (step === 'street-open') return enterDoor('reception')
      return speak(texts.street.lockedDoor, 'panel')
    case 'panel':
      return open('entry', opener)
    case 'terminal':
      if (step === 'reception') return say(texts.status.noSignal)
      return open('terminal', opener)
    case 'bell':
      notice.value = ''
      setStep('reception-awake')
      void nextTick(() => effect('deskBell'))
      wakeTimer = setTimeout(() => {
        if (progress.value.step === 'reception-awake' && !panel.value) speak(texts.reception.bellAwake, 'terminal')
      }, 630)
      return
    case 'lift':
      if (step === 'key') return enterDoor('corridor')
      return speak(texts.reception.lockedElevator)
    case 'door':
      if (step === 'corridor-open') return enterDoor('room')
      return speak(texts.corridor.lockedDoor, 'lock')
    case 'lock':
      return open('lock', opener)
    case 'fridge':
      if (step === 'room') {
        open('tray', opener)
        return void nextTick(() => effect('doorOpen'))
      }
      return speak(texts.status.catAte)
    case 'atlas':
      return open('atlas', opener)
    case 'papers': return open('papers', opener)
    case 'container':
      if (atLeast('safe-open')) return open('open-safe', opener)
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

function updatePlate(shares: PlateShares) {
  if (progress.value.step !== 'street') return
  progress.value = { ...progress.value, plateShares: shares, order: orderByShare(shares) }
  feedback.value = ''
  suggested.value = undefined
}

function checkOrder() {
  const kind = panel.value
  if (kind !== 'terminal' && kind !== 'entry') return
  const order = kind === 'entry' ? orderByShare(entryShares.value) : progress.value.order
  if (orders[kind].every((item, index) => item.id === order[index])) grantFragment(kind)
  else feedback.value = kind === 'entry' ? texts.feedback.entry : texts.feedback.terminal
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
      speak(texts.room.catFed)
      feedFrame = requestAnimationFrame(() => {
        feedPhase.value = 'settling'
        feedTimer = setTimeout(() => {
          feedPhase.value = undefined
          roomWave.value = true
          cueTarget.value = 'atlas'
        }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450)
      })
    }, 2240)
  })
}

function connectStar(index: number) {
  if (index < progress.value.starCount) return
  if (index !== progress.value.starCount) {
    feedback.value = texts.feedback.nextStar(progress.value.starCount + 1)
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
  revealSoundPending = audioStarted.value
  go('reveal')
}

function startRevealSound(element: Element) {
  if (!revealSoundPending || element.getAttribute('data-scene') !== 'reveal') return
  revealSoundPending = false
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    playSound('reveal', revealBeatSeconds)
    return
  }
  const blackout = document.getAnimations().find(animation => 'animationName' in animation && animation.animationName === 'reveal-blackout')
  if (!blackout) {
    playSound('reveal')
    return
  }
  void blackout.ready.then(() => {
    if (!element.isConnected || sceneId.value !== 'reveal' || !revealAnimation.value) return
    // Vue's enter hook can precede the frame where the CSS timeline starts.
    const elapsed = typeof blackout.startTime === 'number' ? (performance.now() - blackout.startTime) / 1000 : 0
    playSound('reveal', Math.min(revealBeatSeconds, Math.max(0, elapsed)))
  }, () => { /* The scene transition was cancelled. */ })
}

function submitCode() {
  if (panel.value === 'atlas' && progress.value.starCount === stars.length) {
    const answer = input.value.toLocaleLowerCase('ru').replace(/\s/g, '')
    if (['кассиопея', 'касиопея', 'cassiopeia'].includes(answer)) {
      grantFragment('atlas')
    } else feedback.value = texts.feedback.atlas
  } else if (panel.value === 'container') {
    if (input.value.trim() !== containerCode) {
      feedback.value = texts.feedback.safe
      return
    }
    setStep('safe-open')
    open('open-safe')
    speak(texts.status.safeCat)
    void nextTick(() => effect('safeUnlock'))
  }
}

function openEnvelope() {
  if (!atLeast('safe-open')) return
  if (progress.value.step === 'safe-open') setStep('personal')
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
    else feedback.value = texts.feedback.personal
  } catch {
    feedback.value = texts.feedback.verifyError
  } finally {
    working.value = false
  }
}

function showHint() {
  hintLevel.value++
  switch (panel.value) {
    case 'entry': hint.value = texts.street.puzzle.hint; break
    case 'terminal': hint.value = [texts.feedback.terminalHint, texts.feedback.terminalMotionHint].join('\n'); break
    case 'lock': hint.value = texts.feedback.lockHint; break
    case 'atlas':
      if (progress.value.starCount < stars.length) {
        starAssist.value = true
        hint.value = texts.feedback.starHint
      } else hint.value = (texts.feedback.atlasHints[Math.min(hintLevel.value - 1, 2)] ?? '')
      break
    case 'personal':
      hint.value = demoMode.value && hintLevel.value > 1 ? texts.feedback.demoCode(demoCode) : texts.room.personalLock.hint
      break
  }
}

function help() {
  if (working.value || !assistReady(activeAssistPuzzle.value)) return
  const kind = panel.value
  switch (kind) {
    case 'entry': {
      const answer = orders.entry
      const order = orderByShare(entryShares.value)
      const mismatch = order.findIndex((id, index) => id !== answer[index]?.id)
      const prefix = mismatch < 0 ? order : order.slice(0, mismatch)
      const next = answer[prefix.length]
      if (!next) return checkOrder()
      if (suggested.value === next.id) {
        updatePlate(sharesForOrder([...prefix, next.id]))
        hint.value = texts.feedback.added(progress.value.order.length, answer.length)
      } else {
        suggested.value = next.id
        hint.value = texts.street.puzzle.target(next.label)
      }
      return
    }
    case 'terminal': {
      const answer = orders[kind]
      const mismatch = progress.value.order.findIndex((id, index) => id !== answer[index]?.id)
      if (mismatch >= 0) progress.value.order = progress.value.order.slice(0, mismatch)
      const next = answer[progress.value.order.length]
      if (next) {
        const alreadySuggested = suggested.value === next.id
        if (alreadySuggested) {
          pickOrder(next.id)
          hint.value = texts.feedback.added(progress.value.order.length, answer.length)
        } else {
          suggested.value = next.id
          hint.value = texts.feedback.suggested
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
      if (!demoMode.value) return
      demoFill.value++
      hint.value = texts.feedback.demoFilled
      return
  }
}

function openGift(event: MouseEvent) {
  if (progress.value.step !== 'reveal' || openingGift.value) return
  if (!publicDemo.value && certificateStage.value !== 'complete') void prepareCertificate()
  if (progress.value.giftOpened) return open('gift', event.currentTarget)
  openingGift.value = true
  progress.value.giftOpened = true
  catReply.value = ''
  const target = event.currentTarget
  void nextTick(() => effect('deskBell', .55))
  giftTimer = setTimeout(() => {
    openingGift.value = false
    open('gift', target)
  }, !giftArtwork.value || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 520)
}

function openCertificate() {
  progress.value.certificateOpen = true
  if (certificateStage.value === 'complete') {
    const remaining = (progress.value.certificateAcknowledgementUntil ?? 0) - Date.now()
    if (remaining > 0) showAcknowledgement(Math.min(remaining, acknowledgementDuration))
    else open('completion')
    return
  }
  // A received grant goes directly to completion, even on a fresh browser.
  if (!personalRequested.value || grantReady.value || downloadError.value) open('certificate')
  if (!downloadError.value) void prepareCertificate()
}

async function prepareCertificate() {
  if (certificateFile.value || downloadLoading.value) return
  downloadLoading.value = true
  downloadError.value = false
  const request = new AbortController()
  downloadRequest = request
  const { playthroughId } = progress.value
  // Finishing the letter replaces the progress object within the same playthrough.
  const current = () => downloadRequest === request && progress.value.playthroughId === playthroughId
  function fail() {
    if (!current()) return
    resetPreparedCertificate()
    downloadError.value = true
    if (personalRequested.value && progress.value.certificateOpen) open('certificate')
  }
  const timeout = setTimeout(fail, personalRequested.value || publicDemo.value ? 60000 : 12000)
  request.signal.addEventListener('abort', () => clearTimeout(timeout), { once: true })
  try {
    if (personalRequested.value) {
      if (!playthroughId) throw new Error('Missing playthrough ID')
      const decodePreview = async (blob: Blob) => {
        if (!current()) return
        const image = new Image()
        privatePreview.value = URL.createObjectURL(blob)
        image.src = privatePreview.value
        await image.decode()
      }
      const gift = await privateGift.prepare(playthroughId, request.signal, () => {
        if (!current()) return
        grantReady.value = true
        if (progress.value.certificateOpen && panel.value !== 'certificate') open('certificate')
      }, decodePreview)
      if (!current()) return
      progress.value.giftIssueId = gift.playthroughId
      if (gift.received) {
        resetPreparedCertificate()
        personalReceived.value = true
        if (progress.value.certificateOpen) openCertificate()
      } else {
        setCertificateFile(gift.file)
      }
    } else {
      const pdf = import('./assets/demo-certificate.pdf?url')
        .then(({ default: source }) => prepareDemoCertificate(source, request.signal))
      const preview = new Image()
      if (publicDemo.value && !progress.value.downloadStarted) {
        preview.src = certificatePreview
        request.signal.addEventListener('abort', () => preview.removeAttribute('src'), { once: true })
      }
      const [file] = await Promise.all([pdf, preview.src ? preview.decode() : undefined])
      if (current()) setCertificateFile(file)
    }
  } catch {
    fail()
  } finally {
    clearTimeout(timeout)
    if (downloadRequest === request) {
      downloadRequest = undefined
      downloadLoading.value = false
    }
  }
}

function setCertificateFile(file: File) {
  certificateDownload.value = URL.createObjectURL(new Blob([file], { type: 'application/octet-stream' }))
  certificateFile.value = file
}

function resetPreparedCertificate() {
  grantReady.value = false
  minimumElapsed.value = false
  downloadRequest?.abort()
  downloadRequest = undefined
  if (certificateDownload.value) URL.revokeObjectURL(certificateDownload.value)
  if (privatePreview.value) URL.revokeObjectURL(privatePreview.value)
  certificateDownload.value = ''
  privatePreview.value = ''
  certificateFile.value = undefined
  downloadLoading.value = false
  downloadError.value = false
}

function markDownloadStarted() {
  if (progress.value.downloadStarted) return
  const dialog = document.querySelector<HTMLDialogElement>('.certificate-dialog[open]')
  const height = dialog?.offsetHeight
  if (claimed.value) resetActivation()
  progress.value.downloadStarted = true
  void nextTick(() => {
    if (dialog?.isConnected && height && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      dialog.animate([{ height: `${height}px` }, { height: `${dialog.offsetHeight}px` }], { duration: 200, easing: 'ease-out' })
    }
    if (!sharing.value) certificateConfirm.value?.focus({ preventScroll: true })
  })
}

async function saveCertificate(event: MouseEvent) {
  const file = certificateFile.value
  if (!event.isTrusted || sharing.value || working.value
    || certificateStage.value === 'complete') return
  if (!file) {
    void prepareCertificate()
    return
  }
  const run = progress.value
  feedback.value = ''
  if (!canShareCertificate.value) {
    const frame = document.querySelector<HTMLIFrameElement>('iframe[name="room27-certificate-download"]')
    if (!frame?.contentWindow || !certificateDownload.value) {
      feedback.value = texts.ui.downloadRetry
      return
    }
    const attachment = document.createElement('a')
    attachment.href = certificateDownload.value
    attachment.download = file.name
    attachment.target = frame.name
    frame.after(attachment)
    attachment.click()
    attachment.remove()
    markDownloadStarted()
    return
  }
  sharing.value = true
  // Open the system sheet directly on this gesture, before any await.
  let deadline: ReturnType<typeof setTimeout> | undefined
  try {
    const saving = navigator.share({ files: [file] })
    markDownloadStarted()
    await Promise.race([saving, new Promise<never>((_, reject) => {
      deadline = setTimeout(() => reject(new DOMException('Share timed out', 'TimeoutError')), 30000)
    })])
  } catch (error) {
    if (progress.value === run && panel.value === 'certificate') {
      markDownloadStarted()
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        feedback.value = texts.ui.downloadRetry
        if (error instanceof TypeError || (error instanceof DOMException
          && ['NotAllowedError', 'NotSupportedError'].includes(error.name))) shareUnavailable.value = true
      }
    }
  } finally {
    clearTimeout(deadline)
    sharing.value = false
    if (progress.value === run) void nextTick(() => certificateConfirm.value?.focus({ preventScroll: true }))
  }
}

function showAcknowledgement(duration: number) {
  open('acknowledgement')
  confirmationTimer = setTimeout(() => {
    if (panel.value !== 'acknowledgement') return
    progress.value.certificateAcknowledgementUntil = undefined
    open('completion')
  }, duration)
}

async function confirmCertificate() {
  if (working.value || certificateStage.value !== 'pending') return
  if (personalRequested.value) {
    const run = progress.value
    const id = run.giftIssueId
    if (!id) return
    working.value = true
    feedback.value = ''
    try {
      await privateGift.confirm(id)
      if (progress.value !== run) return
      personalReceived.value = true
      resetPreparedCertificate()
      if (panel.value === 'certificate') {
        run.certificateAcknowledgementUntil = Date.now() + acknowledgementDuration
        showAcknowledgement(acknowledgementDuration)
      }
    } catch {
      if (progress.value === run) feedback.value = texts.ui.confirmRetry
    } finally {
      working.value = false
    }
    return
  }
  const playthroughId = progress.value.playthroughId
  working.value = true
  feedback.value = ''
  void notifications.send(playthroughId)
  try {
    await activeGiftService.value.confirm()
    claimed.value = await activeGiftService.value.isClaimed()
    if (!claimed.value) {
      feedback.value = texts.ui.confirmRetry
    } else {
      if (panel.value === 'certificate') {
        progress.value.certificateAcknowledgementUntil = Date.now() + acknowledgementDuration
        showAcknowledgement(acknowledgementDuration)
      }
    }
  } catch {
    feedback.value = texts.ui.confirmRetry
  } finally {
    working.value = false
  }
}

function resetActivation() {
  activeGiftService.value.reset()
  claimed.value = false
  if (progress.value.certificateAcknowledgementUntil !== undefined) progress.value.certificateAcknowledgementUntil = undefined
}

async function restart(resetClaim = false) {
  revealSoundPending = false
  audioAttempt++
  audioActivation = undefined
  audioStarted.value = false
  resetRunAudioMute()
  audioStatus.value = 'idle'
  stopSound(true)
  stopEffects()
  clearSceneTimers()
  if (demoMode.value) resetActivation()
  else personalReceived.value = false
  resetPreparedCertificate()
  progress.value = { ...freshProgress(), readCopy: !resetClaim && progress.value.readCopy.includes('note') ? ['note'] : [] }
  if (qaRequested.value) void enableAudio()
  if (!qaRequested.value) resetAssist()
  revealAnimation.value = false
  feedPhase.value = undefined
  openingGift.value = false
  rewardPulse.value = false
  catReply.value = ''
  roomWave.value = false
  moving.value = false
  notice.value = ''
  await close(false)
  if (qaRequested.value) {
    roofGreeting()
    document.querySelector<HTMLElement>('.roof-box')?.focus()
  } else if (startButton.value?.disabled) document.querySelector<HTMLElement>('.invitation .typing-skip')?.focus()
  else startButton.value?.focus()
}
</script>

<template>
  <div v-if="ready" class="game-shell" :class="[`at-${sceneId}`, { 'is-intro': intro }]" @pointerup.capture="startAudio" @click.capture="startAudio" @keydown.capture="startAudio">
    <header class="hud">
      <div class="hud-brand" :aria-label="texts.ui.brand"><span class="brand-mark" aria-hidden="true">✦</span>{{ texts.ui.brandName }} <b>{{ texts.ui.brandNumber }}</b></div>
      <div v-if="!intro || developer" class="hud-controls">
        <button v-if="!intro" class="hud-button sound-button" type="button" :data-audio="audioStatus" :title="soundButtonLabel" :aria-label="soundButtonLabel" :disabled="audioStatus === 'starting'" @click="toggleAudio">
          <span class="sound-icon" aria-hidden="true"><i /><i /><i /></span>
          <span v-if="audioStatus === 'retry'">{{ texts.ui.soundRetry }}</span>
        </button>
        <button v-if="developer" class="hud-button settings-button" type="button" :aria-label="texts.ui.settings" @click="open('settings', $event.currentTarget)"><span aria-hidden="true">⚙</span></button>
      </div>
    </header>

    <main class="stage" :aria-label="intro ? texts.ui.invitation : scene.name">
      <div class="stage-rails" aria-hidden="true"><i /><i /><i /><i /></div>
      <Transition name="location" @enter="startRevealSound">
        <div
          :key="sceneId" class="scene-frame"
          :class="{ 'reveal-light': sceneId === 'reveal' && revealAnimation, 'fridge-zoom': panel === 'tray', 'room-wave': sceneId === 'room' && roomWave }"
          :style="{ '--art-width': scene.width, '--art-height': scene.height, '--reveal-beat': `${revealBeatSeconds}s` }"
          :data-scene="sceneId"
        >
          <img class="scene-art" :src="scene.image" :width="scene.width" :height="scene.height" :alt="scene.description" fetchpriority="high" draggable="false">
          <CatSprite :scene="sceneId" :room-pose="roomPose" :reception-pose="receptionPose" />
          <div v-if="sceneId === 'street'" class="snow" aria-hidden="true"><i v-for="(flake, index) in snow" :key="index" :style="flake" /></div>
          <span v-if="sceneId === 'reception' && (progress.step === 'reception-awake' || progress.step === 'key')" class="monitor-awake" aria-hidden="true" />
          <span v-if="(progress.step === 'reception-awake' || progress.step === 'key')" class="terminal-signal" aria-hidden="true" />
          <span v-if="progress.step === 'note' && !reward" class="atlas-reward" aria-hidden="true">✦</span>
          <Typewriter v-if="catReply && sceneId !== 'bells'" :key="catReplyKey" class="cat-bubble" :blocks="[catReply]" passive aria-hidden="true" />
          <div v-if="intro" class="invitation">
            <div class="invitation-heading">
              <p class="eyebrow">{{ texts.intro.date }}</p>
              <h1>{{ texts.ui.brandName }} <em>{{ texts.ui.brandNumber }}</em></h1>
              <p class="intro-greeting">{{ texts.intro.greeting }}</p>
            </div>
            <div class="invitation-actions">
              <Typewriter class="invitation-text" :blocks="storyBlocks.intro" :read="storyRead('intro')" @finish="markRead('intro')">
                <template #actions="{ done }">
                  <button ref="startButton" type="button" class="primary-button start-button typing-action" :disabled="!done" @click="startGame">{{ texts.intro.start }} <span aria-hidden="true">→</span></button>
                </template>
              </Typewriter>
            </div>
          </div>
          <BellChallenge
            v-else-if="sceneId === 'bells'" :count="progress.bellCount" :heard="progress.heardPhrase"
            :assist-ready="assistReady('bells')" :prepare-audio="prepareBellAudio"
            @attempt="saveBellAttempt" @complete="showReveal" @mute="muteAudio"
          />
          <template v-else-if="sceneId !== 'reveal'">
            <button
              v-for="target in visibleTargets" :key="target.id" type="button" class="hotspot"
              :class="{
                'hotspot-cat': target.id === 'cat', 'hotspot-attention': cueTarget === target.id && !completedTask(target.id),
                'hotspot-guide': guideTarget === target.id, 'hotspot-sleeping': target.id === 'terminal' && progress.step === 'reception',
                'hotspot-unmarked': target.id === 'fridge',
                'hotspot-fridge-glow': target.id === 'fridge' && fridgeGlow,
                'hotspot-completed': completedTask(target.id), 'hotspot-available': availableTask(target.id),
                'hotspot-new': roomWave && target.id === 'atlas' && !completedTask(target.id),
              }"
              :style="{ left: `${target.x}%`, top: `${target.y}%` }" :aria-label="target.label" :aria-description="completedTask(target.id) ? texts.ui.completed : undefined" :data-target="target.id" :disabled="moving || !!feedPhase"
              @click="interact(target.id, $event)"
            ><span class="hotspot-mark" aria-hidden="true" /><span class="hotspot-label" aria-hidden="true">{{ target.label }}</span></button>
          </template>
          <template v-else>
            <h1 ref="sceneTitle" tabindex="-1" class="sr-only">{{ scene.name }}</h1>
            <RooftopGift :opened="progress.giftOpened" :busy="openingGift" :sheet="giftArtwork" @open="openGift">
              <div class="snow roof-snow" aria-hidden="true"><i v-for="(flake, index) in snow" :key="index" :style="flake" /></div>
            </RooftopGift>
          </template>
        </div>
      </Transition>
      <img v-if="nextScene" :src="nextScene" alt="" hidden fetchpriority="low" decoding="async">
      <img v-if="sceneId === 'room' && atLeast('note')" :src="openSafeArt" alt="" hidden fetchpriority="low" decoding="async">
    </main>

    <span class="sr-only" role="status" aria-atomic="true"><span :key="catReplyKey">{{ catReply }}</span></span>
    <footer class="game-footer" :class="{ 'intro-footer': intro || sceneId === 'bells' || sceneId === 'reveal' }">
      <template v-if="!intro && sceneId !== 'reveal' && sceneId !== 'bells'">
        <div class="footer-location">
          <span class="scene-number" aria-hidden="true">{{ scene.number }}</span>
          <div class="location-text"><h2 ref="sceneTitle" tabindex="-1">{{ scene.name }}</h2><p v-if="progress.step === 'street'" class="street-story">{{ texts.street.intro }}</p><p v-else role="status">{{ notice || (catReply ? '' : progressMessage) }}</p></div>
        </div>
        <button v-if="fragmentCount" class="hud-button fragment-button" :class="{ 'fragment-arrival': rewardPulse }" type="button" :aria-label="texts.ui.fragmentCount(fragmentCount)" @click="open('fragments', $event.currentTarget)"><span class="fragment-icon" aria-hidden="true">▦</span> <span class="fragment-count">{{ fragmentCount }}/4</span></button>
      </template>
    </footer>

    <GameDialog v-if="panel" :key="panel === 'acknowledgement' || panel === 'completion' ? 'final' : panel" :class="{ 'search-dialog': searching || searchFailed, 'gift-ready': searchWindow && !searching && !searchFailed, 'tray-dialog': panel === 'tray', 'safe-dialog': panel === 'open-safe', 'pass-dialog': panel === 'personal', 'reward-dialog': panel === 'reward', 'parchment-dialog': panel === 'papers', 'gift-dialog': panel === 'gift' || panel === 'certificate', 'certificate-dialog': panel === 'certificate', 'completion-dialog': panel === 'acknowledgement' || panel === 'completion' }" @close="closeDialog">
      <template v-if="panel === 'acknowledgement' || panel === 'completion'">
        <div v-if="panel === 'completion'" class="completion-stars" aria-hidden="true"><i v-for="star in 6" :key="star" /></div>
        <p id="dialog-title" class="completion-message" tabindex="-1" autofocus>{{ panelTitles[panel] }}</p>
      </template>
      <GiftSearch v-else-if="searching" @minimum="minimumElapsed = true" />
      <template v-else-if="searchFailed">
        <p id="dialog-title" class="inline-message" tabindex="-1" role="alert">{{ texts.ui.downloadRetry }}</p>
        <button type="button" class="primary-button" :disabled="working" @click="prepareCertificate">{{ texts.finale.replay }}</button>
      </template>
      <template v-else>
        <button v-if="!intro && panel !== 'certificate' && audioStatus === 'retry'" class="hud-button sound-button dialog-sound" type="button" :title="texts.ui.soundRetry" :aria-label="texts.ui.soundRetry" @click="toggleAudio">
          <span class="sound-icon" aria-hidden="true"><i /><i /><i /></span>
        </button>
        <p v-if="!awaitingCertificateConfirmation" class="eyebrow dialog-kicker">{{ panel === 'settings' ? texts.ui.brand : scene.name }}</p>
        <h2 id="dialog-title" tabindex="-1" autofocus>{{ currentRewardCopy && panel === 'reward' ? currentRewardCopy.title : panelTitles[panel] }}</h2>
      </template>

      <template v-if="panel === 'entry'">
        <p>{{ texts.street.puzzle.instruction }}</p>
        <MacroPlate :shares="entryShares" :suggested="suggested" @change="updatePlate" @check="checkOrder" />
      </template>
      <template v-else-if="panel === 'terminal'">
        <p>{{ texts.reception.puzzle.instruction }}</p>
        <OrderPuzzle :items="orderItems" :picked="progress.order" :suggested="suggested" @pick="pickOrder" @undo="clearOrder()" @clear="clearOrder(true)" @check="checkOrder" />
      </template>
      <template v-else-if="panel === 'lock'">
        <RingLock :rings="progress.rings" @rotate="rotateRing" />
      </template>
      <template v-else-if="panel === 'reward' && reward && currentRewardCopy">
        <div class="reward-card" :data-source="reward.id">
          <span class="reward-symbol">{{ reward.icon }}</span><strong class="reward-digit">{{ reward.digit }}</strong>
        </div>
        <p>{{ currentRewardCopy.text }}</p>
        <button class="primary-button wide-button reward-next" type="button" @click="close()">{{ currentRewardCopy.button }} <span aria-hidden="true">→</span></button>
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
        <p>{{ texts.room.atlas.instruction }}</p>
        <StarPuzzle :count="progress.starCount" :assisted="starAssist" @pick="connectStar" @undo="undoStar" />
        <form v-if="progress.starCount === stars.length" class="code-form" @submit.prevent="submitCode">
          <label for="atlas-answer">{{ texts.room.atlas.question }}</label>
          <div class="code-field"><input id="atlas-answer" v-model="input" type="text" autocomplete="off" maxlength="40"><button type="submit" class="primary-button">{{ texts.ui.check }}</button></div>
        </form>
      </template>
      <template v-else-if="panel === 'papers'">
        <ParchmentNote :read="progress.readCopy.includes('note')" @finish="markRead('note')">
          <template #actions="{ done }">
            <button class="primary-button wide-button typing-action" type="button" :disabled="!done" @click="close()">{{ texts.room.note.button }}</button>
          </template>
        </ParchmentNote>
      </template>
      <FragmentInventory v-else-if="panel === 'fragments'" :count="fragmentCount" />
      <template v-else-if="panel === 'container'">
        <form class="code-form" @submit.prevent="submitCode">
          <p id="safe-instruction">{{ texts.room.safe.instruction }}</p>
          <label for="code" class="sr-only">{{ texts.ui.code }}</label>
          <div class="code-field">
            <input id="code" aria-describedby="safe-instruction" v-model="input" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="4" placeholder="••••">
            <button type="submit" class="primary-button">{{ texts.ui.open }}<span aria-hidden="true">→</span></button>
          </div>
        </form>
        <p v-if="feedback" class="inline-message" role="status">{{ feedback }}</p>
        <div class="safe-reference-actions">
          <button class="quiet-button" type="button" :aria-expanded="safeReference === 'papers'" @click="safeReference = safeReference === 'papers' ? undefined : 'papers'">{{ texts.ui.note }}</button>
          <button class="quiet-button" type="button" :aria-expanded="safeReference === 'fragments'" @click="safeReference = safeReference === 'fragments' ? undefined : 'fragments'">{{ texts.ui.inventory }}</button>
        </div>
        <ParchmentNote v-if="safeReference === 'papers'" @vue:mounted="markRead('note')" />
        <FragmentInventory v-if="safeReference === 'fragments'" :count="fragmentCount" />
      </template>
      <div v-else-if="panel === 'open-safe'" class="open-safe-art">
        <span class="sr-only" role="status">{{ catReply }}</span>
        <img :src="openSafeArt" :alt="texts.ui.openSafeAlt" width="1536" height="1024" draggable="false">
        <button class="hotspot envelope-hotspot hotspot-guide" type="button" :aria-label="texts.ui.envelope" @click="openEnvelope"><span class="hotspot-mark" aria-hidden="true" /></button>
      </div>
      <LastLock v-else-if="panel === 'personal'" :unlocked="progress.step === 'pass-open'" :checking="working" :demo-mode="demoMode" :demo-fill="demoFill" @verify="verifyPass" @continue="go('bells')" @click="mechanismClick" />
      <template v-else-if="panel === 'gift'">
        <Typewriter class="gift-letter" :blocks="storyBlocks.gift" :read="storyRead('gift')" @finish="markRead('gift')">
          <template #actions="{ done }">
            <div class="gift-actions">
              <button ref="certificateButton" class="primary-button typing-action" type="button" :disabled="!done || !!progress.certificateOpen" @click="openCertificate">{{ texts.finale.openCertificate }}</button>
              <button type="button" class="restart-button" data-audio-control @click="restart()">{{ texts.finale.replay }}</button>
            </div>
          </template>
        </Typewriter>
      </template>
      <template v-else-if="panel === 'certificate' && !searching && !searchFailed">
        <template v-if="certificateStage === 'available'">
          <template v-if="!personalRequested || privatePreview">
            <div class="certificate-viewport" :aria-label="personalRequested ? 'Сертификат' : texts.ui.demoPreview">
              <img :src="personalRequested ? privatePreview : certificatePreview" :width="personalRequested ? 961 : 1800" height="1200" :alt="personalRequested ? 'Подарочный сертификат на урок игры на барабанах' : texts.ui.demoPreview" draggable="false" @contextmenu.prevent>
            </div>
          </template>
          <p class="gift-urgency">{{ texts.finale.urgency }}</p>
        </template>
        <div class="gift-actions">
          <button type="button" :class="certificateStage === 'pending' ? 'quiet-button' : 'primary-button'" :disabled="working || sharing || downloadLoading || (personalRequested && !certificateFile)" @click="saveCertificate">{{ texts.finale.download }} <span aria-hidden="true">↓</span></button>
          <iframe name="room27-certificate-download" title="Загрузка сертификата" sandbox="allow-downloads" hidden />
          <button v-if="certificateStage === 'pending'" ref="certificateConfirm" type="button" class="primary-button certificate-confirm" :disabled="working || (personalRequested && !progress.giftIssueId)" @click="confirmCertificate">{{ texts.ui.confirm }}</button>
        </div>
        <p v-if="downloadError" class="inline-message" role="status">{{ texts.ui.downloadRetry }}</p>
        <p v-if="feedback" class="inline-message" role="status">{{ feedback }}</p>
      </template>
      <template v-else-if="panel === 'settings' && developer">
        <div class="developer-controls">
          <p>{{ texts.ui.developer }}</p>
          <dl class="audio-diagnostics">
            <dt>AudioContext</dt><dd>{{ audioDiagnostics.context }}</dd>
            <dt>Фоновая дорожка</dt><dd>{{ audioDiagnostics.ambience }}</dd>
            <dt>Последняя попытка</dt><dd>{{ audioDiagnostics.result }}</dd>
            <dt>Ошибки</dt><dd>{{ audioDiagnostics.errors.join('\n') || '—' }}</dd>
          </dl>
          <dl v-if="qaRequested" class="audio-diagnostics notification-diagnostics" aria-label="Диагностика уведомлений">
            <dt>Сборка</dt><dd data-notify="build">{{ room27Build }}</dd>
            <dt>Тестовая авторизация</dt><dd data-notify="authorization">{{ notificationAuthorized ? 'да' : 'нет' }}</dd>
            <dt>Подтверждение нажато</dt><dd data-notify="confirmed">{{ notificationEvent ? 'да' : 'нет' }}</dd>
            <dt>Вызов запроса</dt><dd data-notify="attempts">{{ notificationEvent?.attempts ?? 0 }}</dd>
            <dt>Состояние запроса</dt><dd data-notify="state">{{ notificationEvent?.state ?? 'idle' }}</dd>
            <dt>HTTP-статус</dt><dd data-notify="http">{{ notificationEvent?.http ?? '—' }}</dd>
            <dt>Результат доставки</dt><dd data-notify="delivery">{{ notificationEvent?.delivery ?? '—' }}</dd>
            <dt>Код ошибки</dt><dd data-notify="error">{{ notificationEvent?.code ?? '—' }}</dd>
            <dt>ID события</dt><dd data-notify="id">{{ notificationEvent?.id ?? '—' }}</dd>
          </dl>
          <template v-if="qaRequested">
            <button v-for="event in retryableNotifications" :key="event.id" class="quiet-button" type="button" :disabled="!notificationAuthorized" @click="notifications.send(event.id)">Повторить запрос {{ event.id }}</button>
          </template>
          <button v-if="!qaRequested && !notificationAuthorized" class="quiet-button" type="button" :disabled="!claimed" @click="resetActivation">{{ texts.ui.resetActivation }}</button>
          <button class="quiet-button" type="button" data-audio-control @click="restart(true)">{{ qaRequested ? 'Начать новый QA-тест' : texts.ui.reset }}</button>
        </div>
      </template>

      <p v-if="panel !== 'personal' && panel !== 'gift' && panel !== 'certificate' && panel !== 'acknowledgement' && panel !== 'completion' && telegramBrowser && audioStarted && audioStatus === 'retry'" class="sound-browser-hint">{{ texts.ui.soundBrowserHint }}</p>
      <template v-if="['entry', 'terminal', 'lock', 'atlas', 'personal'].includes(panel) && !(panel === 'personal' && progress.step === 'pass-open')">
        <p v-if="feedback" class="inline-message" role="status">{{ feedback }}</p>
        <p v-if="hint" class="inline-message hint-message" role="status">{{ hint }}</p>
        <div class="puzzle-help">
          <button class="quiet-button" type="button" @click="showHint">{{ texts.ui.hint }}</button>
          <AssistButton v-if="panel !== 'personal' || demoMode" arrow :visible="assistReady(activeAssistPuzzle)" :disabled="working" @activate="help" />
        </div>
      </template>
    </GameDialog>
    <p v-if="!panel && telegramBrowser && audioStarted && audioStatus === 'retry'" class="sound-browser-hint sound-browser-hint-page" role="status">{{ texts.ui.soundBrowserHint }}</p>
  </div>
  <main v-else-if="personalRequested" class="qa-gate">
    <h1>ROOM 27</h1>
    <p v-if="personalChecking" role="status">Открываем приглашение…</p>
    <form v-else class="code-form" @submit.prevent="unlockPersonal">
      <p role="status">Не получилось открыть приглашение. Проверь соединение или открой исходную ссылку.</p>
      <label for="personal-link">Можно вставить ссылку-приглашение</label>
      <input id="personal-link" v-model="personalInput" type="password" autocomplete="off" autocapitalize="off" :spellcheck="false">
      <button class="primary-button" type="submit">Попробовать ещё раз</button>
    </form>
  </main>
  <main v-else-if="qaRequested" class="qa-gate">
    <h1>ROOM 27 · QA</h1>
    <p v-if="qaChecking" role="status">Проверяем тестовый доступ…</p>
    <form v-else class="code-form" @submit.prevent="unlockQa(qaInput)">
      <label for="qa-link">Вставь защищённую тестовую ссылку</label>
      <input id="qa-link" v-model="qaInput" type="password" autocomplete="off" autocapitalize="off" :spellcheck="false" required>
      <button class="primary-button" type="submit">Открыть QA</button>
      <p v-if="qaError" class="inline-message" role="status">Тестовый доступ не подтверждён. Проверь ссылку и соединение.</p>
    </form>
  </main>
</template>
