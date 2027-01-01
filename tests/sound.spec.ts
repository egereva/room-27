import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { randomBytes } from 'node:crypto'
import { finishGiftSearch } from './demo-attachment'
import { texts } from '../app/data/texts'
import { mockPersonalGift } from './personal-gift'

type AudioEvent = {
  event: 'start' | 'stop' | 'tone' | 'click' | 'partial' | 'music-ramp' | 'blackout'
  track?: 'ambience' | 'reveal' | 'effect'
  asset?: string
  time: number
  offset?: number
  loopEnd?: number
  seam?: number
  hz?: number
  duration?: number
  level?: number
  envelope?: [number, number][]
  waveform?: OscillatorType
  pose?: string
  bubble?: string
  trayOpen?: boolean
  monitorAwake?: boolean
  safeOpen?: boolean
}

declare global {
  interface Window {
    room27AudioEvents: AudioEvent[]
    room27Loop?: { buffer: AudioBuffer; end: number }
    room27Ambience?: { source: AudioBufferSourceNode; gain?: AudioParam }
  }
}

async function observeAudio(page: Page) {
  await page.addInitScript(() => {
    window.room27AudioEvents = []
    const tracks = new WeakMap<AudioBufferSourceNode, 'ambience' | 'reveal' | 'effect'>()
    const assetByBytes = new WeakMap<ArrayBuffer, string>()
    const assetByBuffer = new WeakMap<AudioBuffer, string>()
    const readBytes = Response.prototype.arrayBuffer
    Response.prototype.arrayBuffer = async function () {
      const bytes = await readBytes.call(this)
      const name = this.url.match(/\/([^/?.]+)(?:\.[\w-]+)?\.mp3(?:\?.*)?$/)?.[1]
      if (name) assetByBytes.set(bytes, name)
      return bytes
    }
    const decode = BaseAudioContext.prototype.decodeAudioData
    BaseAudioContext.prototype.decodeAudioData = function (bytes, ...callbacks) {
      const name = assetByBytes.get(bytes)
      return decode.call(this, bytes, ...callbacks).then(buffer => {
        if (name) assetByBuffer.set(buffer, name)
        return buffer
      })
    }
    const originalStart = AudioBufferSourceNode.prototype.start
    const originalStop = AudioBufferSourceNode.prototype.stop
    const toneStart = OscillatorNode.prototype.start
    const toneStop = OscillatorNode.prototype.stop
    const nodeConnect = AudioNode.prototype.connect
    const rampGain = AudioParam.prototype.exponentialRampToValueAtTime
    const linearRamp = AudioParam.prototype.linearRampToValueAtTime
    const startTimes = new WeakMap<OscillatorNode, number>()
    const toneGains = new WeakMap<OscillatorNode, AudioParam>()
    const gainRamps = new WeakMap<AudioParam, [number, number][]>()
    // Keep the gain wrappers alive because WebKit can recreate them between transitions.
    const bufferGains = new Map<AudioParam, AudioBufferSourceNode>()
    AudioParam.prototype.exponentialRampToValueAtTime = function (value, time) {
      const ramps = gainRamps.get(this) ?? []
      ramps.push([value, time])
      gainRamps.set(this, ramps)
      return rampGain.call(this, value, time)
    }
    AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
      if (this instanceof OscillatorNode && args[0] instanceof GainNode) toneGains.set(this, args[0].gain)
      if (this instanceof AudioBufferSourceNode && args[0] instanceof GainNode) bufferGains.set(args[0].gain, this)
      return Reflect.apply(nodeConnect, this, args)
    }
    AudioParam.prototype.linearRampToValueAtTime = function (level, at) {
      const source = bufferGains.get(this)
      if (source?.loop) {
        window.room27AudioEvents.push({ event: 'music-ramp', level, duration: at - source.context.currentTime, time: performance.now() })
      }
      return linearRamp.call(this, level, at)
    }
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer?.length === 1) return originalStart.apply(this, args)
      const track = this.loop ? 'ambience' : (this.buffer?.duration ?? 0) < 4 ? 'effect' : 'reveal'
      tracks.set(this, track)
      const data = this.buffer?.getChannelData(0)
      const edge = this.buffer ? Math.round(this.loopEnd * this.buffer.sampleRate) : 0
      const seam = track === 'ambience' && data ? Math.abs(data[0] - data[edge - 1]) : undefined
      if (track === 'ambience' && this.buffer) window.room27Loop = { buffer: this.buffer, end: this.loopEnd }
      originalStart.apply(this, args)
      if (track === 'ambience') {
        const gain = [...bufferGains].find(([, candidate]) => candidate === this)?.[0]
        window.room27Ambience = { source: this, gain }
      }
      window.room27AudioEvents.push({ event: 'start', track, asset: this.buffer ? assetByBuffer.get(this.buffer) : undefined, time: performance.now(), offset: args[1] ?? 0, loopEnd: this.loopEnd, seam, duration: this.buffer?.duration, pose: document.querySelector<HTMLElement>('[data-scene=room] .scene-cat')?.dataset.pose, bubble: [...document.querySelectorAll('.cat-bubble')].at(-1)?.textContent ?? undefined, trayOpen: !!document.querySelector('.tray-dialog[open]'), monitorAwake: !!document.querySelector('.terminal-signal'), safeOpen: !!document.querySelector('.safe-dialog[open]') })
    }
    AudioBufferSourceNode.prototype.stop = function (...args) {
      originalStop.apply(this, args)
      window.room27AudioEvents.push({ event: 'stop', track: tracks.get(this), time: performance.now() })
    }
    OscillatorNode.prototype.start = function (...args) {
      toneStart.apply(this, args)
      startTimes.set(this, args[0] ?? 0)
      if (this.frequency.value < 650) window.room27AudioEvents.push({ event: 'tone', time: performance.now(), hz: this.frequency.value })
      if (this.type === 'triangle') window.room27AudioEvents.push({ event: 'click', time: performance.now() })
    }
    OscillatorNode.prototype.stop = function (time = 0) {
      toneStop.call(this, time)
      const start = startTimes.get(this)
      const gain = toneGains.get(this)
      if (this.type !== 'sine' || start === undefined || !gain) return
      const round = (value: number) => Number(value.toFixed(5))
      window.room27AudioEvents.push({
        event: 'partial', time: performance.now(), hz: round(this.frequency.value), waveform: this.type,
        duration: round(time - start), envelope: gainRamps.get(gain)?.map(([value, at]) => [value, round(at - start)]),
      })
    }
    document.addEventListener('animationstart', event => {
      if (event.animationName !== 'reveal-blackout') return
      // The callback can arrive after the CSS timeline has already advanced.
      const animation = document.getAnimations().find(item => (item as CSSAnimation).animationName === event.animationName)
      if (typeof animation?.startTime === 'number' && animation.effect) {
        window.room27AudioEvents.push({ event: 'blackout', time: animation.startTime + animation.effect.getTiming().delay })
      }
    })
  })
}

