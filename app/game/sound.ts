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
const volume: Record<Track, number> = { ambience: 0.07, reveal: 0.55 }
const quietAmbienceVolume = 0.01
const ambienceFadeSeconds = 0.55

const effectVolume: Record<Effect, number> = { deskBell: .47, doorOpen: .41, doorClose: .37, safeUnlock: .46, catReject: .44, catPurr: .42 }

let context: AudioContext | undefined
let resumeRequest: Promise<boolean> | undefined
let reportFailure: (() => void) | undefined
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
    .catch(() => {
      delete buffers[track]
      reportFailure?.()
      return undefined
    })
}

export function unlockSound(onFailure: () => void, retry = false) {
  reportFailure = onFailure
  try {
    if (retry && context) {
      stopSound()
      stopEffects()
      stopBells()
      if (context.state !== 'closed') void context.close().catch(() => undefined)
      context = undefined
    }

    const Audio = globalThis.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Audio) return Promise.resolve(false)
    const created = !context || context.state === 'closed'
    if (created) context = new Audio()
    const audio = context!
    if (created || audio.state !== 'running') {
      // Start a silent buffer inside the gesture, including in WebKit webviews.
      const source = audio.createBufferSource()
      source.buffer = audio.createBuffer(1, 1, audio.sampleRate)
      source.connect(audio.destination)
      source.onended = () => source.disconnect()
      source.start()
    }
    const running = resumeSound()
    void loadTrack(audio, 'reveal')
    return running
  } catch {
    return Promise.resolve(false)
  }
}

export function resumeSound(): Promise<boolean> {
  const audio = context
  if (!audio || audio.state === 'closed') return Promise.resolve(false)
  if (audio.state === 'running') return Promise.resolve(true)

  // Some autoplay policies leave resume() pending until another gesture.
  const resumed = audio.resume().then(() => audio.state === 'running', () => false)
  const request = new Promise<boolean>(resolve => {
    const timeout = setTimeout(() => resolve(false), 1200)
    void resumed.then(running => {
      clearTimeout(timeout)
      resolve(running)
    })
  })
  resumeRequest = request
  return request
}

export function suspendSound() {
  if (context?.state === 'running') void context.suspend().catch(() => undefined)
}

export function soundNeedsResume() {
  return context?.state !== 'running'
}

function isRunning(audio: AudioContext) {
  return audio === context && audio.state === 'running'
}

function whenRunning(audio: AudioContext) {
  return isRunning(audio) ? Promise.resolve(true) : resumeRequest ?? Promise.resolve(false)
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
  if (!audio) return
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
  if (cue === 'reveal') updateAmbienceLevel(.08)
  const startedAt = performance.now()

  function finish() {
    if (playing[cue] !== request) return
    delete playing[cue]
    if (cue === 'reveal') updateAmbienceLevel()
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
    } else {
      gain.connect(audio.destination)
      source.start(0, Math.min(offset + elapsed, revealBeatSeconds))
    }
  }).catch(() => {
    if (playing[cue] === request) {
      finish()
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
  for (const effect of Object.keys(effectFiles) as Effect[]) void loadTrack(audio, effect)
}

export function playEffect(effect: Effect, duration?: number) {
  const audio = context
  if (!audio || effects.has(effect)) return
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
  }).catch(() => {
    if (effects.get(effect) === request) {
      effects.delete(effect)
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
