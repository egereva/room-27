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

const preferenceKey = 'room27:sound:v1'
export const revealBeatSeconds = 0.65
const loopCrossfadeSeconds = 0.18
const volume: Record<Track, number> = { ambience: 0.24, reveal: 0.55 }

const effectVolume: Record<Effect, number> = { deskBell: .47, doorOpen: .41, doorClose: .37, safeUnlock: .46, catReject: .44, catPurr: .42 }

let context: AudioContext | undefined
const buffers: Partial<Record<keyof typeof soundFiles, Promise<AudioBuffer | undefined>>> = {}
let playing: { track: Track; source?: AudioBufferSourceNode; gain?: GainNode } | undefined
const effects = new Map<Effect, { source?: AudioBufferSourceNode }>()
let effectsWarming = false

export function readSoundPreference() {
  try {
    return localStorage.getItem(preferenceKey) === '1'
  } catch {
    return false
  }
}

export function saveSoundPreference(enabled: boolean) {
  try {
    localStorage.setItem(preferenceKey, enabled ? '1' : '0')
  } catch {
    // Playback stays available for this visit when preferences cannot be saved.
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
    .catch(() => {
      delete buffers[track]
      return undefined
    })
}

export function prepareSound() {
  try {
    const audio = context ??= new AudioContext()
    if (audio.state !== 'running') void audio.resume().catch(() => undefined)
    void loadTrack(audio, 'reveal')
    return audio
  } catch {
    return undefined
  }
}

export function stopSound() {
  playing?.source?.stop()
  playing = undefined
}

export function playSound(cue: Track, offset = 0) {
  const audio = prepareSound()
  if (!audio || playing?.track === cue) return

  stopSound()
  const request: NonNullable<typeof playing> = { track: cue }
  playing = request
  const startedAt = performance.now()

  void loadTrack(audio, cue).then(buffer => {
    if (playing !== request) return
    const elapsed = (performance.now() - startedAt) / 1000
    if (!buffer || (cue === 'reveal' && (audio.state !== 'running' || elapsed > 0.12 + revealBeatSeconds - offset))) {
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
    if (playing === request) playing = undefined
  })
}

export function stopEffects() {
  for (const effect of effects.values()) effect.source?.stop()
  effects.clear()
  tick?.stop()
  tick = undefined
}

export function warmEffects() {
  if (effectsWarming) return
  const audio = prepareSound()
  if (!audio) return
  effectsWarming = true
  for (const effect of Object.keys(effectFiles) as Effect[]) void loadTrack(audio, effect)
}

export function playEffect(effect: Effect, duration?: number) {
  const audio = prepareSound()
  if (!audio || effects.has(effect)) return
  const request: { source?: AudioBufferSourceNode } = {}
  effects.set(effect, request)
  const requestedAt = performance.now()
  void loadTrack(audio, effect).then(buffer => {
    if (effects.get(effect) !== request) return
    if (!buffer || audio.state !== 'running' || performance.now() - requestedAt > 700) {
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
  }).catch(() => { if (effects.get(effect) === request) effects.delete(effect) })
}

let tick: OscillatorNode | undefined

export function playMechanismClick() {
  const audio = prepareSound()
  if (!audio || audio.state !== 'running') return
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
  const audio = prepareSound()
  if (!audio) return
  if (audio.state === 'running') return ringBell(audio, hz, seconds)
  const generation = bellGeneration
  void audio.resume().then(() => {
    if (generation === bellGeneration) ringBell(audio, hz, seconds)
  }).catch(() => undefined)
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
