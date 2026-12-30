import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { realpath, unlink, writeFile } from 'node:fs/promises'
import { isAbsolute, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

async function createInvite() {
  const args = process.argv.slice(2)
  const final = args.at(-1) === '--final'
  if (final) args.pop()
  const [directory, expiration, address = 'https://egereva.github.io/room-27/'] = args
  if (!directory || !expiration || args.length > 3) throw new Error('Invalid arguments')
  const outside = await realpath(directory)
  const repo = await realpath(fileURLToPath(new URL('../../', import.meta.url)))
  const relativePath = relative(repo, outside)
  if (!isAbsolute(relativePath) && relativePath !== '..' && !relativePath.startsWith(`..${sep}`)) {
    throw new Error('Use a directory outside the repository')
  }
  const expiresAt = Date.parse(expiration)
  if (!/(?:Z|[+-]\d\d:\d\d)$/.test(expiration) || !Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()) {
    throw new Error('Use a future ISO 8601 date with timezone')
  }
  const page = new URL(address)
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(page.hostname)
  if ((page.protocol !== 'https:' && !(local && page.protocol === 'http:'))
    || page.username || page.password || page.hash || page.search) throw new Error('Use an HTTPS or loopback URL without query or fragment')

  const id = randomUUID()
  const token = randomBytes(32).toString('base64url')
  const digest = createHash('sha256').update(token).digest('hex')
  page.searchParams.set('gift', '1')
  page.hash = `room27-gift=${token}`
  const linkFile = join(outside, 'gift-invitation.local')
  const sqlFile = join(outside, 'gift-invitation.sql.local')
  await writeFile(linkFile, `${page.href}\n`, { flag: 'wx', mode: 0o600 })
  try {
    const policy = final ? 'once' : 'per-playthrough'
    await writeFile(sqlFile, `INSERT INTO room27_gift_invites (id, token_sha256, expires_at, issue_policy) VALUES ('${id}', '${digest}', ${expiresAt}, '${policy}');\n`,
      { flag: 'wx', mode: 0o600 })
  } catch (error) {
    await unlink(linkFile)
    throw error
  }
  console.log(`Created gift-invitation.local and gift-invitation.sql.local for invitation ${id}.`)
}

try {
  await createInvite()
} catch {
  console.error('Use an existing private directory outside the repository without invitation files, a future ISO 8601 date with timezone, optionally an HTTPS or loopback URL, and --final as the last argument for one-time delivery.')
  process.exitCode = 1
}
