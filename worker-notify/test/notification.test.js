import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { convertV4MiniflareOptions, Miniflare, Response } from 'miniflare'

const migration = await readFile(new URL('../migrations/0001_room27_demo_notifications.sql', import.meta.url), 'utf8')
const scriptPath = fileURLToPath(new URL('../src/index.js', import.meta.url))
const modulesRoot = fileURLToPath(new URL('../../', import.meta.url))
const certificatePath = fileURLToPath(new URL('../../app/assets/demo-certificate.pdf', import.meta.url))
const origin = 'https://egereva.github.io'
const testChatId = '-123456'
const testBotToken = '123456:mock-only'
const confirmUrl = 'http://worker.test/v1/demo/confirm'

async function setup(t, { migrate = true, bindings = {}, outboundService } = {}) {
  const token = randomBytes(32).toString('base64url')
  const replies = []
  let unexpectedRequests = 0
  const worker = new Miniflare(convertV4MiniflareOptions({
    modulesRoot,
    modules: [{ type: 'ESModule', path: scriptPath }, { type: 'Data', path: certificatePath }],
    compatibilityDate: '2026-12-17',
    d1Databases: { DB: 'room27-notify-test' },
    bindings: {
      ALLOWED_ORIGIN: origin,
      ROOM27_TEST_TOKEN_SHA256: createHash('sha256').update(token).digest('hex'),
      TELEGRAM_BOT_TOKEN: testBotToken,
      TELEGRAM_CHAT_ID: testChatId,
      ...bindings,
    },
    outboundService: outboundService ?? (request => {
      const reply = replies.shift()
      if (request.method === 'POST' && request.url === `https://api.telegram.org/bot${testBotToken}/sendMessage` && reply) {
        return reply(request)
      }
      unexpectedRequests++
      return Response.json({ ok: false }, { status: 500 })
    }),
  }))
  t.after(async () => {
    await worker.dispose()
    assert.equal(unexpectedRequests, 0)
    assert.equal(replies.length, 0)
  })
  const db = await worker.getD1Database('DB')
  const applyMigration = () => db.batch(migration.split(';').map(statement => statement.trim())
    .filter(Boolean).map(statement => db.prepare(statement)))
  if (migrate) await applyMigration()
  const post = (playthroughId, init = {}) => worker.dispatchFetch(init.url ?? confirmUrl, {
    method: 'POST',
    headers: {
      Origin: origin,
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...init.headers,
    },
    body: init.body ?? JSON.stringify({ playthroughId }),
  })
  const telegram = reply => replies.push(reply)
  const notification = playthroughId => db.prepare('SELECT * FROM room27_demo_notifications WHERE playthrough_id = ?')
    .bind(playthroughId).first()
  return { worker, db, applyMigration, post, telegram, notification }
}

async function status(response, code, bodyStatus, delivery) {
  assert.equal(response.status, code)
  assert.deepEqual(await response.json(), delivery ? { status: bodyStatus, delivery } : { status: bodyStatus })
}

test('миграция сохраняет существующие таблицы и данные при повторном применении', async t => {
  const { db, applyMigration, notification } = await setup(t, { migrate: false })
  await db.prepare('CREATE TABLE existing_data (value TEXT NOT NULL)').run()
  await db.prepare("INSERT INTO existing_data VALUES ('keep')").run()
  await applyMigration()
  const id = randomUUID()
  await db.prepare("INSERT INTO room27_demo_notifications VALUES (?, 1, 'sending', NULL, NULL, NULL)").bind(id).run()
  await applyMigration()
  assert.equal(await db.prepare('SELECT value FROM existing_data').first('value'), 'keep')
  assert.equal((await notification(id)).status, 'sending')
})

