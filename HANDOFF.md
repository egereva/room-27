# ROOM 27 — передача проекта

## Локальная подготовка финальной выдачи

- Сверка production подтвердила Pages `6fc565525f4619844485b1596523fcbf7f9323e8` и Worker `f8cf2658-6c48-488b-83d8-f7d554a2b640` на 100% трафика. Тестовое приглашение A ещё не отозвано. В D1 есть две записи A со статусом `sent` и отдельными Telegram ID, а также проверочная выдача без подтверждения. Эти записи не заменяют физическую проверку и свидетельства отзыва, удаления версий и повторной выдачи после восстановления. **FINAL RELEASE GATE открыт.** [Порядок завершения](worker-notify/FINAL-RELEASE-GATE.md)
- Локальная миграция `0003_room27_invite_policy.sql` устанавливает политику на приглашении. Существующие приглашения продолжают тестовую выдачу на прохождение. Финальная запись создаётся командой `create:gift-invite` с `--final`. По такому приглашению D1 хранит одну запись выдачи и атомарно фиксирует получение по «Я скачала». Подтверждение закрывает оба оригинала для всех сессий этого приглашения. Статус доставки Telegram хранится отдельно от факта получения.
- Превью сохраняет пропорции без отдельного увеличения. В финальной карточке остаётся крестик. При потере ответа до подтверждения интерфейс оставляет «Я скачала» доступной для безопасного повтора по тому же UUID. При открытии уже полученного подарка статус сверяется с D1.
- Локальные оригиналы PDF и PNG совпали с сохранённым манифестом SHA-256. Перед отзывом и удалением версий отдельно подтвердите закрытые резервные копии по тому же манифесту. Перед финальным приглашением согласуйте `0003`, новый Worker и Pages, проведите цикл A/B и проверьте одноразовую политику. Текущие удалённые версии и данные сверены запросами только на чтение.

## Контролируемое развёртывание

**TEST DEPLOYED — READY FOR PHYSICAL ACCEPTANCE.** **FINAL RELEASE GATE** включает физическую приёмку в Safari и Telegram на iPhone и полный цикл сертификата на контролируемом развёртывании. После физической проверки отдельно согласуйте отзыв приглашения, снятие оригиналов, удаление неактивных приватных версий по UUID и проверку их URL. Затем восстановите оригиналы по сохранённым SHA-256, проведите новое получение и уведомление, сверьте дедупликацию и историю D1. После этого подготовьте отдельное приглашение получателю. [Команды и критерии приёмки](worker-notify/FINAL-RELEASE-GATE.md)

