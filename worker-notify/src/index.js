import demoPdf from '../../app/assets/demo-certificate.pdf'

const confirmPath = '/v1/demo/confirm'
const accessPath = '/v1/demo/access'
const certificatePath = '/v1/demo/certificate'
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

function reply(status, code, origin, headers, delivery) {
  const responseHeaders = new Headers(headers)
  responseHeaders.set('Cache-Control', 'no-store')
  responseHeaders.set('Vary', 'Origin')
  if (origin) responseHeaders.set('Access-Control-Allow-Origin', origin)
  return code ? Response.json(delivery ? { status: code, delivery } : { status: code }, { status, headers: responseHeaders })
    : new Response(null, { status, headers: responseHeaders })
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

async function authorized(request, expectedDigest) {
  const token = tokenFormat.exec(request.headers.get('Authorization') ?? '')?.[1]
  if (!token || !digestFormat.test(expectedDigest ?? '')) return false
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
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

async function sendTelegram(env, confirmedAt) {
  const text = `🧪 ROOM 27 — TEST\n\n🎁 Получение демосертификата подтверждено.\nТестовое прохождение завершено.\n\n${moscowTime.format(confirmedAt)} (Москва)`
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

async function deliverAndRecord(env, playthroughId, confirmedAt) {
  const { status, messageId, errorCode } = await sendTelegram(env, confirmedAt)
  await env.DB.prepare(`
    UPDATE room27_demo_notifications SET status = ?1, finished_at = ?2,
      telegram_message_id = ?3, telegram_error_code = ?4
    WHERE playthrough_id = ?5 AND status = 'sending'`
  ).bind(status, Date.now(), messageId ?? null, errorCode ?? null, playthroughId).run()
  return status
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    const origin = request.headers.get('Origin')
    if (url.search) return reply(404, 'not_found')
    if (url.pathname === certificatePath) return demoCertificate(request)
    const confirming = url.pathname === confirmPath
    if (!confirming && url.pathname !== accessPath) return reply(404, 'not_found')
    const respond = confirming ? confirmationReply : reply
    if (!origin || origin !== env.ALLOWED_ORIGIN) return respond(403, 'origin_forbidden')
    if (request.method === 'OPTIONS' && request.headers.get('Access-Control-Request-Method') === 'POST') {
      return reply(204, null, origin, {
        'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Max-Age': '600',
      })
    }
    if (request.method !== 'POST') return reply(405, 'method_not_allowed', origin, { Allow: 'POST, OPTIONS' })

    let eventId
    try {
      if (!await authorized(request, env.ROOM27_TEST_TOKEN_SHA256)) return respond(401, 'unauthorized', origin)
      if (!confirming) return reply(204, null, origin)
      if (!/^\d+:[A-Za-z0-9_-]+$/.test(env.TELEGRAM_BOT_TOKEN ?? '') || !env.TELEGRAM_CHAT_ID) {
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