test('фиксированный текст, московское время, один Telegram-запрос при параллельных повторах и новый проход', async t => {
  const { post, telegram, notification } = await setup(t)
  const requests = []
  telegram(async request => {
    requests.push(await request.json())
    await delay(120)
    return Response.json({ ok: true, result: { message_id: 47 } })
  })
  const id = randomUUID()
  const responses = await Promise.all([post(id), post(id), post(id)])
  assert.deepEqual(responses.map(response => response.status), [200, 200, 200])
  assert.deepEqual((await Promise.all(responses.map(response => response.json()))).map(body => body.status).sort(),
    ['duplicate', 'duplicate', 'sent'])
  await status(await post(id), 200, 'duplicate', 'sent')
  const row = await notification(id)
  assert.equal(row.status, 'sent')
  assert.equal(row.telegram_message_id, 47)
  assert.ok(row.finished_at >= row.confirmed_at)
  assert.equal(requests.length, 1)
  assert.equal(requests[0].chat_id, testChatId)
  const time = new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Moscow', dateStyle: 'short', timeStyle: 'medium', hourCycle: 'h23',
  }).format(row.confirmed_at)
  assert.equal(requests[0].text, `🧪 ROOM 27 — TEST\n\n🎁 Получение демосертификата подтверждено.\nТестовое прохождение завершено.\n\n${time} (Москва)`)

  telegram(() => Response.json({ ok: true, result: { message_id: 48 } }))
  const newId = randomUUID()
  await status(await post(newId), 200, 'sent')
  assert.equal((await notification(newId)).telegram_message_id, 48)
})

test('CORS ограничен origin игры, токен проверяется независимо', async t => {
  const { worker, db, post } = await setup(t)
  const preflight = await worker.dispatchFetch(confirmUrl, {
    method: 'OPTIONS',
    headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' },
  })
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), origin)
  assert.equal(preflight.headers.get('Access-Control-Allow-Headers'), 'Authorization, Content-Type')

  for (const badOrigin of ['', 'https://other.invalid']) {
    const disallowed = await post(randomUUID(), { headers: { Origin: badOrigin } })
    assert.equal(disallowed.headers.get('Access-Control-Allow-Origin'), null)
    await status(disallowed, 403, 'origin_forbidden')
  }
  for (const authorization of ['', `Bearer ${randomBytes(32).toString('base64url')}`, 'Bearer malformed']) {
    await status(await post(randomUUID(), { headers: { Authorization: authorization } }), 401, 'unauthorized')
  }
  const forbiddenPreflight = await worker.dispatchFetch(confirmUrl, {
    method: 'OPTIONS',
    headers: { Origin: 'https://other.invalid', 'Access-Control-Request-Method': 'POST' },
  })
  assert.equal(forbiddenPreflight.status, 403)
  assert.equal(forbiddenPreflight.headers.get('Access-Control-Allow-Origin'), null)
  assert.equal(await db.prepare('SELECT count(*) AS total FROM room27_demo_rate_limit').first('total'), 0)
  assert.equal(await db.prepare('SELECT count(*) AS total FROM room27_demo_notifications').first('total'), 0)
})

test('выдаёт только встроенный демо-PDF с заголовками вложения', async t => {
  const { worker } = await setup(t, { migrate: false })
  const url = 'http://worker.test/v1/demo/certificate'
  const original = await readFile(certificatePath)
  for (const method of ['GET', 'HEAD']) {
    const response = await worker.dispatchFetch(url, { method })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Content-Type'), 'application/pdf')
    assert.equal(response.headers.get('Content-Disposition'), 'attachment; filename="ROOM27-DEMO.pdf"')
    assert.equal(Number(response.headers.get('Content-Length')), original.length)
    const received = Buffer.from(await response.arrayBuffer())
    assert.ok(method === 'GET' ? received.equals(original) : received.length === 0)
  }
  await status(await worker.dispatchFetch(`${url}?url=https://other.invalid/file.pdf`), 404, 'not_found')
  await status(await worker.dispatchFetch(url, { method: 'POST' }), 405, 'method_not_allowed')
})

test('QA открывается только с проверенным тестовым токеном и не создаёт уведомление', async t => {
  const { db, post } = await setup(t)
  const url = 'http://worker.test/v1/demo/access'
  await status(await post(undefined, { url, headers: { Authorization: '' } }), 401, 'unauthorized')
  const authorized = await post(undefined, { url })
  assert.equal(authorized.status, 204)
  assert.equal(authorized.headers.get('Access-Control-Allow-Origin'), origin)
  assert.equal(await db.prepare('SELECT count(*) AS total FROM room27_demo_notifications').first('total'), 0)
})