const readAudio = (page: Page) => page.evaluate(() => window.room27AudioEvents)
const readStarts = async (page: Page) => (await readAudio(page)).filter(event => event.event === 'start')

async function expectAudibleAmbience(page: Page, expectedGain = .03) {
  const state = () => page.evaluate(() => {
    const ambience = window.room27Ambience
    return { state: ambience?.source.context.state, time: ambience?.source.context.currentTime ?? 0, gain: ambience?.gain?.value ?? 0 }
  })
  await expect.poll(async () => (await state()).state).toBe('running')
  await expect.poll(async () => (await state()).gain).toBeCloseTo(expectedGain, 3)
  const initial = await state()
  expect(initial.state).toBe('running')
  await expect.poll(async () => (await state()).time).toBeGreaterThan(initial.time)
}

test('новый проход запускает звук после сохранённого отключения в предыдущем', async ({ page }) => {
  await observeAudio(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    if (!localStorage.getItem('room27:progress:v1')) {
      localStorage.setItem('room27:progress:v1', JSON.stringify({ version: 4, step: 'reveal', giftOpened: true }))
      localStorage.setItem('room27:audio-muted:v1', '1')
    }
  })
  await page.goto('./')
  await expect(page.locator('.hud .sound-button')).toHaveAttribute('data-audio', 'muted')
  expect(await readStarts(page)).toEqual([])
  await page.getByRole('button', { name: texts.finale.replay }).click()
  await page.reload()
  await page.getByRole('button', { name: texts.intro.start }).click()
  await expectAudibleAmbience(page)
  expect((await readStarts(page)).map(event => event.track)).toEqual(['ambience'])
})

