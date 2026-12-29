import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { Locator, Page } from '@playwright/test'

export const demoAttachment = (scope: Page | Locator) => scope.getByRole('link', { name: /^(Хватаю!|Скачать PDF)$/ })

export async function serveDemoAttachment(page: Page) {
  const body = await readFile(new URL('../app/assets/demo-certificate.pdf', import.meta.url))
  const headers = {
    'Content-Type': 'application/pdf',
    'Content-Disposition': 'attachment; filename="ROOM27-DEMO.pdf"',
    'Content-Length': String(body.length),
  }
  if (page.context().browser()?.browserType().name() === 'chromium') {
    await page.route('**/v1/demo/certificate', route => route.fulfill({ status: 200, headers, body }))
    return
  }
  // WebKit needs a real attachment response to raise its download event.
  const server = createServer((request, response) => {
    if (request.url !== '/v1/demo/certificate') {
      response.writeHead(404).end()
      return
    }
    response.writeHead(200, headers).end(body)
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing local attachment server address')
  const endpoint = `http://127.0.0.1:${address.port}/v1/demo/confirm`
  server.unref()
  page.once('close', () => server.close())
  await page.route(url => url.pathname === '/room-27/' || url.pathname === '/', async route => {
    if (!route.request().isNavigationRequest()) return route.continue()
    const response = await route.fetch()
    const entry = await response.text()
    const html = entry.replace(/(\broom27NotifyUrl["']?:\s*)["'][^"']+["']/, `$1${JSON.stringify(endpoint)}`)
    if (html === entry) throw new Error('Notification endpoint missing from the test page')
    const headers = response.headers()
    delete headers['content-encoding']
    delete headers['content-length']
    delete headers['transfer-encoding']
    return route.fulfill({ status: response.status(), headers, body: html })
  })
}
