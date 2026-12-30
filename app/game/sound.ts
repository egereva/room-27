import ambience from '../assets/magic-of-the-season.mp3?url'
import reveal from '../../ROOM27-final-upgrade/audio/reveal.mp3?url'
import deskBell from '../../ROOM27-playtest-upgrade/audio/desk-bell.mp3?url'
import doorOpen from '../../ROOM27-playtest-upgrade/audio/door-open.mp3?url'
import doorClose from '../../ROOM27-playtest-upgrade/audio/door-close.mp3?url'
import safeUnlock from '../../ROOM27-playtest-upgrade/audio/safe-unlock.mp3?url'
import catReject from '../../ROOM27-playtest-upgrade/audio/cat-reject.mp3?url'
import catPurr from '../../ROOM27-playtest-upgrade/audio/cat-purr.mp3?url'

const effectFiles = { deskBell, doorOpen, doorClose, safeUnlock, catReject, catPurr }
export type Effect = keyof typeof effectFiles
const soundFiles = { ambience, reveal, ...effectFiles }
type Track = 'ambience' | 'reveal'

export const revealBeatSeconds = 0.65
const loopCrossfadeSeconds = 0.18
const volume: Record<Track, number> = { ambience: 0.03, reveal: 0.55 }
const quietAmbienceVolume = 0.005
const ambienceFadeSeconds = 0.55
const muteKey = 'room27:audio-muted:v1'
const legacySoundKey = 'room27:sound:v1'
const silentPulse = 'data:audio/wav;base64,UklGRkQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YSAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=='

const effectVolume: Record<Effect, number> = { deskBell: .47, doorOpen: .41, doorClose: .37, safeUnlock: .46, catReject: .44, catPurr: .42 }

let context: AudioContext | undefined
let resumeRequest: Promise<boolean> | undefined
let cancelResume: (() => void) | undefined
let stalledContext: AudioContext | undefined
let suspending: AudioContext | undefined
let silentSource: AudioBufferSourceNode | undefined
let reportFailure: (() => void) | undefined
let muted = false
let preferenceKey = muteKey
let preferenceInSession = false
let mediaPrimer: HTMLAudioElement | undefined
let mediaPrimed = false
let mediaPriming = false
let diagnosticListener: (() => void) | undefined
let lastResult = 'idle'
const errors: string[] = []
const buffers: Partial<Record<keyof typeof soundFiles, Promise<AudioBuffer | undefined>>> = {}
interface Playback {
  source?: AudioBufferSourceNode
  gain?: GainNode
  effectDuck?: GainNode
  stopTimer?: ReturnType<typeof setTimeout>
}
const playing: Partial<Record<Track, Playback>> = {}
let quietAmbience = false
const effects = new Map<Effect, { source?: AudioBufferSourceNode }>()

export function getAudioDiagnostics() {
  const loop = playing.ambience
  return {
    context: context?.state ?? 'none',
    ambience: loop?.stopTimer !== undefined ? 'fading' : loop?.source ? 'started' : loop ? 'loading' : 'idle',
    result: lastResult,
    errors: [...errors],
  }
}

export function observeAudioDiagnostics(listener: (() => void) | undefined) {
  diagnosticListener = listener
}

function recordError(stage: string, error: unknown) {
  const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
  errors.push(`${stage}: ${detail}`)
  if (errors.length > 6) errors.shift()
  diagnosticListener?.()
}

export function loadAudioMute(personalScope?: string, qa = false) {
  preferenceInSession = qa
  preferenceKey = qa ? `${muteKey}:qa` : personalScope ? `${muteKey}:${personalScope}` : muteKey
  try {
    const storage = preferenceInSession ? sessionStorage : localStorage
    const saved = storage.getItem(preferenceKey)
    const preference = saved ?? localStorage.getItem(muteKey)
    if (preference === '1' || preference === '0') muted = preference === '1'
    else muted = localStorage.getItem(legacySoundKey) === '0'
    if (saved === null && preferenceKey !== muteKey) storage.setItem(preferenceKey, muted ? '1' : '0')
  } catch { /* Storage is optional. */ }
  return muted
}

export function setAudioMute(value: boolean) {
  muted = value
  try {
    const storage = preferenceInSession ? sessionStorage : localStorage
    storage.setItem(preferenceKey, value ? '1' : '0')
  } catch { /* Keep the tab preference. */ }
  if (value) {
    stopSound()
    stopEffects()
    stopBells()
    suspendSound()
    lastResult = 'muted'
    diagnosticListener?.()
  }
}