test('первый жест после возврата восстанавливает звук, пока фоновый resume ждёт браузер', async ({ page }) => {
  await observeAudio(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    const state = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'state')!.get!
    const resume = AudioContext.prototype.resume
    const suspend = AudioContext.prototype.suspend
    let interrupted = false
    Object.defineProperty(AudioContext.prototype, 'state', {
      get() { return interrupted ? 'interrupted' : state.call(this) },
    })
    AudioContext.prototype.suspend = function () {
      return suspend.call(this).then(() => { interrupted = true })
    }
    AudioContext.prototype.resume = function () {
      if (interrupted) {
        const dataset = document.documentElement.dataset
        if (!dataset.backgroundResume) {
          dataset.backgroundResume = 'pending'
          return new Promise<void>(() => {})
        }
        dataset.gestureResume = String(navigator.userActivation.isActive)
        interrupted = false
      }
      return resume.call(this)
    }
  })
  await page.goto('./')
  await page.getByRole('button', { name: texts.intro.start }).click()
  await expectAudibleAmbience(page)
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })))
  await expect.poll(() => page.evaluate(() => window.room27Ambience?.source.context.state)).toBe('interrupted')
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
  await expect(page.locator('html')).toHaveAttribute('data-background-resume', 'pending')
  await page.locator('.hud-brand').click()
  await expect(page.locator('html')).toHaveAttribute('data-gesture-resume', 'true')
  await expectAudibleAmbience(page)
  expect((await readStarts(page)).map(event => event.track)).toEqual(['ambience'])
  expect(await page.evaluate(() => localStorage.getItem('room27:audio-muted:v1'))).not.toBe('1')

  await page.evaluate(() => (window.room27Ambience!.source.context as AudioContext).close())
  await expect(page.locator('.hud .sound-button')).toHaveAttribute('data-audio', 'retry')
  await page.locator('.hud-brand').click()
  await expectAudibleAmbience(page)
  expect((await readStarts(page)).map(event => event.track)).toEqual(['ambience', 'ambience'])
})

test('восстанавливает прежнее отключение, пока игрок сам не включит звук', async ({ page }) => {
  await observeAudio(page)
  await page.addInitScript(() => {
    if (!localStorage.getItem('room27:progress:v1')) {
      localStorage.setItem('room27:progress:v1', JSON.stringify({ version: 3, step: 'street' }))
      localStorage.setItem('room27:sound:v1', '0')
    }
  })
  await page.goto('./')
  const sound = page.locator('.hud .sound-button')
  await expect(sound).toHaveAttribute('data-audio', 'muted')
  await page.locator('.hud-brand').click()
  expect(await readStarts(page)).toEqual([])
  await sound.click()
  await expectAudibleAmbience(page)
  await sound.click()
  await expect(sound).toHaveAttribute('data-audio', 'muted')
  await expect.poll(() => page.evaluate(() => window.room27Ambience?.source.context.state)).toBe('suspended')
  await page.reload()
  await expect(sound).toHaveAttribute('data-audio', 'muted')
  expect(await readStarts(page)).toEqual([])
  await sound.click()
  await expectAudibleAmbience(page)
})

test('персональное приглашение запускает звук на первом Погнали', async ({ page, isMobile }) => {
  await observeAudio(page)
  const invite = await mockPersonalGift(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`./${invite.fragment}`)
  expect(await readStarts(page)).toEqual([])
  const start = page.getByRole('button', { name: texts.intro.start })
  if (isMobile) await start.tap()
  else await start.click()
  await expectAudibleAmbience(page)
  expect((await readStarts(page)).map(event => event.track)).toEqual(['ambience'])
})

