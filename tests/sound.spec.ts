import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { texts } from '../app/data/texts'

type AudioEvent = {
  event: 'start' | 'stop' | 'blackout' | 'tone' | 'click'
  track?: 'ambience' | 'reveal' | 'effect'
  time: number
  offset?: number
  loopEnd?: number
  seam?: number
  hz?: number
  duration?: number
  pose?: string
  bubble?: string
  trayOpen?: boolean
  monitorAwake?: boolean
  safeOpen?: boolean
}

declare global {
  interface Window { room27AudioEvents: AudioEvent[] }
}

async function observeAudio(page: Page) {
  await page.addInitScript(() => {
    window.room27AudioEvents = []
    const tracks = new WeakMap<AudioBufferSourceNode, 'ambience' | 'reveal' | 'effect'>()
    const originalStart = AudioBufferSourceNode.prototype.start
    const originalStop = AudioBufferSourceNode.prototype.stop
    const toneStart = OscillatorNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer?.length === 1) return originalStart.apply(this, args)
      const track = this.loop ? 'ambience' : (this.buffer?.duration ?? 0) < 4 ? 'effect' : 'reveal'
      tracks.set(this, track)
      const data = this.buffer?.getChannelData(0)
      const edge = this.buffer ? Math.round(this.loopEnd * this.buffer.sampleRate) : 0
      const seam = track === 'ambience' && data ? Math.abs(data[0] - data[edge - 1]) : undefined
      originalStart.apply(this, args)
      window.room27AudioEvents.push({ event: 'start', track, time: performance.now(), offset: args[1] ?? 0, loopEnd: this.loopEnd, seam, duration: this.buffer?.duration, pose: document.querySelector<HTMLElement>('[data-scene=room] .scene-cat')?.dataset.pose, bubble: [...document.querySelectorAll('.cat-bubble')].at(-1)?.textContent ?? undefined, trayOpen: !!document.querySelector('.tray-dialog[open]'), monitorAwake: !!document.querySelector('.terminal-signal'), safeOpen: !!document.querySelector('.safe-dialog[open]') })
    }
    AudioBufferSourceNode.prototype.stop = function (...args) {
      originalStop.apply(this, args)
      window.room27AudioEvents.push({ event: 'stop', track: tracks.get(this), time: performance.now() })
    }
    OscillatorNode.prototype.start = function (...args) {
      toneStart.apply(this, args)
      if (this.frequency.value < 650) window.room27AudioEvents.push({ event: 'tone', time: performance.now(), hz: this.frequency.value })
      if (this.type === 'triangle') window.room27AudioEvents.push({ event: 'click', time: performance.now() })
    }
    document.addEventListener('animationstart', event => {
      if (event.animationName === 'reveal-blackout') window.room27AudioEvents.push({ event: 'blackout', time: performance.now() })
    })
  })
}

const readAudio = (page: Page) => page.evaluate(() => window.room27AudioEvents)
const readStarts = async (page: Page) => (await readAudio(page)).filter(event => event.event === 'start')

async function restoreBells(page: Page, heardPhrase = false, bellCount = 0) {
  await page.evaluate(({ heardPhrase, bellCount }) => {
    localStorage.setItem('room27:progress:v1', JSON.stringify({ version: 4, step: 'bells', heardPhrase, bellCount }))
  }, { heardPhrase, bellCount })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Ну что ещё?!' })).toBeVisible()
}

test('проигрывает четыре высоты и ритм партитуры, синхронизирует финал после доверенного жеста', async ({ page }) => {
  await observeAudio(page)
  await page.goto('./')
  await page.evaluate(() => localStorage.setItem('room27:sound:v1', '0'))
  await expect(page.getByRole('button', { name: 'Звук', exact: true })).toHaveCount(0)
  expect(await readStarts(page)).toEqual([])
  await page.getByRole('button', { name: 'Погнали!' }).click()
  await expect.poll(async () => (await readStarts(page)).length).toBe(1)
  const [ambience] = await readStarts(page)
  expect(ambience.track).toBe('ambience')
  expect(ambience.loopEnd).toBeCloseTo(23.82, 2)
  expect(ambience.seam).toBeLessThan(0.01)
  await restoreBells(page)
  expect(await readAudio(page)).toEqual([])
  await page.getByRole('button', { name: 'Показать мелодию' }).click()
  await expect(page.getByRole('button', { name: 'Показать ещё раз' })).toBeEnabled({ timeout: 8000 })
  const notes = (await readAudio(page)).filter(event => event.event === 'tone')
  expect(notes.map(note => Math.round(note.hz!))).toEqual([523, 523, 523, 523, 523, 523, 523, 622, 415, 466, 523])
  for (const [index, beats] of [.5, .5, 1, .5, .5, 1, .5, .5, .75, .25].entries()) {
    expect(Math.abs(notes[index + 1].time - notes[index].time - beats * 640)).toBeLessThan(115)
  }
  expect(await readStarts(page)).toEqual([])
  for (const id of [3, 3, 3, 3, 3, 3, 3, 4, 1, 2, 3]) {
    await page.getByRole('button', { name: new RegExp(`^Колокольчик ${id}\\.`) }).click()
  }
  await expect(page.getByRole('button', { name: 'Открыть подарок' })).toBeEnabled()
  const events = await readAudio(page)
  const starts = events.filter(event => event.event === 'start')
  expect(starts.map(event => event.track)).toEqual(['reveal'])
  const [strike] = starts
  const [release] = events.filter(event => event.event === 'blackout')
  expect(Math.abs(strike.time + (.65 - (strike.offset ?? 0)) * 1000 - release.time)).toBeLessThan(115)

  await page.getByRole('button', { name: 'Открыть подарок' }).click()
  await page.reload()
  await expect(page.getByRole('heading', { name: texts.finale.title })).toBeVisible()
  expect(await readStarts(page)).toEqual([])
})

