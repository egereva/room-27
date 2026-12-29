import { createHash, randomBytes } from 'node:crypto'
import { unlink, writeFile } from 'node:fs/promises'

const linkFile = new URL('../test-link.local', import.meta.url)
const digestFile = new URL('../.env.test-secrets', import.meta.url)

async function createLink() {
  const page = new URL(process.argv[2] ?? 'https://egereva.github.io/room-27/')
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(page.hostname)
  if ((page.protocol !== 'https:' && !(local && page.protocol === 'http:'))
    || page.username || page.password || page.hash) throw new Error('Invalid page URL')

  const token = randomBytes(32).toString('base64url')
  const digest = createHash('sha256').update(token).digest('hex')
  page.hash = `room27-test=${token}`
  await writeFile(linkFile, `${page.href}\n`, { flag: 'wx', mode: 0o600 })
  try {
    await writeFile(digestFile, `ROOM27_TEST_TOKEN_SHA256=${digest}\n`, { flag: 'wx', mode: 0o600 })
  } catch (error) {
    await unlink(linkFile)
    throw error
  }
}

try {
  await createLink()
  console.log('Created test-link.local and .env.test-secrets.')
} catch {
  console.error('Use a valid HTTPS or loopback URL and a directory without existing test-link.local or .env.test-secrets files.')
  process.exitCode = 1
}