test('новый QA-проход сбрасывает mute и запускает звук в жесте перезапуска', async ({ page }) => {
  await observeAudio(page)
  await page.addInitScript(() => {
    localStorage.setItem('room27:audio-muted:v1', '1')
    if (!sessionStorage.getItem('room27:qa-progress:v1')) {
      sessionStorage.setItem('room27:qa-progress:v1', JSON.stringify({ version: 4, step: 'reveal' }))
    }
  })
  await page.route('**/v1/demo/access', route => route.fulfill({
    status: 204, headers: { 'access-control-allow-origin': new URL(page.url()).origin },
  }))
  const token = randomBytes(32).toString('base64url')
  await page.goto(`./?qa=1#room27-test=${token}`)
  await expect(page.locator('.hud .sound-button')).toHaveAttribute('data-audio', 'muted')
  await page.getByRole('button', { name: texts.ui.settings }).click()
  await page.getByRole('button', { name: 'Начать новый QA-тест' }).click()
  await expectAudibleAmbience(page)
  expect((await readStarts(page)).map(event => event.track)).toEqual(['ambience'])
  expect(await page.evaluate(() => localStorage.getItem('room27:audio-muted:v1'))).toBe('1')
})

async function restoreBells(page: Page, heardPhrase = false, bellCount = 0) {
  await page.evaluate(({ heardPhrase, bellCount }) => {
    localStorage.setItem('room27:progress:v1', JSON.stringify({ version: 4, step: 'bells', heardPhrase, bellCount }))
  }, { heardPhrase, bellCount })
  await page.reload()
  await expect(page.getByRole('heading', { name: texts.bells.title })).toBeVisible()
}

test('проигрывает четыре высоты и ритм партитуры после доверенного жеста', async ({ page }) => {
  await observeAudio(page)
  await page.goto('./')
  await page.evaluate(() => localStorage.setItem('room27:sound:v1', '0'))
  await expect(page.getByRole('button', { name: 'Звук', exact: true })).toHaveCount(0)
  expect(await readStarts(page)).toEqual([])
  const music = page.waitForResponse(/magic-of-the-season(?:\.[\w-]+)?\.mp3(?:\?.*)?$/)
  await page.getByRole('button', { name: 'Погнали!' }).click()
  expect((await music).ok()).toBe(true)
  await expect.poll(async () => (await readStarts(page)).length).toBe(1)
  const [ambience] = await readStarts(page)
  expect(ambience.track).toBe('ambience')
  expect(ambience.duration).toBeGreaterThan(164)
  expect(ambience.duration).toBeLessThan(169)
  expect(ambience.loopEnd).toBeCloseTo(ambience.duration! - .18, 4)
  expect(ambience.seam).toBeLessThan(0.01)
  const loopError = await page.evaluate(async () => {
    const { buffer, end } = window.room27Loop!
    const rate = buffer.sampleRate
    const before = Math.round(rate * .06)
    const after = Math.round(rate * .34)
    const offline = new OfflineAudioContext(buffer.numberOfChannels, before + after, rate)
    const source = offline.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.loopEnd = end
    source.connect(offline.destination)
    source.start(0, (Math.round(end * rate) - before) / rate)
    const rendered = (await offline.startRendering()).getChannelData(0)
    const expected = buffer.getChannelData(0)
    let error = 0
    for (let frame = 0; frame < after; frame++) {
      error = Math.max(error, Math.abs(rendered[before + frame] - expected[frame]))
    }
    return error
  })
  expect(loopError).toBeLessThan(.005)
  await restoreBells(page)
  expect(await readAudio(page)).toEqual([])
  await page.getByRole('button', { name: texts.ui.show, exact: true }).click()
  await expect(page.getByRole('button', { name: 'Показать ещё раз' })).toBeEnabled({ timeout: 8000 })
  const notes = (await readAudio(page)).filter(event => event.event === 'tone')
  expect(notes.map(note => Math.round(note.hz!))).toEqual([523, 523, 523, 523, 523, 523, 523, 622, 415, 466, 523])
  for (const [index, beats] of [.5, .5, 1, .5, .5, 1, .5, .5, .75, .25].entries()) {
    expect(Math.abs(notes[index + 1].time - notes[index].time - beats * 640)).toBeLessThan(115)
  }
  expect((await readStarts(page)).map(event => event.track)).toEqual(['ambience'])
})