test('принимается только ограниченный JSON с UUID v4', async t => {
  const { db, post } = await setup(t)
  const id = randomUUID()
  await status(await post('wrong'), 400, 'invalid_confirmation')
  await status(await post(id, { body: '[' }), 400, 'invalid_confirmation')
  await status(await post(id, { body: JSON.stringify({ playthroughId: id, text: 'extra' }) }), 400, 'invalid_confirmation')
  await status(await post(id, { headers: { 'Content-Type': 'text/plain' } }), 415, 'invalid_content_type')
  await status(await post(id, { body: ' '.repeat(513) }), 413, 'body_too_large')
  assert.equal(await db.prepare('SELECT count(*) AS total FROM room27_demo_notifications').first('total'), 0)
})

test('D1 ограничивает параллельные запросы и начинает новый счётчик в следующем окне', async t => {
  const { db, post } = await setup(t)
  const remaining = 60_000 - Date.now() % 60_000
  if (remaining < 1000) await delay(remaining + 10)
  const minute = Math.floor(Date.now() / 60_000)
  await db.prepare('INSERT INTO room27_demo_rate_limit VALUES (1, ?, 6)').bind(minute - 1).run()
  const responses = await Promise.all(Array.from({ length: 8 }, () => post('invalid')))
  assert.equal(responses.filter(response => response.status === 400).length, 6)
  const limited = responses.filter(response => response.status === 429)
  assert.equal(limited.length, 2)
  for (const response of limited) {
    const seconds = Number(response.headers.get('Retry-After'))
    assert.ok(seconds >= 1 && seconds <= 60)
    await status(response, 429, 'rate_limited')
  }
  assert.equal(await db.prepare('SELECT requests FROM room27_demo_rate_limit').first('requests'), 6)
})

test('при разрыве связи с Telegram запрос не отправляется повторно', async t => {
  let outbound = 0
  const { post, notification } = await setup(t, { outboundService: { node: (_request, response) => {
    outbound++
    response.destroy()
  } } })
  const id = randomUUID()
  await status(await post(id), 502, 'uncertain')
  assert.equal((await notification(id)).status, 'uncertain')
  await status(await post(id), 200, 'duplicate', 'uncertain')
  assert.equal(outbound, 1)
})

test('ответ Telegram 5xx или перенаправление оставляют неопределённый результат', async t => {
  const { post, telegram, notification } = await setup(t)
  telegram(() => Response.json({ ok: false, error_code: 503 }, { status: 503 }))
  telegram(() => Response.redirect('https://unexpected.invalid', 302))
  for (const id of [randomUUID(), randomUUID()]) {
    await status(await post(id), 502, 'uncertain')
    assert.equal((await notification(id)).status, 'uncertain')
    await status(await post(id), 200, 'duplicate', 'uncertain')
  }
})

test('явный отказ Telegram и незавершённая резервация сохраняются в D1', async t => {
  const { db, post, telegram, notification } = await setup(t)
  telegram(() => Response.json({ ok: false, error_code: 429, description: 'private upstream response' }, { status: 429 }))
  const id = randomUUID()
  await status(await post(id), 502, 'rejected')
  assert.equal((await notification(id)).telegram_error_code, 429)
  await status(await post(id), 200, 'duplicate', 'rejected')

  const pendingId = randomUUID()
  await db.prepare("INSERT INTO room27_demo_notifications VALUES (?, 1, 'sending', NULL, NULL, NULL)").bind(pendingId).run()
  await status(await post(pendingId), 200, 'duplicate', 'sending')
  assert.equal((await notification(pendingId)).status, 'sending')
})

test('при недоступной D1 запрос завершается контролируемой ошибкой', async t => {
  const { post } = await setup(t, { migrate: false })
  await status(await post(randomUUID()), 503, 'unavailable')
})
