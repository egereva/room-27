export interface GiftService {
  isClaimed(): Promise<boolean>
  verify(code: string): Promise<boolean>
  confirm(): Promise<void>
  reset(): void
}

export const demoClaimKey = 'room27:demo-claimed:v1'
export const demoCode = '28041987'
export const demoCertificateName = 'ROOM27-DEMO.pdf'

export function demoCertificateStage(downloadStarted: boolean, confirmed: boolean) {
  if (!downloadStarted) return 'available'
  return confirmed ? 'complete' : 'pending'
}

export async function prepareDemoCertificate(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal, redirect: 'error' })
  if (!response.ok) throw new Error(`Certificate request failed: ${response.status}`)
  return fileFromPdf(await response.blob(), demoCertificateName)
}

export async function fileFromPdf(blob: Blob, name: string) {
  if (await blob.slice(0, 5).text() !== '%PDF-') throw new Error('Invalid certificate PDF')
  return new File([blob], name, { type: 'application/pdf' })
}

function demoGiftService(storage: () => Storage, key: string): GiftService {
  let claimInMemory: boolean | undefined
  return {
    async isClaimed() {
      if (claimInMemory !== undefined) return claimInMemory
      try {
        return storage().getItem(key) === '1'
      } catch {
        return false
      }
    },
    async verify(code) {
      return code.replace(/[.\s]/g, '') === demoCode
    },
    async confirm() {
      try {
        storage().setItem(key, '1')
        claimInMemory = undefined
      } catch {
        claimInMemory = true
      }
    },
    reset() {
      try {
        storage().removeItem(key)
        claimInMemory = undefined
      } catch {
        claimInMemory = false
      }
    },
  }
}

export const giftService = demoGiftService(() => localStorage, demoClaimKey)
export const qaGiftService = demoGiftService(() => sessionStorage, 'room27:qa-demo-claimed:v1')