test('синхронизирует первый удар сбивки с появлением финальной сцены', async ({ page }) => {
  await observeAudio(page)
  await page.goto('./')
  await restoreBells(page, true, 10)
  await page.getByRole('heading', { name: texts.bells.title }).click()
  await expectAudibleAmbience(page, .005)
  await page.getByRole('button', { name: /^Колокольчик 3\./ }).click()
  await expect(page.getByRole('button', { name: 'Открыть подарок' })).toBeEnabled()
  await expect.poll(async () => (await readStarts(page)).map(event => event.track)).toEqual(['ambience', 'reveal'])
  const starts = await readStarts(page)
  const [, strike] = starts
  const firstHit = strike.time + (.65 - (strike.offset ?? 0)) * 1000
  await expect.poll(async () => {
    const release = (await readAudio(page)).find(event => event.event === 'blackout')
    return release ? Math.abs(firstHit - release.time) : Infinity
  }).toBeLessThan(115)

  await page.getByRole('button', { name: 'Открыть подарок' }).click()
  await page.reload()
  await expect(page.getByRole('heading', { name: texts.finale.title })).toBeVisible()
  expect(await readStarts(page)).toEqual([])
})

test('обычный, медленный и ручной удары имеют один тембр, gain и затухание', async ({ page }) => {
  await observeAudio(page)
  await page.goto('./')
  await restoreBells(page)
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const phase = page.locator('.bell-challenge')
  const take = () => page.evaluate(() => window.room27AudioEvents.splice(0))
  const tones = (events: AudioEvent[]) => events.filter(event => event.event === 'tone')
  const signatures = (events: AudioEvent[]) => events.filter(event => event.event === 'partial')
    .map(({ hz, waveform, duration, envelope }) => ({ hz, waveform, duration, envelope }))

  await button(texts.ui.show).click()
  await expect(phase).toHaveAttribute('data-phase', 'answer', { timeout: 8000 })
  const normal = await take()
  await button(texts.ui.slow).click()
  await button(texts.ui.repeat).click()
  await expect(phase).toHaveAttribute('data-phase', 'answer', { timeout: 10000 })
  const slow = await take()
  const normalTones = tones(normal)
  const slowTones = tones(slow)
  expect(normalTones).toHaveLength(11)
  expect(slowTones).toHaveLength(11)
  const measure = (notes: AudioEvent[]) => notes[2].time - notes[0].time
  expect(measure(slowTones) - measure(normalTones)).toBeGreaterThan(150)
  expect(signatures(normal)).toHaveLength(33)
  expect(signatures(slow)).toEqual(signatures(normal))
  expect(signatures(normal)[0]).toMatchObject({ duration: .261, envelope: [[.14, .009], [.0001, .261]] })

  for (const id of [3, 4, 1, 2]) {
    await page.getByRole('button', { name: new RegExp(`^Колокольчик ${id}\\.`) }).click()
    await expect(page.locator('.bell-lit')).toHaveAttribute('aria-label', new RegExp(`^Колокольчик ${id}\\.`))
  }
  const manual = await take()
  const reference = signatures(normal)
  expect(signatures(manual)).toEqual([0, 7, 8, 9].flatMap(index => reference.slice(index * 3, index * 3 + 3)))
  expect([...normal, ...slow, ...manual]
    .filter(event => event.event === 'click' || (event.event === 'start' && event.track !== 'ambience'))).toEqual([])
})

