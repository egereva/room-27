import ambience from '../../ROOM27-final-upgrade/audio/ambience.mp3?url'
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
const volume: Record<Track, number> = { ambience: 0.24, reveal: 0.55 }

const effectVolume: Record<Effect, number> = { deskBell: .47, doorOpen: .41, doorClose: .37, safeUnlock: .46, catReject: .44, catPurr: .42 }

let context: AudioContext | undefined
let resumeRequest: Promise<boolean> | undefined
let reportFailure: (() => void) | undefined
const buffers: Partial<Record<keyof typeof soundFiles, Promise<AudioBuffer | undefined>>> = {}
let playing: { track: Track; source?: AudioBufferSourceNode; gain?: GainNode } | undefined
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

export function stopSound() {
  playing?.source?.stop()
  playing = undefined
}

export function playSound(cue: Track, offset = 0) {
  const audio = context
  if (!audio || playing?.track === cue) return

  stopSound()
  const request: NonNullable<typeof playing> = { track: cue }
  playing = request
  const startedAt = performance.now()

  void Promise.all([loadTrack(audio, cue), whenRunning(audio)]).then(([buffer, running]) => {
    if (playing !== request) return
    const elapsed = (performance.now() - startedAt) / 1000
    if (!buffer || !running || !isRunning(audio) || (cue === 'reveal' && elapsed > 0.12 + revealBeatSeconds - offset)) {
      playing = undefined
      return
    }

    const source = audio.createBufferSource()
    const gain = audio.createGain()
    source.buffer = buffer
    gain.gain.value = volume[cue]
    source.connect(gain).connect(audio.destination)
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
      if (playing === request) playing = undefined
    }
    if (cue === 'ambience') {
      source.loop = true
      source.loopEnd = buffer.duration - loopCrossfadeSeconds
      gain.gain.setValueAtTime(0, audio.currentTime)
      gain.gain.linearRampToValueAtTime(volume[cue], audio.currentTime + 0.08)
      source.start()
    } else {
      source.start(0, Math.min(offset + elapsed, revealBeatSeconds))
    }
    request.source = source
    request.gain = gain
  }).catch(() => {
    if (playing === request) {
      playing = undefined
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
    if (playing?.track === 'ambience' && playing.gain) {
      const gain = playing.gain.gain
      const level = gain.value
      gain.cancelScheduledValues(now)
      gain.setValueAtTime(level, now)
      gain.linearRampToValueAtTime(.13, now + .045)
      gain.linearRampToValueAtTime(volume.ambience, now + Math.min(1.4, (duration ?? buffer.duration) + .15))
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
let bellGeneration = 0

export function stopBells() {
  bellGeneration++
  for (const gain of bellGains) gain.disconnect()
  bellGains.clear()
}

export function playBellTone(hz: number, seconds: number) {
  const audio = context
  if (!audio) return
  if (isRunning(audio)) return ringBell(audio, hz, seconds)
  const generation = bellGeneration
  const requestedAt = performance.now()
  void whenRunning(audio).then(running => {
    if (running && isRunning(audio) && generation === bellGeneration && performance.now() - requestedAt < 120) {
      ringBell(audio, hz, seconds)
    }
  })
}

function ringBell(audio: AudioContext, hz: number, seconds: number) {
  const now = audio.currentTime
  const decay = Math.min(.55, seconds * .87)
  const gain = audio.createGain()
  gain.connect(audio.destination)
  bellGains.add(gain)
  for (const [ratio, amplitude, stretch] of [[1, .14, 1], [2.01, .045, .65], [2.76, .025, .48]] as const) {
    const oscillator = audio.createOscillator()
    const tone = audio.createGain()
    oscillator.frequency.value = hz * ratio
    tone.gain.setValueAtTime(.0001, now)
    tone.gain.exponentialRampToValueAtTime(amplitude, now + .009)
    tone.gain.exponentialRampToValueAtTime(.0001, now + decay * stretch)
    oscillator.connect(tone).connect(gain)
    oscillator.start(now)
    oscillator.stop(now + decay * stretch)
    oscillator.onended = () => {
      oscillator.disconnect()
      tone.disconnect()
      if (ratio === 1 && bellGains.delete(gain)) gain.disconnect()
    }
  }
}
