import demoPdf from '../../app/assets/demo-certificate.pdf'
import privateMaterials from './private-materials.js'

const confirmPath = '/v1/demo/confirm'
const accessPath = '/v1/demo/access'
const certificatePath = '/v1/demo/certificate'
const giftPath = '/v1/gift/'
const giftAssetPath = /^\/v1\/gift\/([0-9a-f-]{36})\/(preview|certificate)$/
const sessionLifetime = 30 * 60_000
const giftAssets = {
  preview: { data: privateMaterials.preview, type: 'image/png' },
  certificate: { data: privateMaterials.certificate, type: 'application/pdf', filename: 'ROOM27-CERTIFICATE.pdf' },
}
const giftFilesAvailable = Object.values(giftAssets).every(asset => asset.data?.byteLength > 0)
const tokenFormat = /^Bearer ([A-Za-z0-9_-]{43})$/
const digestFormat = /^[0-9a-f]{64}$/
const playthroughIdFormat = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const maxBodyBytes = 512
const requestsPerMinute = 6
const minuteMs = 60_000
const moscowTime = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Europe/Moscow',
  dateStyle: 'short',
  timeStyle: 'medium',
  hourCycle: 'h23',
})

const countRequestSql = `
  INSERT INTO room27_demo_rate_limit (id, minute, requests) VALUES (1, ?1, 1)
  ON CONFLICT(id) DO UPDATE SET
    requests = CASE WHEN minute = excluded.minute THEN requests + 1 ELSE 1 END,
    minute = excluded.minute
  WHERE minute < excluded.minute OR (minute = excluded.minute AND requests < ?2)
  RETURNING requests`

const reserveNotificationSql = `
  INSERT INTO room27_demo_notifications (playthrough_id, confirmed_at, status)
  VALUES (?1, ?2, 'sending')
  ON CONFLICT(playthrough_id) DO NOTHING
  RETURNING playthrough_id`

function responseHeaders(origin, init) {
  const headers = new Headers(init)
  if (!headers.has('Cache-Control')) headers.set('Cache-Control', 'no-store')
  headers.set('Vary', 'Origin')
  if (origin) headers.set('Access-Control-Allow-Origin', origin)
  return headers
}

function reply(status, code, origin, extraHeaders, delivery) {
  const headers = responseHeaders(origin, extraHeaders)
  return code ? Response.json(delivery ? { status: code, delivery } : { status: code }, { status, headers })
    : new Response(null, { status, headers })
}

function demoCertificate(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return reply(405, 'method_not_allowed', null, { Allow: 'GET, HEAD' })
  }
  return new Response(request.method === 'HEAD' ? null : demoPdf, { headers: {
    'Content-Type': 'application/pdf',
    'Content-Disposition': 'attachment; filename="ROOM27-DEMO.pdf"',
    'Content-Length': String(demoPdf.byteLength),
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'public, max-age=3600',
  } })
}

function confirmationReply(status, code, origin, playthroughId, headers, delivery) {
  console.log(JSON.stringify({ event: 'demo_confirmation', id: playthroughId, http: status, code }))
  return reply(status, code, origin, headers, delivery)
}

function bearer(request) {
  return tokenFormat.exec(request.headers.get('Authorization') ?? '')?.[1]
}

function tokenDigest(token) {
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
}

async function authorized(request, expectedDigest) {
  const token = bearer(request)
  if (!token || !digestFormat.test(expectedDigest ?? '')) return false
  const digest = await tokenDigest(token)
  return crypto.subtle.timingSafeEqual(digest, Uint8Array.fromHex(expectedDigest))
}

async function readConfirmation(request) {
  if (request.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    return { error: 415, code: 'invalid_content_type' }
  }
  if (Number(request.headers.get('Content-Length')) > maxBodyBytes) return { error: 413, code: 'body_too_large' }
  try {
    const body = new Uint8Array(maxBodyBytes)
    let size = 0
    for await (const chunk of request.body ?? []) {
      if (size + chunk.byteLength > maxBodyBytes) return { error: 413, code: 'body_too_large' }
      body.set(chunk, size)
      size += chunk.byteLength
    }
    const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body.subarray(0, size)))
    if (data && typeof data.playthroughId === 'string' && Object.keys(data).length === 1
      && playthroughIdFormat.test(data.playthroughId)) return { playthroughId: data.playthroughId }
  } catch { /* Invalid JSON or an interrupted body. */ }
  return { error: 400, code: 'invalid_confirmation' }
}