test('одна фоновая петля плавно меняет громкость с 3% до 0,5% на колокольчиках и обратно', async ({ page }) => {
  await observeAudio(page)
  await page.goto('./')
  await page.evaluate(() => {
    localStorage.setItem('room27:progress:v1', JSON.stringify({ version: 4, step: 'pass-open' }))
  })
  await page.reload()
  await page.getByRole('heading', { name: texts.room.personalLock.title }).click()
  const levels = async () => (await readAudio(page)).filter(event => event.event === 'music-ramp')
  await expect.poll(async () => (await levels()).map(event => event.level)).toEqual([.03])
  await page.getByRole('button', { name: texts.room.personalLock.nextButton }).click()
  await expect.poll(async () => (await levels()).at(-1)?.level).toBe(.005)
  await page.getByRole('button', { name: texts.ui.show }).click()
  await expect(page.getByRole('button', { name: texts.ui.repeat })).toBeEnabled({ timeout: 8000 })
  expect((await levels()).at(-1)?.level).toBe(.005)
  for (const id of [3, 3, 3, 3, 3, 3, 3, 4, 1, 2, 3]) {
    await page.getByRole('button', { name: new RegExp(`^Колокольчик ${id}\\.`) }).click()
  }
  await expect(page.getByRole('button', { name: texts.finale.openGiftLabel })).toBeEnabled()
  await expect.poll(async () => (await levels()).some(event => event.level === 0)).toBe(true)
  await expect.poll(async () => (await levels()).at(-1)?.level, { timeout: 20000 }).toBe(.03)
  const ramps = await levels()
  expect(ramps.find(event => event.level === .005)?.duration).toBeGreaterThan(.4)
  expect(ramps.at(-1)?.duration).toBeGreaterThan(.4)
  expect((await readStarts(page)).map(event => event.track)).toEqual(['ambience', 'reveal'])
  expect((await readAudio(page)).filter(event => event.event === 'stop' && event.track === 'ambience')).toEqual([])
})

test('раскрывает подарок при ошибке загрузки финальной записи', async ({ page }) => {
  await observeAudio(page)
  await page.clock.install()
  await page.route(/reveal(?:\.[\w-]+)?\.mp3(?:\?.*)?$/, route => route.abort())
  await page.goto('./')
  await restoreBells(page, true, 10)
  await page.getByRole('button', { name: /^Колокольчик 3\./ }).click()
  await page.getByRole('button', { name: 'Открыть подарок' }).click()
  await page.getByRole('button', { name: texts.finale.openCertificate }).click()
  await finishGiftSearch(page)
  expect((await readStarts(page)).filter(event => event.track === 'reveal')).toEqual([])
})

test('проигрывает эффекты только при соответствующих событиях', async ({ page }) => {
  await observeAudio(page)
  await page.goto('./')
  const restore = async (step: string) => {
    await page.evaluate(step => {
      localStorage.setItem('room27:progress:v1', JSON.stringify({ version: 4, step }))
    }, step)
    await page.reload()
  }
  const effects = async () => (await readStarts(page)).filter(event => event.track === 'effect')
  const hasEffect = (events: AudioEvent[], asset: string) => events.some(event => event.asset === asset)

  await restore('reception')
  await page.getByRole('button', { name: 'Терминал', exact: true }).click()
  expect(await effects()).toEqual([])
  const bell = page.getByRole('button', { name: 'Колокольчик на стойке' })
  await bell.click({ clickCount: 2 })
  await expect.poll(async () => (await effects()).length).toBe(1)
  expect(hasEffect(await effects(), 'desk-bell')).toBe(true)
  expect((await effects())[0].monitorAwake).toBe(true)
  await bell.click()
  expect(await effects()).toHaveLength(1)

  await restore('corridor')
  await page.getByRole('button', { name: 'Круглый замок' }).click()
  await page.getByRole('button', { name: /^Внешнее кольцо/ }).click()
  await expect.poll(async () => (await readAudio(page)).some(event => event.event === 'click')).toBe(true)

  await restore('room')
  await page.getByRole('button', { name: 'Красный холодильник' }).click()
  await expect.poll(async () => hasEffect(await effects(), 'door-open')).toBe(true)
  await page.getByRole('button', { name: 'Рыба', exact: true }).click()
  await expect.poll(async () => hasEffect(await effects(), 'door-close')).toBe(true)
  await expect.poll(async () => hasEffect(await effects(), 'cat-reject')).toBe(true)
  const rejection = (await effects()).find(event => event.asset === 'cat-reject')
  expect(rejection).toMatchObject({ pose: 'hungry', bubble: 'Ну… банально', trayOpen: false })
  await page.getByRole('button', { name: 'Красный холодильник' }).click()
  await page.getByRole('button', { name: 'Сырничек', exact: true }).click()
  await expect.poll(async () => hasEffect(await effects(), 'cat-purr')).toBe(true)
  const purr = (await effects()).find(event => event.asset === 'cat-purr')
  expect(purr).toMatchObject({ pose: 'pleased', bubble: 'Опа, сырничек!', trayOpen: false })
  expect((await effects()).filter(event => event.asset === 'cat-purr')).toHaveLength(1)

  await restore('safe')
  await page.getByRole('button', { name: 'Панель сейфа' }).click()
  const code = page.getByLabel('Код сейфа')
  await code.fill('2701')
  await code.press('Enter')
  await expect(page.getByText('Не открылся.', { exact: false })).toBeVisible()
  expect(await effects()).toEqual([])
  await code.fill('1207')
  await page.getByLabel('Код сейфа').press('Enter')
  await expect.poll(async () => hasEffect(await effects(), 'safe-unlock')).toBe(true)
  expect((await effects()).find(event => event.asset === 'safe-unlock')?.safeOpen).toBe(true)
})

