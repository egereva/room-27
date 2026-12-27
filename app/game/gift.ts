export interface GiftService {
  readonly mode: 'demo' | 'private'
  isClaimed(): Promise<boolean>
  verify(code: string): Promise<boolean>
  download(): Promise<void>
  confirm(): Promise<void>
}

export const demoClaimKey = 'room27:demo-claimed:v1'
export const demoCode = '01012000'
let claimInMemory: boolean | undefined

async function isClaimed() {
  if (claimInMemory !== undefined) return claimInMemory
  try {
    return localStorage.getItem(demoClaimKey) === '1'
  } catch {
    return false
  }
}

export const giftService: GiftService = {
  mode: 'demo',
  isClaimed,
  async verify(code) {
    return code.replace(/[.\s]/g, '') === demoCode
  },
  async download() {
    if (await isClaimed()) return

    const { demoDocument } = await import('./gift-document')
    if (await isClaimed()) return

    const url = URL.createObjectURL(new Blob([demoDocument], { type: 'text/html;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'ROOM27-DEMO.html'
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  },
  async confirm() {
    try {
      localStorage.setItem(demoClaimKey, '1')
      claimInMemory = undefined
    } catch {
      claimInMemory = true
    }
  },
}

export function resetDemoClaim() {
  try {
    localStorage.removeItem(demoClaimKey)
    claimInMemory = undefined
  } catch {
    claimInMemory = false
  }
}