test('раскрывает подарок при ошибке загрузки финальной записи', async ({ page }) => {
  await observeAudio(page)
  await page.route(/reveal(?:\.[\w-]+)?\.mp3(?:\?.*)?$/, route => route.abort())
  await page.goto('./')
  await restoreBells(page, true, 10)
  await page.getByRole('button', { name: /^Колокольчик 3\./ }).click()
  await page.getByRole('button', { name: 'Открыть подарок' }).click()
  await page.getByRole('button', { name: texts.finale.openCertificate }).click()
  await expect(page.getByRole('link', { name: 'Хватаю!' })).toBeEnabled()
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
  const hasDuration = (events: AudioEvent[], duration: number) => events.some(event => Math.abs((event.duration ?? 0) - duration) < .015)

  await restore('reception')
  await page.getByRole('button', { name: 'Терминал', exact: true }).click()
  expect(await effects()).toEqual([])
  const bell = page.getByRole('button', { name: 'Колокольчик на стойке' })
  await bell.click({ clickCount: 2 })
  await expect.poll(async () => (await effects()).length).toBe(1)
  expect(hasDuration(await effects(), 1.6)).toBe(true)
  expect((await effects())[0].monitorAwake).toBe(true)
  await bell.click()
  expect(await effects()).toHaveLength(1)

  await restore('corridor')
  await page.getByRole('button', { name: 'Круглый замок' }).click()
  await page.getByRole('button', { name: /^Внешнее кольцо/ }).click()
  await expect.poll(async () => (await readAudio(page)).some(event => event.event === 'click')).toBe(true)

  await restore('room')
  await page.getByRole('button', { name: 'Красный холодильник' }).click()
  await expect.poll(async () => hasDuration(await effects(), 1.57)).toBe(true)
  await page.getByRole('button', { name: 'Рыба', exact: true }).click()
  await expect.poll(async () => hasDuration(await effects(), 1.4)).toBe(true)
  await expect.poll(async () => hasDuration(await effects(), 1.36)).toBe(true)
  const rejection = (await effects()).find(event => hasDuration([event], 1.36))
  expect(rejection).toMatchObject({ pose: 'hungry', bubble: 'Ну… банально', trayOpen: false })
  await page.getByRole('button', { name: 'Красный холодильник' }).click()
  await page.getByRole('button', { name: 'Сырничек', exact: true }).click()
  await expect.poll(async () => hasDuration(await effects(), 2.71)).toBe(true)
  const purr = (await effects()).find(event => hasDuration([event], 2.71))
  expect(purr).toMatchObject({ pose: 'pleased', bubble: 'Опа, сырничек!', trayOpen: false })
  expect((await effects()).filter(event => hasDuration([event], 2.71))).toHaveLength(1)

  await restore('safe')
  await page.getByRole('button', { name: 'Панель сейфа' }).click()
  const code = page.getByLabel('Код сейфа')
  await code.fill('2701')
  await code.press('Enter')
  await expect(page.getByText('Не открылся.', { exact: false })).toBeVisible()
  expect(await effects()).toEqual([])
  await code.fill('1207')
  await page.getByLabel('Код сейфа').press('Enter')
  await expect.poll(async () => hasDuration(await effects(), 1.75)).toBe(true)
  expect((await effects()).find(event => hasDuration([event], 1.75))?.safeOpen).toBe(true)
})

test('разблокирует звук в нажатии, повторяет запуск и восстанавливается после возврата и перезагрузки', async ({ page, isMobile }) => {
  await observeAudio(page)
  await page.addInitScript(() => {
    const state = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'state')!.get!
    const resume = AudioContext.prototype.resume
    let blockedContext: AudioContext | undefined
    Object.defineProperty(AudioContext.prototype, 'state', {
      get() {
        return !blockedContext || this === blockedContext ? 'suspended' : state.call(this)
      },
    })
    AudioContext.prototype.resume = function () {
      if (!blockedContext) {
        blockedContext = this
        document.documentElement.dataset.resumeGesture = String(navigator.userActivation?.isActive)
        document.documentElement.dataset.resumeOnIntro = String(!!document.querySelector('.invitation'))
      }
      if (this === blockedContext) return Promise.reject(new DOMException('Gesture required', 'NotAllowedError'))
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
  if (isMobile) await retry.tap()
  else await retry.click()
  await expect.poll(async () => (await readStarts(page)).map(event => event.track)).toEqual(['ambience'])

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

  await page.reload()
  await expect(page.locator('[data-target=panel]')).toBeVisible()
  expect(await readStarts(page)).toEqual([])
  await retry.click()
  await retry.click()
  await expect.poll(async () => (await readStarts(page)).map(event => event.track)).toEqual(['ambience'])
})
