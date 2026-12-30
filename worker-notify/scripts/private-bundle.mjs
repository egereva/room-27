import { execFileSync } from 'node:child_process'
import { copyFile, mkdir, mkdtemp, readFile, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = await realpath(fileURLToPath(new URL('../../', import.meta.url)))
const worker = join(repo, 'worker-notify')
const wrangler = join(worker, 'node_modules', 'wrangler', 'bin', 'wrangler.js')
const stagePrefix = 'room27-private-worker-'
const sizeLimit = 64 * 1024 * 1024
const originals = [
  { variable: 'ROOM27_PRIVATE_PDF', name: 'private-certificate.pdf', header: Buffer.from('%PDF-') },
  { variable: 'ROOM27_PRIVATE_PREVIEW', name: 'private-preview.png', header: Buffer.from('89504e470d0a1a0a', 'hex') },
]

class BuildError extends Error {}

function isWithin(directory, path) {
  const difference = relative(directory, path)
  return !isAbsolute(difference) && difference !== '..' && !difference.startsWith(`..${sep}`)
}

async function material({ variable, header }) {
  const path = await realpath(process.env[variable] ?? '').catch(() => undefined)
  if (!path || isWithin(repo, path)) throw new BuildError(`${variable} must point to a file outside the repository.`)
  const info = await stat(path)
  if (!info.isFile() || info.size > sizeLimit) throw new BuildError(`Invalid file for ${variable}.`)
  const contents = await readFile(path)
  if (!contents.subarray(0, header.length).equals(header)) throw new BuildError(`Unexpected file format for ${variable}.`)
  return contents
}

function runWrangler(cwd, args) {
  try {
    return execFileSync(process.execPath, [wrangler, 'deploy', ...args], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, FORCE_COLOR: '0', WRANGLER_SEND_METRICS: 'false', WRANGLER_WRITE_LOGS: 'false' },
    })
  } catch {
    throw new BuildError('Wrangler failed. Check local Wrangler installation, configuration and Cloudflare access.')
  }
}

async function buildPrivate(deploy) {
  if (process.env.CI || process.env.GITHUB_ACTIONS) throw new BuildError('Private bundles are built on a local workstation.')
  const temp = await realpath(tmpdir())
  if (isWithin(repo, temp)) throw new BuildError('The temporary directory must be outside the repository.')
  const files = await Promise.all(originals.map(material))
  const stage = await mkdtemp(join(temp, stagePrefix))
  try {
    const stagedWorker = join(stage, 'worker-notify')
    const src = join(stagedWorker, 'src')
    const publicAssets = join(stage, 'app', 'assets')
    await Promise.all([mkdir(src, { recursive: true }), mkdir(publicAssets, { recursive: true })])
    await Promise.all([
      copyFile(join(worker, 'wrangler.toml'), join(stagedWorker, 'wrangler.toml')),
      copyFile(join(worker, 'src', 'index.js'), join(src, 'index.js')),
      copyFile(join(repo, 'app', 'assets', 'demo-certificate.pdf'), join(publicAssets, 'demo-certificate.pdf')),
      ...originals.map(({ name }, index) => writeFile(join(src, name), files[index], { mode: 0o600 })),
      writeFile(join(src, 'private-materials.js'), [
        "import certificate from './private-certificate.pdf'",
        "import preview from './private-preview.png'",
        'export default { certificate, preview }',
      ].join('\n')),
    ])
    const bundle = join(stage, 'bundle')
    const output = runWrangler(stagedWorker, ['--dry-run', '--outdir', bundle])
    const sizes = /^Total Upload: (\d+(?:\.\d+)?) KiB \/ gzip: (\d+(?:\.\d+)?) KiB\s*$/m.exec(output)
    if (!sizes) throw new BuildError('Wrangler did not report the bundle size.')
    const emitted = await readdir(bundle)
    for (const [index, { name }] of originals.entries()) {
      const matches = emitted.filter(file => file === name || file.endsWith(`-${name}`))
      if (matches.length !== 1 || !(await readFile(join(bundle, matches[0]))).equals(files[index])) {
        throw new BuildError('The dry-run bundle did not contain both original modules byte for byte.')
      }
    }
    const modules = emitted.filter(file => file !== 'README.md' && !file.endsWith('.map'))
    const sizesOnDisk = await Promise.all(modules.map(file => stat(join(bundle, file))))
    const totalBytes = sizesOnDisk.reduce((total, file) => total + file.size, 0)
    if ((totalBytes / 1024).toFixed(2) !== sizes[1]) {
      throw new BuildError('The files emitted by Wrangler do not match its uncompressed size report.')
    }
    console.log(`Total Upload: ${sizes[1]} KiB / gzip: ${sizes[2]} KiB (both private modules verified)`)
    console.log(`Uncompressed module bytes: ${totalBytes}`)
    if (totalBytes > sizeLimit) throw new BuildError('The bundle exceeds the 64 MiB uncompressed Worker limit.')
    if (deploy) {
      const result = runWrangler(stagedWorker, ['--tag', 'room27-private-gift'])
      const version = /^Current Version ID: ([0-9a-f-]{36})\s*$/m.exec(result)?.[1]
      if (!version) throw new BuildError('Check the active deployment in Cloudflare. Wrangler did not report a version ID.')
      console.log(`Cloudflare version room27-private-gift: ${version}`)
    }
  } finally {
    const resolved = await realpath(stage)
    if (dirname(resolved) !== temp || !basename(resolved).startsWith(stagePrefix)) {
      throw new BuildError('Unexpected temporary staging path. Inspect the private temporary directory.')
    }
    await rm(resolved, { recursive: true, force: true, maxRetries: 3 })
  }
}

try {
  const args = process.argv.slice(2)
  if (args.length > 1 || (args.length === 1 && args[0] !== '--deploy')) throw new BuildError('Unexpected build arguments.')
  await buildPrivate(args[0] === '--deploy')
} catch (error) {
  console.error(error instanceof BuildError ? error.message : 'Private Worker build failed while accessing local files.')
  process.exitCode = 1
}