test('разблокирует звук в нажатии, повторяет запуск и восстанавливается после возврата и перезагрузки', async ({ page, isMobile }) => {
  await observeAudio(page)
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { value: 'iPhone Telegram' })
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      const dataset = document.documentElement.dataset
      if (!dataset.primerRejected) {
        dataset.primerRejected = 'true'
        return Promise.reject(new DOMException('Media temporarily blocked', 'NotAllowedError'))
      }
      return play.call(this).then(() => { dataset.primerResumed = 'true' })
    }
    const resume = AudioContext.prototype.resume
    let firstContext: AudioContext | undefined
    AudioContext.prototype.resume = function () {
      if (!firstContext) {
        firstContext = this
        document.documentElement.dataset.resumeGesture = String(navigator.userActivation?.isActive)
        document.documentElement.dataset.resumeOnIntro = String(!!document.querySelector('.invitation'))
        return Promise.reject(new DOMException('Gesture required', 'NotAllowedError'))
      }
      document.documentElement.dataset.sameAudioContext = String(this === firstContext)
      document.documentElement.dataset.resumed = 'true'
      return resume.call(this)
    }
    const suspend = AudioContext.prototype.suspend
    AudioContext.prototype.suspend = function () {
      return suspend.call(this).then(() => { document.documentElement.dataset.suspended = 'true' })
    }
  })

  await page.goto('./')
  const start = page.getByRole('button', { name: texts.intro.start })
  if (isMobile) await start.tap()
  else await start.click()
  await expect(page.locator('html')).toHaveAttribute('data-resume-gesture', 'true')
  await expect(page.locator('html')).toHaveAttribute('data-resume-on-intro', 'true')
  const retry = page.getByRole('button', { name: texts.ui.soundRetry })
  await expect(retry).toBeVisible()
  expect(await readStarts(page)).toEqual([])
  await page.locator('.hud-brand').click()
  await expect.poll(async () => (await readStarts(page)).map(event => event.track)).toEqual(['ambience'])
  await expect(page.locator('html')).toHaveAttribute('data-same-audio-context', 'true')
  await expect(page.locator('html')).toHaveAttribute('data-primer-resumed', 'true')
  const musicLevels = async () => (await readAudio(page)).filter(event => event.event === 'music-ramp').map(event => event.level)
  expect(await musicLevels()).toEqual([.03])

  const visibility = (hidden: boolean) => page.evaluate(hidden => {
    Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
    delete document.documentElement.dataset.resumed
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
  await visibility(true)
  await expect(page.locator('html')).toHaveAttribute('data-suspended', 'true')
  await visibility(false)
  await expect(page.locator('html')).toHaveAttribute('data-resumed', 'true')
  await expect(page.locator('.hud .sound-button')).toHaveAttribute('data-audio', 'ready')
  expect((await readStarts(page)).map(event => event.track)).toEqual(['ambience'])
  expect(await musicLevels()).toEqual([.03])

  await page.reload()
  await expect(page.locator('[data-target=panel]')).toBeVisible()
  expect(await readStarts(page)).toEqual([])
  await retry.click()
  await retry.click()
  await expect.poll(async () => (await readStarts(page)).map(event => event.track)).toEqual(['ambience'])
  expect(await musicLevels()).toEqual([.03])

  await restoreBells(page)
  await retry.click()
  await retry.click()
  await expect.poll(async () => (await readStarts(page)).map(event => event.track)).toEqual(['ambience'])
  expect(await musicLevels()).toEqual([.005])
})