async function sendTelegram(env, confirmedAt, personal) {
  const message = personal
    ? '🎁 ROOM 27\n\nПолучатель подтвердил получение подарка.'
    : '🧪 ROOM 27 — TEST\n\n🎁 Получение демосертификата подтверждено.\nТестовое прохождение завершено.'
  const text = `${message}\n\n${moscowTime.format(confirmedAt)} (Москва)`
  try {
    const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text }),
      signal: AbortSignal.timeout(7000),
      redirect: 'manual',
    })
    const data = await response.json()
    const messageId = data?.result?.message_id
    if (response.ok && data?.ok === true && Number.isSafeInteger(messageId) && messageId > 0) {
      return { status: 'sent', messageId }
    }
    if (response.status >= 400 && response.status < 500 && data?.ok === false
      && data.error_code === response.status) return { status: 'rejected', errorCode: response.status }
  } catch { /* A transport error cannot rule out delivery. */ }
  return { status: 'uncertain' }
}

async function deliverAndRecord(env, playthroughId, confirmedAt, personal = false) {
  const { status, messageId, errorCode } = telegramConfigured(env)
    ? await sendTelegram(env, confirmedAt, personal) : { status: 'rejected' }
  const table = personal ? 'room27_gift_issues' : 'room27_demo_notifications'
  await env.DB.prepare(`
    UPDATE ${table} SET status = ?1, finished_at = ?2,
      telegram_message_id = ?3, telegram_error_code = ?4
    WHERE playthrough_id = ?5 AND status = 'sending'`
  ).bind(status, Date.now(), messageId ?? null, errorCode ?? null, playthroughId).run()
  return status
}

function telegramConfigured(env) {
  return /^\d+:[A-Za-z0-9_-]+$/.test(env.TELEGRAM_BOT_TOKEN ?? '') && !!env.TELEGRAM_CHAT_ID
}

function corsPreflight(origin, methods) {
  return reply(204, null, origin, {
    'Access-Control-Allow-Methods': methods,
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '600',
  })
}

async function giftRateLimit(env, inviteId, action, limit, now, origin) {
  const minute = Math.floor(now / minuteMs)
  const counted = await env.DB.prepare(`
    INSERT INTO room27_gift_rate_limit (invite_id, action, minute, requests)
    VALUES (?1, ?2, ?3, 1)
    ON CONFLICT(invite_id, action) DO UPDATE SET
      requests = CASE WHEN minute = excluded.minute THEN requests + 1 ELSE 1 END,
      minute = excluded.minute
    WHERE minute < excluded.minute OR (minute = excluded.minute AND requests < ?4)
    RETURNING requests
  `).bind(inviteId, action, minute, limit).first()
  if (!counted) return reply(429, 'rate_limited', origin, {
    'Retry-After': String(Math.ceil((minuteMs - now % minuteMs) / 1000)),
    'Access-Control-Expose-Headers': 'Retry-After',
  })
}

async function giftAccess(env, digest, now, origin) {
  const invite = await env.DB.prepare(`
    SELECT id, expires_at FROM room27_gift_invites
    WHERE token_sha256 = ?1 AND revoked_at IS NULL AND expires_at > ?2
  `).bind(digest, now).first()
  if (!invite) return reply(401, 'unauthorized', origin)
  const limited = await giftRateLimit(env, invite.id, 'access', 12, now, origin)
  if (limited) return limited
  const session = crypto.getRandomValues(new Uint8Array(32)).toBase64({ alphabet: 'base64url', omitPadding: true })
  const sessionDigest = new Uint8Array(await tokenDigest(session)).toHex()
  const expiresAt = Math.min(now + sessionLifetime, invite.expires_at)
  await env.DB.batch([
    env.DB.prepare('DELETE FROM room27_gift_sessions WHERE invite_id = ?1 AND expires_at <= ?2')
      .bind(invite.id, now),
    env.DB.prepare(`
      INSERT INTO room27_gift_sessions (token_sha256, invite_id, invite_sha256, expires_at)
      VALUES (?1, ?2, ?3, ?4)
    `).bind(sessionDigest, invite.id, digest, expiresAt),
  ])
  return Response.json({ session, expiresAt, inviteId: invite.id }, {
    headers: responseHeaders(origin),
  })
}

