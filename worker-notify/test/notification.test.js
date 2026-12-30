import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { convertV4MiniflareOptions, Miniflare, Response } from 'miniflare'

const migration = await readFile(new URL('../migrations/0001_room27_demo_notifications.sql', import.meta.url), 'utf8')
const giftMigration = await readFile(new URL('../migrations/0002_room27_private_gift.sql', import.meta.url), 'utf8')
const policyMigration = await readFile(new URL('../migrations/0003_room27_invite_policy.sql', import.meta.url), 'utf8')
const scriptPath = fileURLToPath(new URL('../src/index.js', import.meta.url))
const materialsPath = fileURLToPath(new URL('../src/private-materials.js', import.meta.url))
const modulesRoot = fileURLToPath(new URL('../../', import.meta.url))
const certificatePath = fileURLToPath(new URL('../../app/assets/demo-certificate.pdf', import.meta.url))
const origin = 'https://egereva.github.io'
const testChatId = '-123456'
const testBotToken = '123456:mock-only'
const confirmUrl = 'http://worker.test/v1/demo/confirm'

async function setup(t, { migrate = true, bindings = {}, outboundService, materials } = {}) {
  const token = randomBytes(32).toString('base64url')
  const replies = []
  let unexpectedRequests = 0
  const worker = new Miniflare(convertV4MiniflareOptions({
    modulesRoot,
    modules: [
      { type: 'ESModule', path: scriptPath },
      { type: 'Data', path: certificatePath },
      ...(materials ?? [{ type: 'ESModule', path: materialsPath }]),
    ],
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
  const applyMigration = (sql = migration) => db.batch(sql.split(';').map(statement => statement.trim())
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

const digest = value => createHash('sha256').update(value).digest('hex')

async function setupGift(t, { policy = 'per-playthrough', includeMaterials = true } = {}) {
  const pdf = Buffer.from('%PDF-1.6\nroom27 disposable test document')
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0uQAAAAASUVORK5CYII=', 'base64')
  const materials = includeMaterials ? [
    { type: 'ESModule', path: materialsPath, contents: `
      import certificate from './private-certificate.pdf'
      import preview from './private-preview.png'
      export default { certificate, preview }
    ` },
    { type: 'Data', path: fileURLToPath(new URL('../src/private-certificate.pdf', import.meta.url)), contents: pdf },
    { type: 'Data', path: fileURLToPath(new URL('../src/private-preview.png', import.meta.url)), contents: png },
  ] : undefined
  const fixture = await setup(t, { materials })
  const { worker, db, applyMigration } = fixture
  await applyMigration(giftMigration)
  await applyMigration(policyMigration)
  async function createInvite(invitePolicy = policy) {
    const token = randomBytes(32).toString('base64url')
    const id = randomUUID()
    await db.prepare('INSERT INTO room27_gift_invites (id, token_sha256, expires_at, issue_policy) VALUES (?, ?, ?, ?)')
      .bind(id, digest(token), Date.now() + 3600000, invitePolicy).run()
    return { token, id }
  }
  function call(path, credential, { method = 'POST', playthroughId, headers } = {}) {
    return worker.dispatchFetch(`http://worker.test/v1/gift/${path}`, {
      method,
      headers: {
        Origin: origin,
        ...(credential && { Authorization: `Bearer ${credential}` }),
        ...(playthroughId && { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: playthroughId && JSON.stringify({ playthroughId }),
    })
  }
  async function exchange(invitation) {
    const response = await call('access', invitation.token)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    const access = await response.json()
    assert.equal(access.inviteId, invitation.id)
    assert.match(access.session, /^[A-Za-z0-9_-]{43}$/)
    return access.session
  }
  async function issue(session, playthroughId) {
    const response = await call('issue', session, { playthroughId })
    assert.equal(response.status, 200)
    return (await response.json()).playthroughId
  }
  return { ...fixture, pdf, png, createInvite, call, exchange, issue }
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
  await applyMigration(giftMigration)
  const inviteId = randomUUID()
  const priorIssue = randomUUID()
  await db.prepare('INSERT INTO room27_gift_invites (id, token_sha256, expires_at) VALUES (?, ?, ?)')
    .bind(inviteId, digest(inviteId), 100).run()
  await db.prepare(`INSERT INTO room27_gift_issues (playthrough_id, invite_id, issue_key, issued_at, confirmed_at, status)
    VALUES (?, ?, ?, 1, 2, 'sent')`).bind(priorIssue, inviteId, priorIssue).run()
  await applyMigration(policyMigration)
  assert.equal(await db.prepare('SELECT issue_policy FROM room27_gift_invites WHERE id = ?')
    .bind(inviteId).first('issue_policy'), 'per-playthrough')
  assert.deepEqual(await db.prepare('SELECT confirmed_at, status FROM room27_gift_issues WHERE playthrough_id = ?')
    .bind(priorIssue).first(), { confirmed_at: 2, status: 'sent' })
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

test('персональная выдача привязана к приглашению, сессии и записи D1', async t => {
  const { worker, db, applyMigration, call, createInvite, exchange, issue, pdf, png } = await setupGift(t)
  const owner = await createInvite()
  await applyMigration(giftMigration)
  const session = await exchange(owner)
  const otherSession = await exchange(await createInvite())
  const id = randomUUID()
  await status(await worker.dispatchFetch('http://worker.test/private-certificate.pdf'), 404, 'not_found')
  await status(await worker.dispatchFetch('http://worker.test/private-preview.png'), 404, 'not_found')
  await status(await call(`${id}/preview`, undefined, { method: 'GET' }), 401, 'unauthorized')
  await status(await call('confirm', session, { playthroughId: id }), 404, 'not_found')
  await status(await call('access', session), 401, 'unauthorized')
  await status(await call('issue', owner.token, { playthroughId: id }), 401, 'unauthorized')
  await status(await call('issue', session, {
    playthroughId: id, headers: { Origin: 'https://other.invalid' },
  }), 403, 'origin_forbidden')
  const preflight = await call(`${id}/certificate`, undefined, {
    method: 'OPTIONS', headers: { 'Access-Control-Request-Method': 'GET' },
  })
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), origin)

  const [first, repeated] = await Promise.all([issue(session, id), issue(session, id)])
  assert.equal(first, repeated)
  assert.notEqual(first, id)
  assert.notEqual(await issue(otherSession, id), first)
  await status(await call(`${first}/certificate`, otherSession, { method: 'GET' }), 404, 'not_found')
  await status(await call('confirm', otherSession, { playthroughId: first }), 404, 'not_found')
  for (const [asset, type, content] of [
    ['certificate', 'application/pdf', pdf], ['preview', 'image/png', png],
  ]) {
    const response = await call(`${first}/${asset}`, session, { method: 'GET' })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Content-Type'), type)
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
    if (asset === 'certificate') assert.equal(response.headers.get('Content-Disposition'), 'attachment; filename="ROOM27-CERTIFICATE.pdf"')
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), content)
  }
  await db.prepare('UPDATE room27_gift_sessions SET expires_at = 0 WHERE token_sha256 = ?').bind(digest(session)).run()
  await status(await call(`${first}/preview`, session, { method: 'GET' }), 401, 'unauthorized')
  const renewed = await exchange(owner)
  assert.equal(await issue(renewed, id), first)
  await db.prepare('UPDATE room27_gift_invites SET revoked_at = ? WHERE id = ?').bind(Date.now(), owner.id).run()
  await status(await call(`${first}/preview`, renewed, { method: 'GET' }), 401, 'unauthorized')
  await status(await call('access', owner.token), 401, 'unauthorized')
})

test('персональное подтверждение атомарно и повтор не отправляет Telegram снова', async t => {
  const { db, call, createInvite, exchange, issue, telegram } = await setupGift(t)
  const session = await exchange(await createInvite())
  const first = await issue(session, randomUUID())
  const requests = []
  telegram(async request => {
    requests.push(await request.json())
    await delay(120)
    return Response.json({ ok: true, result: { message_id: 57 } })
  })
  const confirmation = playthroughId => call('confirm', session, { playthroughId })
  const responses = await Promise.all([confirmation(first), confirmation(first), confirmation(first)])
  assert.deepEqual((await Promise.all(responses.map(response => response.json()))).map(body => body.status).sort(),
    ['duplicate', 'duplicate', 'sent'])
  assert.equal(requests.length, 1)
  assert.match(requests[0].text, /^🎁 ROOM 27\n/)
  assert.equal(await db.prepare('SELECT telegram_message_id FROM room27_gift_issues WHERE playthrough_id = ?')
    .bind(first).first('telegram_message_id'), 57)

  const second = await issue(session, randomUUID())
  assert.notEqual(second, first)
  telegram(() => { throw new Error('Temporary interruption') })
  await status(await confirmation(second), 200, 'confirmed', 'uncertain')
  await status(await confirmation(second), 200, 'duplicate', 'uncertain')
  const limited = await confirmation(first)
  await status(limited, 200, 'duplicate', 'sent')
  const overLimit = await confirmation(first)
  assert.equal(overLimit.status, 429)
  assert.ok(Number(overLimit.headers.get('Retry-After')) > 0)
  assert.equal(overLimit.headers.get('Access-Control-Expose-Headers'), 'Retry-After')
})

test('Worker без приватных модулей закрывает выдачу и сохраняет историю D1 и публичный демофайл', async t => {
  const { worker, db, call, createInvite, exchange } = await setupGift(t, { includeMaterials: false })
  const invite = await createInvite()
  const session = await exchange(invite)
  const previous = randomUUID()
  await db.prepare(`
    INSERT INTO room27_gift_issues (playthrough_id, invite_id, issue_key, issued_at, status)
    VALUES (?, ?, ?, ?, 'sent')
  `).bind(previous, invite.id, randomUUID(), Date.now()).run()
  await status(await call(`${previous}/certificate`, session, { method: 'GET' }), 503, 'unavailable')
  await status(await call(`${previous}/preview`, session, { method: 'GET' }), 503, 'unavailable')
  await status(await call('issue', session, { playthroughId: randomUUID() }), 503, 'unavailable')
  await status(await call('confirm', session, { playthroughId: previous }), 200, 'duplicate', 'sent')
  assert.equal(await db.prepare('SELECT COUNT(*) AS count FROM room27_gift_issues').first('count'), 1)
  const demo = await worker.dispatchFetch('http://worker.test/v1/demo/certificate')
  assert.equal(demo.status, 200)
  assert.deepEqual(Buffer.from(await demo.arrayBuffer()), await readFile(certificatePath))
})

test('одноразовая выдача закрывает оба файла при подтверждении даже при сбое Telegram', async t => {
  const { db, call, createInvite, exchange, issue, telegram } = await setupGift(t, { policy: 'once' })
  const invite = await createInvite()
  const session = await exchange(invite)
  const existingSession = await exchange(invite)
  const previous = await issue(session, randomUUID())
  assert.equal(await issue(existingSession, randomUUID()), previous)
  for (const asset of ['preview', 'certificate']) {
    const response = await call(`${previous}/${asset}`, existingSession, { method: 'GET' })
    assert.equal(response.status, 200)
    await response.arrayBuffer()
  }
  let releaseDelivery
  const delivery = new Promise(resolve => { releaseDelivery = resolve })
  let started
  const reserved = new Promise(resolve => { started = resolve })
  telegram(async () => {
    started()
    await delivery
    throw new Error('Temporary interruption')
  })
  const confirmation = call('confirm', session, { playthroughId: previous })
  try {
    await reserved
    await status(await call('confirm', existingSession, { playthroughId: previous }), 200, 'duplicate', 'sending')
    for (const asset of ['preview', 'certificate']) {
      await status(await call(`${previous}/${asset}`, existingSession, { method: 'GET' }), 410, 'received')
    }
  } finally { releaseDelivery() }
  await status(await confirmation, 200, 'confirmed', 'uncertain')
  const newSession = await exchange(invite)
  const replay = await call('issue', newSession, { playthroughId: randomUUID() })
  assert.equal(replay.status, 200)
  assert.deepEqual(await replay.json(), { playthroughId: previous, received: true })
  await status(await call('confirm', newSession, { playthroughId: previous }), 200, 'duplicate', 'uncertain')
  assert.ok(await db.prepare('SELECT confirmed_at FROM room27_gift_issues WHERE playthrough_id = ?')
    .bind(previous).first('confirmed_at'))
  const testSession = await exchange(await createInvite('per-playthrough'))
  assert.notEqual(await issue(testSession, randomUUID()), await issue(testSession, randomUUID()))
})

test('при недоступной D1 запрос завершается контролируемой ошибкой', async t => {
  const { post } = await setup(t, { migrate: false })
  await status(await post(randomUUID()), 503, 'unavailable')
})