test('при отказе звука не начинает показ и сохраняет выбранную игру без звука', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('room27:progress:v1')) {
      localStorage.setItem('room27:progress:v1', JSON.stringify({ version: 4, step: 'bells' }))
    }
    Object.defineProperty(navigator, 'userAgent', { value: 'iPhone Telegram' })
    Object.defineProperty(AudioContext.prototype, 'state', { get: () => 'suspended' })
    AudioContext.prototype.resume = () => Promise.reject(new DOMException('Gesture required', 'NotAllowedError'))
    HTMLMediaElement.prototype.play = () => {
      document.documentElement.dataset.mediaGesture = String(navigator.userActivation?.isActive)
      return Promise.reject(new DOMException('Media blocked', 'NotAllowedError'))
    }
  })
  await page.goto('./?dev=1')
  const bells = page.locator('.bell-challenge')
  await page.getByRole('button', { name: texts.ui.show }).click()
  await expect(page.locator('html')).toHaveAttribute('data-media-gesture', 'true')
  await expect(bells).toHaveAttribute('data-phase', 'idle')
  await expect(bells.getByText(texts.ui.bellSoundBlocked)).toBeVisible()
  await expect(page.locator('.hud .sound-button')).toHaveAttribute('data-audio', 'retry')
  expect(await page.evaluate(() => localStorage.getItem('room27:audio-muted:v1'))).toBeNull()
  await expect(page.getByText('AudioContext', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: texts.ui.settings }).click()
  const diagnostics = page.locator('.audio-diagnostics').filter({ hasText: 'AudioContext' })
  await expect(diagnostics).toContainText('AudioContext.resume: NotAllowedError')
  await expect(diagnostics).toContainText('HTMLAudioElement.play: NotAllowedError')
  await page.getByRole('button', { name: texts.ui.close }).click()
  await page.getByRole('button', { name: texts.ui.bellWithoutSound }).click()
  await expect(bells).toHaveAttribute('data-phase', 'showing')
  await page.reload()
  await expect(page.locator('.hud .sound-button')).toHaveAttribute('data-audio', 'muted')
  await page.getByRole('button', { name: texts.ui.show }).click()
  await expect(bells).toHaveAttribute('data-phase', 'showing')
  expect(await page.locator('html').getAttribute('data-media-gesture')).toBeNull()
})

test('считает неподвижные аудиочасы с running ошибкой и позволяет пересоздать контекст', async ({ page }) => {
  await observeAudio(page)
  await page.addInitScript(() => {
    const time = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'currentTime')!.get!
    const state = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'state')!.get!
    const resume = AudioContext.prototype.resume
    let frozen: AudioContext | undefined
    Object.defineProperty(AudioContext.prototype, 'currentTime', {
      get() { return this === frozen ? 0 : time.call(this) },
    })
    Object.defineProperty(AudioContext.prototype, 'state', {
      get() { return this === frozen ? 'running' : state.call(this) },
    })
    AudioContext.prototype.resume = function () {
      if (!frozen) frozen = this
      return this === frozen ? Promise.resolve() : resume.call(this)
    }
  })
  await page.goto('./')
  await page.getByRole('button', { name: texts.intro.start }).click()
  const sound = page.locator('.hud .sound-button')
  await expect(sound).toHaveAttribute('data-audio', 'retry')
  expect(await readStarts(page)).toEqual([])
  await sound.click()
  await expect(sound).toHaveAttribute('data-audio', 'ready')
  await expect.poll(async () => (await readStarts(page)).map(event => event.track)).toEqual(['ambience'])
})
