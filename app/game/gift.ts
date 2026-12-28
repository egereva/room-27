export interface GiftService {
  readonly mode: 'demo' | 'private'
  isClaimed(): Promise<boolean>
  verify(code: string): Promise<boolean>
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