function primeMobileMedia() {
  const { userAgent, maxTouchPoints } = navigator
  const appleTouch = /iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)
  if (!appleTouch || mediaPrimed || mediaPriming) return
  try {
    mediaPrimer ??= new Audio(silentPulse)
    // The media call and Web Audio resume both run inside the same trusted gesture.
    mediaPriming = true
    void mediaPrimer.play().then(() => { mediaPrimed = true }, error => recordError('HTMLAudioElement.play', error))
      .finally(() => { mediaPriming = false })
  } catch (error) {
    mediaPriming = false
    recordError('HTMLAudioElement.play', error)
  }
}

function blendLoopSeam(buffer: AudioBuffer) {
  const overlap = Math.round(buffer.sampleRate * loopCrossfadeSeconds)
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel)
    for (let i = 0; i < overlap; i++) {
      const mix = i / (overlap - 1)
      const tail = samples[buffer.length - overlap + i] ?? 0
      const head = samples[i] ?? 0
      samples[i] = tail * (1 - mix) + head * mix
    }
  }
}

function loadTrack(audio: AudioContext, track: keyof typeof soundFiles) {
  return buffers[track] ??= fetch(soundFiles[track])
    .then(response => {
      if (!response.ok) throw new Error(`Audio request failed: ${response.status}`)
      return response.arrayBuffer()
    })
    .then(bytes => audio.decodeAudioData(bytes))
    .then(buffer => {
      if (track === 'ambience') blendLoopSeam(buffer)
      return buffer
    })
    .catch(error => {
      delete buffers[track]
      recordError(track, error)
      if (track === 'ambience') reportFailure?.()
      return undefined
    })
}

function cancelSoundResume() {
  const cancel = cancelResume
  resumeRequest = undefined
  cancelResume = undefined
  cancel?.()
}

export function unlockSound(onFailure: () => void) {
  if (muted) return Promise.resolve(false)
  reportFailure = onFailure
  cancelSoundResume()
  try {
    if (context && (context.state === 'closed' || (stalledContext === context && context.state === 'running'))) {
      stopSound()
      stopEffects()
      stopBells()
      if (context.state !== 'closed') void context.close().catch(error => recordError('AudioContext.close', error))
      context = undefined
      stalledContext = undefined
      silentSource?.disconnect()
      silentSource = undefined
    }

    const Audio = globalThis.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Audio) throw new Error('AudioContext unavailable')
    const created = !context || context.state === 'closed'
    if (created) context = new Audio()
    const audio = context!
    if (created) audio.addEventListener('statechange', () => {
      if (context === audio) diagnosticListener?.()
    })
    if ((created || audio.state !== 'running') && !silentSource) {
      // Start a silent buffer inside the gesture, including in WebKit webviews.
      const source = audio.createBufferSource()
      source.buffer = audio.createBuffer(1, 1, audio.sampleRate)
      source.connect(audio.destination)
      source.onended = () => {
        source.disconnect()
        if (silentSource === source) silentSource = undefined
      }
      source.start()
      silentSource = source
    }
    const running = resumeSound()
    primeMobileMedia()
    return running
  } catch (error) {
    lastResult = 'failed'
    recordError('Audio activation', error)
    return Promise.resolve(false)
  }
}

export function resumeSound(): Promise<boolean> {
  const active = context
  if (muted || !active || active.state === 'closed') return Promise.resolve(false)
  if (resumeRequest) return resumeRequest
  const audio: AudioContext = active

  lastResult = 'starting'
  const request = new Promise<boolean>(resolve => {
    let settled = false
    let probe: ReturnType<typeof setTimeout> | undefined
    let clockStart: number | undefined
    const timeout = setTimeout(() => {
      if (context === audio && resumeRequest === request && isRunning(audio)
        && clockStart !== undefined && audio.currentTime <= clockStart) stalledContext = audio
      finish(false, 'Playback never became ready')
    }, 1200)
    cancelResume = () => finish(false)
    function finish(running: boolean, error?: unknown) {
      if (settled) return
      settled = true
      clearTimeout(timeout)
      clearTimeout(probe)
      if (context === audio && resumeRequest === request) {
        if (running) stalledContext = undefined
        lastResult = running ? 'running' : 'failed'
        if (error) recordError('AudioContext.resume', error)
        else diagnosticListener?.()
      }
      resolve(running)
    }
    function checkClock() {
      const start = audio.currentTime
      clockStart = start
      // Some iOS interruptions leave state at "running" while the clock is frozen.
      function sample() {
        if (context !== audio || resumeRequest !== request || muted) return finish(false)
        if (isRunning(audio) && audio.currentTime > start) finish(true)
        else probe = setTimeout(sample, 60)
      }
      if (!settled) probe = setTimeout(sample, 60)
    }
    try {
      void audio.resume().then(checkClock, error => finish(false, error))
    } catch (error) {
      queueMicrotask(() => finish(false, error))
    }
  })
  resumeRequest = request
  diagnosticListener?.()
  void request.then(() => {
    if (resumeRequest === request) {
      resumeRequest = undefined
      cancelResume = undefined
    }
  })
  return request
}

