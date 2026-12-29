export interface GiftService {
  readonly mode: 'demo' | 'private'
  isClaimed(): Promise<boolean>
  verify(code: string): Promise<boolean>
  confirm(): Promise<void>
}

export const demoClaimKey = 'room27:demo-claimed:v1'
export const demoCode = '01012000'
export const demoCertificateName = 'ROOM27-DEMO.pdf'
let claimInMemory: boolean | undefined

export function demoCertificateStage(downloadStarted: boolean, confirmed: boolean) {
  if (!downloadStarted) return 'available'
  return confirmed ? 'complete' : 'pending'
}

export async function prepareDemoCertificate(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal, redirect: 'error' })
  if (!response.ok) throw new Error(`Certificate request failed: ${response.status}`)
  const file = await response.blob()
  if (await file.slice(0, 5).text() !== '%PDF-') throw new Error('Invalid certificate PDF')
  return new File([file], demoCertificateName, { type: 'application/pdf' })
}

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