async function giftIssue(env, inviteId, final, runKey, now, origin) {
  const issueKey = final ? 'gift' : runKey
  if (!giftFilesAvailable) return reply(503, 'unavailable', origin)
  const [, issue] = await env.DB.batch([
    env.DB.prepare(`
      INSERT INTO room27_gift_issues (playthrough_id, invite_id, issue_key, issued_at)
      VALUES (?1, ?2, ?3, ?4) ON CONFLICT(invite_id, issue_key) DO NOTHING
    `).bind(crypto.randomUUID(), inviteId, issueKey, now),
    env.DB.prepare(`
      SELECT playthrough_id, confirmed_at FROM room27_gift_issues WHERE invite_id = ?1 AND issue_key = ?2
    `).bind(inviteId, issueKey),
  ])
  const grant = issue.results[0]
  return Response.json({ playthroughId: grant.playthrough_id, received: grant.confirmed_at !== null }, {
    headers: responseHeaders(origin),
  })
}

async function giftAsset(env, inviteId, final, playthroughId, asset, origin) {
  const grant = await env.DB.prepare(`
    SELECT confirmed_at FROM room27_gift_issues
    WHERE invite_id = ?1 AND playthrough_id = ?2 AND (?3 = 0 OR issue_key = 'gift')
  `).bind(inviteId, playthroughId, Number(final)).first()
  if (!grant) return reply(404, 'not_found', origin)
  if (final && grant.confirmed_at !== null) return reply(410, 'received', origin)
  if (!giftFilesAvailable) return reply(503, 'unavailable', origin)
  const headers = responseHeaders(origin, {
    'Cache-Control': 'private, no-store',
    'Content-Type': asset.type,
    'Content-Length': String(asset.data.byteLength),
    'X-Content-Type-Options': 'nosniff',
  })
  if (asset.filename) headers.set('Content-Disposition', `attachment; filename="${asset.filename}"`)
  return new Response(asset.data, { headers })
}

async function giftConfirm(env, ctx, inviteId, final, playthroughId, now, origin) {
  const reserved = await env.DB.prepare(`
    UPDATE room27_gift_issues SET status = 'sending', confirmed_at = ?1
    WHERE invite_id = ?2 AND playthrough_id = ?3 AND status IS NULL AND confirmed_at IS NULL
      AND (?4 = 0 OR issue_key = 'gift') RETURNING playthrough_id
  `).bind(now, inviteId, playthroughId, Number(final)).first()
  if (!reserved) {
    const grant = await env.DB.prepare(`
      SELECT status FROM room27_gift_issues WHERE invite_id = ?1 AND playthrough_id = ?2
        AND (?3 = 0 OR issue_key = 'gift')
    `).bind(inviteId, playthroughId, Number(final)).first()
    if (!grant) return reply(404, 'not_found', origin)
    return reply(200, 'duplicate', origin, undefined, grant.status ?? 'unknown')
  }
  const delivery = deliverAndRecord(env, playthroughId, now, true).catch(() => undefined)
  ctx.waitUntil(delivery)
  const status = await delivery
  const code = status === 'sent' ? 'sent' : 'confirmed'
  console.log(JSON.stringify({ event: 'gift_confirmation', id: playthroughId, http: 200, code, delivery: status }))
  return reply(200, code, origin, undefined, status)
}