export function suspendSound() {
  cancelSoundResume()
  const audio = context
  if (audio?.state !== 'running' || suspending === audio) return
  suspending = audio
  void audio.suspend().catch(error => recordError('AudioContext.suspend', error)).finally(() => {
    if (suspending === audio) suspending = undefined
  })
}

export function soundNeedsResume() {
  return context?.state !== 'running'
}

function isRunning(audio: AudioContext) {
  return !muted && audio === context && audio.state === 'running'
}

function whenRunning(audio: AudioContext) {
  return resumeRequest ?? Promise.resolve(isRunning(audio))
}

function fadeGain(gain: AudioParam, level: number, now: number, seconds: number) {
  const current = gain.value
  gain.cancelScheduledValues(now)
  gain.setValueAtTime(current, now)
  gain.linearRampToValueAtTime(level, now + seconds)
}

function updateAmbienceLevel(seconds = ambienceFadeSeconds) {
  const loop = playing.ambience
  if (!context || !loop?.gain || loop.stopTimer !== undefined) return
  const level = playing.reveal ? 0 : quietAmbience ? quietAmbienceVolume : volume.ambience
  fadeGain(loop.gain.gain, level, context.currentTime, seconds)
}

export function setAmbienceQuiet(quiet: boolean) {
  if (quietAmbience === quiet) return
  quietAmbience = quiet
  updateAmbienceLevel()
}

function stopTrack(cue: Track) {
  const request = playing[cue]
  if (!request) return
  clearTimeout(request.stopTimer)
  delete playing[cue]
  request.source?.stop()
  diagnosticListener?.()
}

export function stopSound(fadeAmbience = false) {
  stopTrack('reveal')
  const loop = playing.ambience
  if (fadeAmbience && loop?.gain && context?.state === 'running') {
    const seconds = .22
    clearTimeout(loop.stopTimer)
    fadeGain(loop.gain.gain, 0, context.currentTime, seconds)
    loop.stopTimer = setTimeout(() => {
      if (playing.ambience === loop) stopTrack('ambience')
    }, seconds * 1000)
  } else {
    stopTrack('ambience')
  }
}

export function playSound(cue: Track, offset = 0) {
  const audio = context
  if (!audio || muted) return
  const active = playing[cue]
  if (active) {
    if (active.stopTimer !== undefined) {
      clearTimeout(active.stopTimer)
      active.stopTimer = undefined
      updateAmbienceLevel()
    }
    return
  }

  const request: Playback = {}
  playing[cue] = request
  diagnosticListener?.()
  if (cue === 'reveal') updateAmbienceLevel(.08)
  const startedAt = performance.now()

  function finish() {
    if (playing[cue] !== request) return
    delete playing[cue]
    if (cue === 'reveal') updateAmbienceLevel()
    diagnosticListener?.()
  }

  void Promise.all([loadTrack(audio, cue), whenRunning(audio)]).then(([buffer, running]) => {
    if (playing[cue] !== request) return
    const elapsed = (performance.now() - startedAt) / 1000
    if (!buffer || !running || !isRunning(audio) || (cue === 'reveal' && elapsed > 0.12 + revealBeatSeconds - offset)) {
      finish()
      return
    }

    const source = audio.createBufferSource()
    const gain = audio.createGain()
    source.buffer = buffer
    gain.gain.value = cue === 'ambience' ? 0 : volume.reveal
    request.source = source
    request.gain = gain
    source.connect(gain)
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
      request.effectDuck?.disconnect()
      finish()
    }
    if (cue === 'ambience') {
      // Separate scene and effect gain so an effect cannot raise the level during bells.
      const effectDuck = audio.createGain()
      gain.connect(effectDuck).connect(audio.destination)
      request.effectDuck = effectDuck
      source.loop = true
      source.loopEnd = buffer.duration - loopCrossfadeSeconds
      updateAmbienceLevel(.28)
      source.start()
      diagnosticListener?.()
    } else {
      gain.connect(audio.destination)
      source.start(0, Math.min(offset + elapsed, revealBeatSeconds))
    }
  }).catch(error => {
    if (playing[cue] === request) {
      finish()
      recordError(cue, error)
      reportFailure?.()
    }
  })
}