| Компонент | Состояние на 30 декабря 2026 года |
| --- | --- |
| GitHub Pages | Запуск публикации реализации завершился успешно. HTML страницы ответил `200` и сообщил полный SHA коммита реализации `6be04020d11cba5f857654a4abe112afed9f7af1`. При последующих коммитах документации сверяйте SHA новой сборки с `main`. [Запуск Pages](https://github.com/egereva/room-27/actions/runs/52781490725) |
| Активный Worker | Развёртывание `27cfd45d-cf63-4f82-91de-ebae82d8a052`. Версия `f8cf2658-6c48-488b-83d8-f7d554a2b640` получает 100% трафика. Version URLs отключены. |
| QA | Опубликованный `POST /v1/demo/access` вернул `204` с действующим токеном и `401` без токена и с неверным токеном. CORS preflight для Pages вернул `204`. |
| Файлы Worker | Демо-PDF отвечает `200` и побайтно совпадает с демофайлом репозитория. Оригиналы на стабильном URL получили `401` без Bearer и `200` с учётными данными тестовой выдачи, с `private, no-store` и полным совпадением PDF и PNG с локальными оригиналами. На URL приватной версии оба файла дали `404`, в том числе с действующей сессией. |
| D1 и секреты | Миграции `0001` и `0002` применены. Сохранились все четыре существующие записи демонстрационных уведомлений. Проверка подтвердила наличие трёх нужных секретов. Проверочная выдача `f059da3b-5a23-4a3b-894c-7f9271e58082` сохранила UUID при повторе. В D1 у неё пусты поля статуса доставки и ID сообщения. |
| Приглашение для физической приёмки | Тестовое приглашение действительно до 2 января 2027 года, 15:30:46 UTC. Закрытые ссылки и манифест SHA-256 сохранены локально вне Git. Фактическое сохранение в «Файлы» и реальное уведомление проверяет владелец на iPhone. |

Точки отката до развёртывания — Pages `6b57722e28841c82cec840bd5a9bb44ba927848f` и чистый Worker `075920db-6ca5-4da4-aec9-1b5cf83bf6db`, получавший 100% трафика. При штатном откате обеих частей сначала восстановите Pages. Миграция `0002` и история D1 сохраняются.

Контроль опубликованной игры в Chromium подтвердил публичное начало игры, вход QA сразу на крышу с `204` и начало полного персонального прохождения после обмена приглашения с `200`. Физическая проверка слышимого звука и скачивания на iPhone остаётся у владельца.

- Для замка проверены код `28041987`, ввод цифр и подсказки публичного и персонального сценариев. Публичная игра и QA используют демофайл. QA разрешает тестовое уведомление через Bearer. Персональное приглашение открывает полный маршрут с отдельным прогрессом и авторизованной выдачей.
- Оригиналы PDF и PNG хранятся вне клона. Приватная локальная сборка Worker встраивает их без R2. Dry-run показал 2 063,02 КиБ без сжатия и 2 012,66 КиБ в gzip. Проверка 60 файлов локальной сборки Pages не обнаружила оригиналы в бинарном виде или Base64. В мобильном Chromium проверены декодирование оригинального PNG 961 × 1200 и побайтовое совпадение скачанного PDF с оригиналом через имитатор защищённых маршрутов. Локальный workerd подтвердил выдачу обоих оригиналов с `private, no-store` и отказ `401` без авторизации. Обычная сборка Worker подходит для снятия оригиналов с активного развёртывания.
- Политика `per-playthrough` создаёт одну выдачу на прохождение. Перезагрузка и повторы сохраняют UUID, новый проход получает новый UUID. D1 атомарно ограничивает отправку Telegram одним вызовом на выдачу. История сохраняется. Фактическое сохранение PDF и доставка сообщения проверяются на физической приёмке.
- «Погнали» активирует звук в жесте. Ручное отключение восстанавливается для текущего прохождения и сбрасывается для нового. Временная блокировка браузером допускает повтор на следующем пользовательском действии. Фон работает на 3%, в сцене колокольчиков на 0,5% и плавно возвращается к 3%. Первый удар сбивки связан с таймлайном финала.
- Локально пройдены `typecheck`, `build`, `build:pages` и `git diff --check`. На итоговой сборке Chromium прошли 105 тестов в общем прогоне и все 6 целевых проверок после уточнения звуковых тестов. Один сценарий только для касаний пропущен в desktop. Все 14 звуковых сценариев WebKit подтверждены в основном и целевых прогонах. На этапе подготовки подарка прошли 15 тестов Worker, обе его dry-run сборки, двукратная проверка миграций на изолированной D1 и 14 мобильных проверок WebKit.

Порядок действий для Windows и macOS приведён в [инструкции развёртывания](worker-notify/README.md#контролируемое-развёртывание-после-согласования). Там же описаны проверка Version URLs, откат, отзыв доступа и снятие оригиналов.

## История демоверсии

Состояние проверено 29 декабря 2026 года. Этот файл фиксирует результаты, полученные до коммита документации.

### Git и production на 29 декабря

| Компонент | Проверенное состояние |
| --- | --- |
| Git | `main`, локальный `origin/main` и удалённая `main` указывали на `188a25c167a9d522a0d76c46e31ad000474946c7`. Отслеживаемых изменений и staged-файлов до подготовки этих документов не было. [Репозиторий](https://github.com/egereva/room-27) |
| GitHub Pages | HTML сообщает `room27Build` с тем же SHA. В предыдущей локальной сверке опубликованный JS, CSS и демо-PDF побайтно совпали со сборкой этого коммита. [Игра](https://egereva.github.io/room-27/) · [GitHub Actions](https://github.com/egereva/room-27/actions/runs/52550119927) |
| Cloudflare Worker | `room27-notify`, `https://room27-notify.marina-egereva.workers.dev`. Активное развёртывание `a6971047-7a61-4c79-ba32-34e22098f41c` из Dashboard от `2026-12-29 20:36:14 UTC` (23:36 МСК). Версия `844a1287-f014-41b4-ad56-5ec3a9318c94` обслуживает 100% трафика. Пользователь обновил только `ROOM27_TEST_TOKEN_SHA256`. Побайтное соответствие развёрнутого Worker серверному исходнику `188a25c` не проверено. |
| D1 | `room27-db`, ID `4ae34526-d179-4009-840a-9eb1054e0237`, binding `DB`. Миграция содержит `room27_demo_notifications` и `room27_demo_rate_limit`. Доступны конфигурация в репозитории и локальные тесты. Удалённые строки не проверены. [Конфигурация](worker-notify/wrangler.toml) · [Миграция](worker-notify/migrations/0001_room27_demo_notifications.sql) |

До передачи в рабочей копии были 12 неотслеживаемых файлов в `README copy.md`, `ROOM27-final-upgrade/`, `ROOM27-newyear/`, `ROOM27-playtest-upgrade/` и `ROOM27-polish/`. Часть файлов в этих каталогах отслеживается Git. Сверяйте конкретные файлы через `git status --short --untracked-files=all` и `git ls-files`, прежде чем переносить или добавлять что-либо.

Проверка 300 объектов файлов в доступной истории Git не нашла текущий QA-токен или его хеш, приватные URL, ключи и буквальные значения проверенных секретов. Из потенциально чувствительных путей в истории найдены публичный `.env.pages` с базовым путём сайта и `app/assets/demo-certificate.pdf`. `.gitignore` покрывает локальные QA-файлы, `.dev.vars` и состояние `.wrangler/`.

## Что уже реализовано

- Демо-PDF готовится заранее на стороне клиента. «Хватаю!» вызывает Web Share с подготовленным `File` в рамках жеста, либо скачивает Blob через скрытый iframe. Увеличение превью происходит в игре. Worker отдельно отдаёт тот же публичный демофайл с `Content-Disposition: attachment`.
- «Я скачала» запускает отправку независимо от сохранения и финальной анимации. Реплика подтверждения держится 1200 мс, затем появляется отдельная карточка. Прогресс восстанавливается при перезагрузке, новый демопроход получает отдельный UUID.
- Worker проверяет Bearer и CORS. D1 ограничивает количество запросов и резервирует UUID перед обращением к Telegram. В защищённом QA доступны информация о сборке, статус запроса и ручной повтор с прежним UUID. Обычная публичная ссылка открывает игру без тестовой авторизации.
- Коробка кликабельна целиком, пульсирует от 100% до 105% и отключает движение при reduced motion. Сохраняются предзагрузка, fallback «Забирай!» и защита от double-tap zoom на игровых кнопках.

### Проверки демоверсии на 29 декабря

| Проверка | Результат |
| --- | --- |
| `typecheck`, `build`, `build:pages` на macOS | Прошли для `188a25c` в отдельной копии. |
| Playwright по локальной production-сборке | Desktop и mobile Chromium: 91 passed, 1 skipped. Целевые тесты mobile WebKit: 12 passed. |
| Worker | 11 тестов прошли с локальной D1 и имитатором Telegram. |
| Публичные ответы | CORS preflight для Pages вернул `204`, чужой origin получил `403`, запрос к `/access` без токена получил `401`. Демо-PDF вернулся с `200`, MIME `application/pdf` и заголовком вложения. |
| QA после замены секрета | Контрольный `/v1/demo/access` с новым ключом вернул `204` и виден в Wrangler Tail в `2026-12-29 20:38:07 UTC`. В `20:44:26 UTC` зафиксирован ещё один `/v1/demo/access` с `204`. Эти запросы проверяют авторизацию без вызова Telegram. |
| Физический iPhone | Доставка Telegram из игры, сохранение PDF и возврат из Telegram WebView и Safari, pinch-to-zoom остаются без подтверждения. Подтверждённого результата `/v1/demo/confirm` с телефона и связанной строки D1 нет. |

### Известные дефекты и блокеры

- Причина прежних пропусков Telegram с телефона не установлена. Для воспроизведения нужны UUID из QA, журнал `/v1/demo/confirm`, строка D1 и факт получения сообщения.
- В полном прохождении `429` и временные `5xx` попадают в очередь, но автоматическое восстановление обрабатывает только сетевые ошибки, тайм-ауты и прерванные запросы. В QA доступен ручной повтор с тем же ID. При `uncertain` или зависшем `sending` сначала сверяйте данные с Telegram, чтобы избежать повторной отправки.
- Скрытый iframe не сообщает приложению о тихом отказе браузера. Клиент в этой ветке отмечает начало попытки сразу после клика. Реальное поведение Safari и Telegram на iPhone ещё предстоит проверить.
- У текущей OAuth-сессии Wrangler есть доступ к живому журналу и статусу развёртывания. `d1 info room27-db` вернул ошибку авторизации `10000`; для проверки строки используйте D1 Console или доступ `D1 Read`. Авторизация и сессия Tail привязаны к машине и не переносятся через Git.

### Живой журнал и сверка D1

Сохраните фильтр ниже как `room27-tail-filter.cjs` в системном временном каталоге. Из `worker-notify/` запустите одну из команд. Tail передаёт запросы и журналы Worker; фильтр выводит только путь, время, HTTP, UUID и известный код результата. [Wrangler Tail](https://developers.cloudflare.com/workers/wrangler/commands/workers/#tail)

```sh
WRANGLER_WRITE_LOGS=false npx wrangler tail room27-notify --format json --method POST | node "${TMPDIR:-/tmp}/room27-tail-filter.cjs"
```

```powershell
$env:WRANGLER_WRITE_LOGS = 'false'
npx.cmd wrangler tail room27-notify --format json --method POST | node "$env:TEMP\room27-tail-filter.cjs"
```

```js
const { createInterface } = require('node:readline')
const paths = new Set(['/v1/demo/access', '/v1/demo/confirm'])
const codes = new Set(['sent', 'duplicate', 'rejected', 'uncertain', 'unavailable',
  'rate_limited', 'unauthorized', 'origin_forbidden', 'invalid_confirmation',
  'invalid_content_type', 'body_too_large', 'method_not_allowed'])
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const parse = value => { try { return JSON.parse(value) } catch { return undefined } }
const status = value => Number.isInteger(value) && value >= 100 && value <= 599 ? value : undefined

let pending = ''
createInterface({ input: process.stdin, crlfDelay: Infinity }).on('line', line => {
  if (!pending && !line.trimStart().startsWith('{')) return
  pending += `${line}\n`
  if (pending.length > 131072) { pending = ''; return }
  const trace = parse(pending)
  if (!trace) return
  pending = ''
  const request = trace.event?.request
  if (request?.method !== 'POST' || !URL.canParse(request.url)) return
  const path = new URL(request.url).pathname
  if (!paths.has(path)) return
  const safe = { path, timestampMs: Number.isFinite(trace.eventTimestamp) ? trace.eventTimestamp : undefined,
    http: status(trace.event?.response?.status) }
  for (const log of trace.logs ?? []) {
    for (const item of log.message ?? []) {
      const entry = typeof item === 'string' ? parse(item) : item
      if (entry?.event !== 'demo_confirmation' || path !== '/v1/demo/confirm') continue
      if (typeof entry.id === 'string' && uuid.test(entry.id)) safe.id = entry.id
      if (codes.has(entry.code)) safe.code = entry.code
      safe.http = status(entry.http) ?? safe.http
    }
  }
  console.log(JSON.stringify(safe))
})
```

В **Cloudflare Dashboard → Storage & Databases → D1 → room27-db → Console** подставьте UUID из QA. Запрос проверен локально по схеме миграции. [D1 Console](https://developers.cloudflare.com/d1/best-practices/query-d1/)

```sql
SELECT playthrough_id,
       datetime(confirmed_at / 1000.0, 'unixepoch') AS confirmed_utc,
       status,
       datetime(finished_at / 1000.0, 'unixepoch') AS finished_utc,
       telegram_message_id,
       telegram_error_code
FROM room27_demo_notifications
WHERE playthrough_id = 'UUID_ИЗ_QA';
```

## Перенос между macOS и Windows

### Установка и запуск

1. Установите Git и актуальный Node.js 22.x, не ниже `22.22.3`. Проверьте `node --version` и `npm --version`. Клонируйте [репозиторий](https://github.com/egereva/room-27) и проверьте `git status --short --branch` и `git rev-parse HEAD`.
2. Из корня выполните `npm ci` и `npx playwright install chromium webkit`. Из `worker-notify/` выполните отдельный `npm ci`. Оба каталога используют свои lockfile. Если PowerShell блокирует запуск обёрток `.ps1`, используйте `npm.cmd` и `npx.cmd`. `AGENTS.md` и `HANDOFF.md` должны быть в выбранном коммите или доставлены отдельно вместе с рабочей копией. [Установка браузеров Playwright](https://playwright.dev/docs/browsers#install-browsers)
3. Из корня выполните `npm run dev` и откройте `http://127.0.0.1:3000/`. Для повседневной разработки и тестов секреты production не нужны. Артефакты, браузеры и `node_modules` устанавливаются или собираются на каждой машине.

### Запуск тестов

Из корня на обеих ОС:

```sh
npm run typecheck
npm run build
npm run build:pages
npm test
```

Playwright по умолчанию поднимает Nuxt на `127.0.0.1:3177`. Для статической проверки подайте `.output/public` так, чтобы страница открывалась по базовому пути `/room-27/`. Перед запуском задайте `ROOM27_TEST_URL` с завершающим `/`: `export ROOM27_TEST_URL='http://127.0.0.1:3186/room-27/'` на macOS или `$env:ROOM27_TEST_URL = 'http://127.0.0.1:3186/room-27/'` в PowerShell. Сбрасывайте переменную для прогона с сервером Playwright (`unset ROOM27_TEST_URL` или `Remove-Item Env:ROOM27_TEST_URL`).

Для WebKit создайте временный `playwright.webkit.ts` в корне и запустите `npx playwright test --config=playwright.webkit.ts tests/newyear.spec.ts tests/notify.spec.ts tests/mobile-controls.spec.ts`. Временный конфиг удалите после прогона.

```ts
import { defineConfig, devices } from '@playwright/test'
import base from './playwright.config'

export default defineConfig({
  ...base,
  projects: [{ name: 'mobile-webkit', use: { ...devices['iPhone 13'], browserName: 'webkit' } }],
})
```

Из `worker-notify/` выполните `npm test` и `npm run check:bundle`. Применение миграции к локальной D1 проверяется командой `npx wrangler d1 migrations apply room27-db --local` дважды. При повторе база должна быть актуальной. Подробности в [README Worker](worker-notify/README.md#локальная-проверка).

### Авторизация и приватные файлы

- В `worker-notify/` выполните `npx wrangler login --scopes account:read user:read workers_tail:read`, подтвердите доступ в браузере и проверьте `npx wrangler whoami` и `npx wrangler deployments status`. Если просмотр D1 действительно нужен, используйте отдельный доступ `D1 Read` или запрос выше через Dashboard. На новой ОС создайте новую OAuth-сессию. [Wrangler login](https://developers.cloudflare.com/workers/wrangler/commands/general/#login)
- На macOS и Windows храните приватную резервную копию в менеджере секретов или зашифрованном архиве вне клона. Восстанавливайте файлы под указанными именами и ограничивайте доступ текущей учётной записью.

| Имя | Что сохранить и зачем |
| --- | --- |
| `worker-notify/mobile-acceptance.local` | Основной файл после ротации. Первая строка — защищённый QA с `?qa=1#room27-test=<токен>`, вторая — полная игра с `#room27-test=<токен>`. Это единственная необходимая приватная копия для открытия игры с текущим ключом. |
| `worker-notify/.env.test-secrets` | Содержит только `ROOM27_TEST_TOKEN_SHA256` с SHA-256 текстового токена. Удобен при работе с Dashboard. По хешу саму ссылку восстановить нельзя. |
| `worker-notify/test-link.local` | Обычная приватная ссылка, которую создаёт штатный `npm run create:test-link`. После этой ротации обе ссылки уже находятся в `mobile-acceptance.local`. |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `ROOM27_TEST_TOKEN_SHA256` | Имена секретов production Worker. Значения остаются в Cloudflare и, при необходимости, во внешнем хранилище владельца. Для переноса локальной разработки выгружать их не требуется. |
| Настоящий подарок и локальные материалы | Если существуют на старом компьютере, сохраните настоящий PDF, нужные неотслеживаемые материалы и архивы отдельно от Git. Публичный демо-PDF уже в репозитории. |

Если файл со ссылками утрачен, `npm run create:test-link` из `worker-notify/` создаст новый токен и два gitignored-файла. Штатный скрипт не перезаписывает существующие файлы. Новый ключ начнёт работать после отдельно согласованной замены `ROOM27_TEST_TOKEN_SHA256` в **Workers & Pages → room27-notify → Settings → Variables and Secrets**. Поле значения принимает 64 символа хеша после `=`. Применение через Dashboard развёртывает новую версию Worker. [Секреты Worker](https://developers.cloudflare.com/workers/configuration/secrets/#via-the-dashboard)