async function privateGift(request, env, ctx, path, origin) {
  const action = path.slice(giftPath.length)
  const asset = giftAssetPath.exec(path)
  if (asset && !playthroughIdFormat.test(asset[1])) return reply(404, 'not_found', origin)
  if (!asset && !['access', 'issue', 'confirm'].includes(action)) return reply(404, 'not_found', origin)
  const method = asset ? 'GET' : 'POST'
  if (request.method === 'OPTIONS' && request.headers.get('Access-Control-Request-Method') === method) {
    return corsPreflight(origin, method)
  }
  if (request.method !== method) return reply(405, 'method_not_allowed', origin, { Allow: `${method}, OPTIONS` })
  const token = bearer(request)
  if (!token) return reply(401, 'unauthorized', origin)
  const now = Date.now()
  const digest = new Uint8Array(await tokenDigest(token)).toHex()
  if (action === 'access') return giftAccess(env, digest, now, origin)
  const session = await env.DB.prepare(`
    SELECT i.id, i.issue_policy FROM room27_gift_sessions s JOIN room27_gift_invites i ON i.id = s.invite_id
    WHERE s.token_sha256 = ?1 AND s.expires_at > ?2 AND i.expires_at > ?2
      AND i.revoked_at IS NULL AND s.invite_sha256 = i.token_sha256
  `).bind(digest, now).first()
  if (!session) return reply(401, 'unauthorized', origin)
  const limited = await giftRateLimit(env, session.id, asset ? 'asset' : action,
    asset ? 30 : action === 'confirm' ? requestsPerMinute : 12, now, origin)
  if (limited) return limited
  const final = session.issue_policy === 'once'
  if (asset) return giftAsset(env, session.id, final, asset[1], giftAssets[asset[2]], origin)
  const { playthroughId, error, code } = await readConfirmation(request)
  if (error) return reply(error, code, origin)
  if (action === 'issue') return giftIssue(env, session.id, final, playthroughId, now, origin)
  return giftConfirm(env, ctx, session.id, final, playthroughId, now, origin)
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    const origin = request.headers.get('Origin')
    if (url.search) return reply(404, 'not_found')
    if (url.pathname === certificatePath) return demoCertificate(request)
    if (url.pathname.startsWith(giftPath)) {
      if (!origin || origin !== env.ALLOWED_ORIGIN) return reply(403, 'origin_forbidden')
      try {
        return await privateGift(request, env, ctx, url.pathname, origin)
      } catch {
        return reply(503, 'unavailable', origin)
      }
    }
    const confirming = url.pathname === confirmPath
    if (!confirming && url.pathname !== accessPath) return reply(404, 'not_found')
    const respond = confirming ? confirmationReply : reply
    if (!origin || origin !== env.ALLOWED_ORIGIN) return respond(403, 'origin_forbidden')
    if (request.method === 'OPTIONS' && request.headers.get('Access-Control-Request-Method') === 'POST') {
      return corsPreflight(origin, 'POST')
    }
    if (request.method !== 'POST') return reply(405, 'method_not_allowed', origin, { Allow: 'POST, OPTIONS' })

    let eventId
    try {
      if (!await authorized(request, env.ROOM27_TEST_TOKEN_SHA256)) return respond(401, 'unauthorized', origin)
      if (!confirming) return reply(204, null, origin)
      if (!telegramConfigured(env)) {
        return confirmationReply(503, 'unavailable', origin)
      }

      const confirmedAt = Date.now()
      const minute = Math.floor(confirmedAt / minuteMs)
      const counted = await env.DB.prepare(countRequestSql).bind(minute, requestsPerMinute).first()
      if (!counted) return confirmationReply(429, 'rate_limited', origin, undefined, {
        'Retry-After': String(Math.ceil((minuteMs - confirmedAt % minuteMs) / 1000)),
      })

      const { playthroughId, error, code } = await readConfirmation(request)
      if (error) return confirmationReply(error, code, origin)
      eventId = playthroughId
      // Only the request that inserts the row can contact Telegram.
      const reserved = await env.DB.prepare(reserveNotificationSql).bind(playthroughId, confirmedAt).first()
      if (!reserved) {
        const status = await env.DB.prepare('SELECT status FROM room27_demo_notifications WHERE playthrough_id = ?1')
          .bind(eventId).first('status')
        return confirmationReply(200, 'duplicate', origin, eventId, undefined, status ?? 'unknown')
      }

      const delivery = deliverAndRecord(env, playthroughId, confirmedAt).catch(() => undefined)
      ctx.waitUntil(delivery)
      const status = await delivery
      if (!status) return confirmationReply(503, 'unavailable', origin, eventId)
      return confirmationReply(status === 'sent' ? 200 : 502, status, origin, eventId)
    } catch { /* Responses and logs must never contain credentials or upstream errors. */
      return respond(503, 'unavailable', origin, eventId)
    }
  },
}