export function stopEffects() {
  for (const effect of effects.values()) effect.source?.stop()
  effects.clear()
  tick?.stop()
  tick = undefined
}

export function warmEffects() {
  const audio = context
  if (!audio) return
  void loadTrack(audio, 'reveal')
  for (const effect of Object.keys(effectFiles) as Effect[]) void loadTrack(audio, effect)
}

export function playEffect(effect: Effect, duration?: number) {
  const audio = context
  if (!audio || muted || effects.has(effect)) return
  const request: { source?: AudioBufferSourceNode } = {}
  effects.set(effect, request)
  const requestedAt = performance.now()
  void Promise.all([loadTrack(audio, effect), whenRunning(audio)]).then(([buffer, running]) => {
    if (effects.get(effect) !== request) return
    if (!buffer || !running || !isRunning(audio) || performance.now() - requestedAt > 700) {
      effects.delete(effect)
      return
    }
    const now = audio.currentTime
    const ambienceDuck = playing.ambience?.effectDuck?.gain
    if (ambienceDuck) {
      fadeGain(ambienceDuck, .13 / .24, now, .045)
      ambienceDuck.linearRampToValueAtTime(1, now + Math.min(1.4, (duration ?? buffer.duration) + .15))
    }
    const source = audio.createBufferSource()
    const gain = audio.createGain()
    source.buffer = buffer
    gain.gain.value = effectVolume[effect]
    source.connect(gain).connect(audio.destination)
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
      if (effects.get(effect) === request) effects.delete(effect)
    }
    if (duration) source.start(0, 0, duration)
    else source.start()
    request.source = source
  }).catch(error => {
    if (effects.get(effect) === request) {
      effects.delete(effect)
      recordError(effect, error)
      reportFailure?.()
    }
  })
}

let tick: OscillatorNode | undefined

export function playMechanismClick() {
  const audio = context
  if (!audio) return
  if (isRunning(audio)) return clickMechanism(audio)
  const requestedAt = performance.now()
  void whenRunning(audio).then(running => {
    if (running && isRunning(audio) && performance.now() - requestedAt < 120) clickMechanism(audio)
  })
}

function clickMechanism(audio: AudioContext) {
  tick?.stop()
  const start = audio.currentTime
  const oscillator = audio.createOscillator()
  const gain = audio.createGain()
  tick = oscillator
  oscillator.type = 'triangle'
  oscillator.frequency.setValueAtTime(1310, start)
  oscillator.frequency.exponentialRampToValueAtTime(540, start + .025)
  gain.gain.setValueAtTime(.052, start)
  gain.gain.exponentialRampToValueAtTime(.0001, start + .027)
  oscillator.connect(gain).connect(audio.destination)
  oscillator.start(start)
  oscillator.stop(start + .03)
  oscillator.onended = () => {
    oscillator.disconnect()
    gain.disconnect()
    if (tick === oscillator) tick = undefined
  }
}

const bellGains = new Set<GainNode>()
const bellDecaySeconds = .261
let bellGeneration = 0

export function stopBells() {
  bellGeneration++
  for (const gain of bellGains) gain.disconnect()
  bellGains.clear()
}

export function playBellTone(hz: number) {
  const audio = context
  if (!audio) return
  if (isRunning(audio)) return ringBell(audio, hz)
  const generation = bellGeneration
  const requestedAt = performance.now()
  void whenRunning(audio).then(running => {
    if (running && isRunning(audio) && generation === bellGeneration && performance.now() - requestedAt < 120) {
      ringBell(audio, hz)
    }
  })
}

function ringBell(audio: AudioContext, hz: number) {
  const now = audio.currentTime
  const gain = audio.createGain()
  gain.connect(audio.destination)
  bellGains.add(gain)
  for (const [ratio, amplitude, stretch] of [[1, .14, 1], [2.01, .045, .65], [2.76, .025, .48]] as const) {
    const end = now + bellDecaySeconds * stretch
    const oscillator = audio.createOscillator()
    const tone = audio.createGain()
    oscillator.frequency.value = hz * ratio
    tone.gain.setValueAtTime(.0001, now)
    tone.gain.exponentialRampToValueAtTime(amplitude, now + .009)
    tone.gain.exponentialRampToValueAtTime(.0001, end)
    oscillator.connect(tone).connect(gain)
    oscillator.start(now)
    oscillator.stop(end)
    oscillator.onended = () => {
      oscillator.disconnect()
      tone.disconnect()
      if (ratio === 1 && bellGains.delete(gain)) gain.disconnect()
    }
  }
}
