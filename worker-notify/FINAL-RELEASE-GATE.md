# FINAL RELEASE GATE — жизненный цикл сертификата

## 31 декабря 2026 года — результаты этапов 3–5

- Физическая приёмка P0 на Pages `d416f52` прошла. Подтверждение A `b6804a44-0807-4a20-ad6a-d0eed4e29c79` от 00:34:07 МСК получило статус sent, Telegram ID 12. Владелец подтвердил одно сообщение. Повтор вернул duplicate и sent без изменения записи.
- Wrangler при первоначальном отзыве A оставил только код 1. Точная причина не установлена. EXPLAIN исходного запроса прошёл, аудит Cloudflare недоступен (403). При повторной диагностике наблюдались сетевые сбои Node и Wrangler. Оставшиеся две записи отозваны одним условным UPDATE через API существующей D1 с независимым чтением результата.
- Все три прежних ID из списка ниже отозваны. После отзыва у каждого ноль пригодных сессий. Проверенные токены A и вспомогательного once и обе ранее открытые сессии получили 401 до снятия, на чистой версии и после восстановления. Исходные 9 выдач, 5 демо-уведомлений и параметры прежних приглашений сохранены. Штатный обмен приглашения на сессию удаляет истёкшие сессии этого приглашения. Для вспомогательного once две истёкшие строки сменились одной тестовой сессией, впоследствии заблокированной отзывом.
- Чистая версия `931c871c-5a78-4fbf-8b17-5e572e66c511` получила 100% трафика. В модулях нет оригиналов. Три приватные версии `f8cf2658-6c48-488b-83d8-f7d554a2b640`, `ddd4fadf-7297-401b-9bbb-2fde8521b9d7`, `c40658ab-77fa-4224-bbf6-c09ae9f3c0af` удалены по полным ID после сверки модулей. DELETE 200, GET метаданных 404, в списке отсутствуют, оба маршрута на URL версий вернули 404. Все девять более ранних публичных версий и чистая сборка сохранены.
- Из DMG, открытого только для чтения, развёрнута `da5f5e6a-38d6-4758-bdb9-b6856a56756d`, deployment `48b2bf13-3fdb-4139-9171-47345ba0fb81`, 100% трафика. SHA-256 сверены для оригиналов, копии, модулей и авторизованных GET. Без доступа и со старой сессией оба GET вернули 401. Новая сессия на выдаче A получила 404. QA 204, демо 200, SHA Pages совпал. Адреса старых и новой версий вернули 404.

## Физическая проверка once завершена

По актуальному заданию после восстановления используется отдельное тестовое once вместо второго per-playthrough. Приглашение `f8627c5a-44ee-4ac5-b6ac-c6c8acd2a884` действительно до 7 января 2027 года, 00:00 МСК. [Расположение закрытой ссылки](../HANDOFF.md). При создании у выдачи `3d9df778-7402-421c-b473-07c2873e03d5` был ключ gift и пустые поля подтверждения и доставки.

Владелец сообщил об успешной физической проверке once до локального изменения окна ожидания. При работе над сценой D1 и Telegram повторно не проверялись. Новая сцена проверяется отдельно от серверной приёмки. Согласованы публикация сцены и новое тестовое once. Создание приглашения Юле требует отдельного согласования. Ниже приведены история и исходная процедура, выполненные операции повторять не нужно.

## Состояние на 30 декабря 2026 года

Pages отдаёт `89744949015fa51bc6c4fdea8bc11263073e2616` и обращается к `room27-notify`. Версия `c40658ab-77fa-4224-bbf6-c09ae9f3c0af` обслуживает 100% трафика в развёртывании `5bb88951-e900-4ada-b84c-195963f10de0`. Адреса этой версии и предыдущих приватных версий `ddd4fadf-7297-401b-9bbb-2fde8521b9d7` и `f8cf2658-6c48-488b-83d8-f7d554a2b640` вернули `404`. Обе предыдущие версии сохранены для отката.

- В `room27-db` применена `0003`, прежние записи сопоставлены и сохранены. В Worker заменён только `ROOM27_TEST_TOKEN_SHA256`. Новая QA-ссылка вернула `204`, прежняя локальная ссылка `401`. Демо-PDF вернул `200`, CORS preflight для QA и персональной выдачи вернул `204`.
- Новое A для физической приёмки имеет ID `f65c4af7-02b7-4998-b152-9e7279cc78ce`, политику `per-playthrough` и срок до 7 января 2027 года, 00:00 МСК. Прежнее тестовое приглашение `61505c4a-ec95-4e45-ad63-342c1eea247c` остаётся в D1 со своей историей. Краткосрочное приглашение `4d132f00-03a9-4aad-97a1-739c4226a7e6` с политикой `once` создано для проверки до подтверждения. Учтите оба дополнительных ID на этапе согласованного отзыва.
- Сервер вернул один UUID при повторе того же тестового прохождения, новый UUID для другого прохождения и единый UUID для параллельных запросов `once`. PDF и PNG совпали с манифестом в обоих режимах, запросы без Bearer вернули `401`, запросы с сессией другого приглашения `404`. Послеподтверждающие сценарии ранее прошли локально. Реальное подтверждение и Telegram относятся к физической приёмке.
- Проверенные ссылки лежат в закрытом файле `~/Library/Application Support/ROOM27/acceptance-2026-12-30/mobile-acceptance.local`. Резервная копия и оригиналы остаются в хранилище из этапа 1.

## Исходный план до приёмки A

1. Используйте новые QA и A из закрытого файла. На физическом iPhone пройдите приёмку в Safari и Telegram, сохраните PDF в «Файлы» и сверьте его и PNG с манифестом. Один согласованный тап «Я скачала» должен дать одно сообщение. Сверьте UUID выдачи, `sent`, Telegram ID и ответ `duplicate` при повторе.
2. Сверьте оригиналы и резервную копию. После отдельного согласования отзовите тестовые приглашения, подтвердите отказ прежних Bearer и разверните чистый Worker на 100% трафика. Проверьте недоступность PDF и PNG и работу демо и QA. После отдельного согласования удалите подтверждённые неактивные приватные UUID, включая версии, созданные при обновлении QA-секрета. Сверьте список версий и известные Version URLs.
3. После согласования восстановите приватный Worker из тех же оригиналов. Убедитесь, что старые приглашения и версии остались недоступны. Создайте тестовое B, повторите сверку оригиналов и Telegram на iPhone. Сравните историю A и B в D1.
4. Проверьте отдельное приёмочное приглашение `--final`. До подтверждения доступна повторная попытка сохранения. После него ожидаются одна запись получения и одно сообщение, `duplicate` для повтора и `410` на оба файла со старой и новой сессиями. Проверьте новый проход, перезагрузку и другой браузер. С согласия владельца отзовите приёмочные приглашения.
5. После закрытия гейта создайте отдельное `--final` для Юли с согласованным сроком. Проверьте D1 и вход до «Погнали!» с чистым прогрессом. Передайте ссылку по закрытому каналу.

## 1. Подготовить оригиналы и первое развёртывание

В закрытом каталоге вне клона сохраните PDF, PNG и резервную копию обоих файлов. Доступ к каталогу и тестовым приглашениям ограничьте участниками приёмки. Команды ниже предназначены для PowerShell в `worker-notify/` с Node.js и Wrangler из lockfile. Подставьте свои закрытые пути. В журнал приёмки записывайте только SHA сборки, ID, даты, HTTP-статусы, результаты сравнений и доставки. Работайте без PowerShell transcript, отладочных логов запросов и публичных артефактов. Ссылки, Bearer, API-токен и содержимое файлов остаются в закрытом контуре.

```powershell
$env:ROOM27_PRIVATE_PDF = '<закрытый путь к оригинальному PDF>'
$env:ROOM27_PRIVATE_PREVIEW = '<закрытый путь к оригинальному PNG>'
$evidence = '<существующий закрытый каталог вне клона>'
$env:WRANGLER_WRITE_LOGS = 'false'
$manifest = Join-Path $evidence 'certificate-sha256.json'
if (!(Test-Path -LiteralPath $manifest)) { throw 'Restore the saved checksum manifest' }

function Assert-Room27Hash($path, $expected) {
  if ($expected -notmatch '^[a-fA-F0-9]{64}$' -or
      (Get-FileHash -LiteralPath $path -Algorithm SHA256 -ErrorAction Stop).Hash -ne $expected) {
    throw 'Missing file or checksum mismatch'
  }
}
$baseline = Get-Content -LiteralPath $manifest -Raw | ConvertFrom-Json
Assert-Room27Hash $env:ROOM27_PRIVATE_PDF $baseline.pdf
Assert-Room27Hash $env:ROOM27_PRIVATE_PREVIEW $baseline.png
```

Сверьте резервные копии через `Assert-Room27Hash` с `$baseline.pdf` и `$baseline.png`. Сохраните манифест вместе с резервной копией. Перед приёмкой A разверните Worker по [согласованному порядку](README.md#контролируемое-развёртывание-после-согласования). Примените `0003` после отдельного согласования и до первой публикации Worker из текущей ревизии. Приватный Worker публикуется `npm run deploy:private` после `npm run check:private-bundle`. Зафиксируйте SHA Pages, UUID версии, долю трафика и состояние Version URLs. Для всех версий с оригиналами ведите список полных UUID и адресов по формату Version URLs, включая известные алиасы. Учитывайте версии, создаваемые изменением секретов или настроек. Сохраняйте Version URLs выключенными. [Формат и настройки Version URLs](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/)

На этом Mac оригиналы и манифест лежат в `~/Library/Application Support/ROOM27/certificate/originals/`. Зашифрованный `room27-certificate-backup.dmg` лежит в соседнем `backup/`, ключ находится в Keychain под именем `ROOM27 certificate backup`. Перед снятием и восстановлением откройте образ в режиме чтения и используйте пути к копиям внутри него. Сверьте четыре файла с манифестом и отключите образ после проверки.

```sh
export ROOM27_PRIVATE_PDF='<закрытый путь к оригинальному PDF>'
export ROOM27_PRIVATE_PREVIEW='<закрытый путь к оригинальному PNG>'
export ROOM27_BACKUP_PDF='<закрытый путь к резервному PDF>'
export ROOM27_BACKUP_PREVIEW='<закрытый путь к резервному PNG>'
export ROOM27_CERT_MANIFEST='<закрытый путь к сохранённому certificate-sha256.json>'
node --input-type=module <<'JS'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

try {
  const { pdf, png } = JSON.parse(readFileSync(process.env.ROOM27_CERT_MANIFEST, 'utf8').replace(/^\uFEFF/, ''))
  for (const [path, expected] of [
    [process.env.ROOM27_PRIVATE_PDF, pdf],
    [process.env.ROOM27_BACKUP_PDF, pdf],
    [process.env.ROOM27_PRIVATE_PREVIEW, png],
    [process.env.ROOM27_BACKUP_PREVIEW, png],
  ]) {
    if (!/^[a-f0-9]{64}$/i.test(expected) ||
        createHash('sha256').update(readFileSync(path)).digest('hex') !== expected.toLowerCase()) {
      throw new Error('Checksum mismatch')
    }
  }
  console.log('Originals and backup copies match the saved manifest')
} catch {
  console.error('Missing or unreadable file, invalid manifest or checksum mismatch')
  process.exitCode = 1
}
JS
```

## 2. Получить подарок и подтвердить доставку

Пройдите игру по приглашению A на физическом iPhone в Safari и Telegram по [мобильному чек-листу](README.md#приёмка-и-политика-выдачи). В согласованном проходе сохраните оригинальный PDF из «Файлов» в закрытый каталог, сверьте хеш, один раз нажмите «Я скачала» и зафиксируйте фактическое сообщение Telegram. В обновлённом интерфейсе превью пропорционально вписывается в окно, после «Славно.» на 1200 мс показывается финальная карточка с одним крестиком. Для остальных проверок скачивания завершайте проход перед подтверждением. Возьмите серверный `playthrough_id` выдачи A из D1 и сравните с событием доставки. Клиентский UUID используется как ключ создания выдачи, серверный UUID нужен для файлов и повтора подтверждения.

```powershell
Assert-Room27Hash '<закрытая копия PDF из Файлов iPhone>' $baseline.pdf
$worker = 'https://room27-notify.marina-egereva.workers.dev'
$origin = 'https://egereva.github.io'
$issueA = ([guid]'<серверный UUID выдачи A из D1>').ToString()
$inviteA = ([guid]'<ID приглашения A из команды создания>').ToString()
$linkA = '<закрытый путь к gift-invitation.local для A>'

function Read-Room27Invite($link) {
  $url = [uri]((Get-Content -LiteralPath $link -Raw).Trim())
  if ($url.GetLeftPart([UriPartial]::Authority) -ne $origin -or
      $url.AbsolutePath -ne '/room-27/' -or $url.Fragment -cnotmatch '^#room27-gift=([A-Za-z0-9_-]{43})$') {
    throw 'Unexpected invitation URL'
  }
  $Matches[1]
}
function Send-Room27($method, $url, $credential, $body = $null) {
  $headers = @{ Origin = $origin }
  if ($credential) { $headers.Authorization = "Bearer $credential" }
  $options = @{ Method = $method; Uri = $url; Headers = $headers; MaximumRedirection = 0;
    UseBasicParsing = $true; TimeoutSec = 20; ErrorAction = 'Stop' }
  if ($null -ne $body) { $options.Body = $body; $options.ContentType = 'application/json' }
  try { Invoke-WebRequest @options }
  catch {
    if ($_.Exception.Response) {
      [pscustomobject]@{ StatusCode = [int]$_.Exception.Response.StatusCode; Headers = $_.Exception.Response.Headers }
    }
    else { throw 'Request failed without an HTTP response' }
  }
}
function Assert-Room27Assets($base, $issue, $credential, [int[]]$expectedStatus) {
  foreach ($kind in 'preview', 'certificate') {
    $result = Send-Room27 GET "$base/v1/gift/$issue/$kind" $credential
    if ($result.StatusCode -notin $expectedStatus) { throw "Unexpected $kind status: $($result.StatusCode)" }
    $contentType = $result.Headers['Content-Type'] -join ','
    if ($result.StatusCode -ne 200 -and $contentType -match '(application/pdf|image/png)') {
      throw "Unexpected binary content type on $kind denial"
    }
    if ($result.StatusCode -eq 200) {
      $expected = if ($kind -eq 'preview') { $baseline.png } else { $baseline.pdf }
      $mime = if ($kind -eq 'preview') { 'image/png' } else { 'application/pdf' }
      $stream = $result.RawContentStream
      $stream.Position = 0
      if ((Get-FileHash -InputStream $stream -Algorithm SHA256).Hash -ne $expected -or
          $contentType -ne $mime -or
          ($result.Headers['Cache-Control'] -join ',') -notmatch 'private.*no-store') {
        throw "Unexpected $kind bytes or headers"
      }
    }
    "$kind HTTP $($result.StatusCode)"
  }
}
$tokenA = Read-Room27Invite $linkA
$accessA = Send-Room27 POST "$worker/v1/gift/access" $tokenA
if ($accessA.StatusCode -ne 200) { throw 'A authorization failed' }
$sessionA = ($accessA.Content | ConvertFrom-Json).session
Assert-Room27Assets $worker $issueA $sessionA 200
Assert-Room27Assets $worker $issueA $null 401
Assert-Room27Assets $worker $issueA 'invalid-session-for-acceptance' 401
```

Сессия A понадобится при отзыве. Проведите проверку отзыва до истечения этой сессии. Разделение владельцев проверяется после восстановления с действующей сессией B и сохранённым UUID выдачи A.

Снимите строку доставки после фактического получения сообщения. Подставляйте только известный UUID выдачи. Повтор подтверждения выполняйте только после статуса `sent` и сверки фактического сообщения. При `sending` или `uncertain` сначала сверяйте Telegram и D1. Повтор должен вернуть `200`, `duplicate` и сохранённый результат доставки. Сверьте прежний `telegram_message_id` и отсутствие второго сообщения. Если UUID берётся из интерфейса или журнала, предварительно сверьте его с D1.

```powershell
npx.cmd wrangler d1 execute room27-db --remote --command "SELECT playthrough_id, invite_id, issued_at, confirmed_at, status, telegram_message_id FROM room27_gift_issues WHERE playthrough_id = '$issueA'" --json
function Assert-Room27Duplicate($issue, $credential) {
  $body = @{ playthroughId = $issue } | ConvertTo-Json -Compress
  $repeat = Send-Room27 POST "$worker/v1/gift/confirm" $credential $body
  if ($repeat.StatusCode -ne 200) { throw 'Expected HTTP 200 on repeat' }
  $response = $repeat.Content | ConvertFrom-Json
  if ($response.status -ne 'duplicate' -or $response.delivery -ne 'sent') {
    throw 'Expected an existing delivered confirmation'
  }
}
Assert-Room27Duplicate $issueA $sessionA
```

## 3. Отозвать доступ и снять оригиналы с выдачи

Непосредственно перед удалением с трафика заново прочитайте сохранённый манифест. Сверьте существующие локальные оригиналы и резервные копии обоих файлов. При любом расхождении остановите процедуру. Затем отзовите A и все вспомогательные приглашения по одному известному UUID. Проверьте прежний токен и прежнюю сессию до выкладки чистого Worker. Возврат `401` для ранее работавшей сессии подтверждает отзыв отдельно от снятия файлов. Сохраните историю D1.

```powershell
$baseline = Get-Content -LiteralPath $manifest -Raw | ConvertFrom-Json
Assert-Room27Hash $env:ROOM27_PRIVATE_PDF $baseline.pdf
Assert-Room27Hash $env:ROOM27_PRIVATE_PREVIEW $baseline.png
Assert-Room27Hash '<закрытый путь к резервной копии PDF>' $baseline.pdf
Assert-Room27Hash '<закрытый путь к резервной копии PNG>' $baseline.png

npx.cmd wrangler d1 execute room27-db --remote --command "UPDATE room27_gift_invites SET revoked_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE id = '$inviteA' AND revoked_at IS NULL"
npx.cmd wrangler d1 execute room27-db --remote --command "SELECT id, revoked_at FROM room27_gift_invites WHERE id = '$inviteA'" --json
(Send-Room27 POST "$worker/v1/gift/access" $tokenA).StatusCode # 401
Assert-Room27Assets $worker $issueA $sessionA 401
```

Проверьте чистый бандл той же ревизии в новом каталоге. Проверка ищет точные байты обоих оригиналов и Base64 во всех выходных файлах. Обычный deploy из той же рабочей копии использует пустой модуль приватных материалов. Сверьте, что новая чистая версия получила 100% трафика и прежние приватные UUID отсутствуют в активных версиях. Проверьте публичную игру, демо-PDF `200`, QA-вход `204` и отказ в получении обоих оригиналов с прежней сессией. Клиент Pages остаётся совместимым с публичным и QA-маршрутами чистого Worker.

```powershell
$env:ROOM27_CLEAN_BUNDLE = Join-Path $evidence ('clean-worker-' + [guid]::NewGuid())
npx.cmd wrangler deploy --dry-run --outdir $env:ROOM27_CLEAN_BUNDLE
if ($LASTEXITCODE) { throw 'Clean dry-run failed' }
@'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
const root = process.env.ROOM27_CLEAN_BUNDLE
const originals = [process.env.ROOM27_PRIVATE_PDF, process.env.ROOM27_PRIVATE_PREVIEW].map(path => readFileSync(path))
const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter(item => item.isFile())
if (!files.length) throw Error('Empty dry-run output')
for (const file of files) {
  const content = readFileSync(join(file.parentPath, file.name))
  if (originals.some(bytes => content.includes(bytes) || content.includes(bytes.toString('base64')))) {
    throw Error('Private bytes found in clean bundle')
  }
}
console.log(`Checked ${files.length} files in the clean bundle`)
'@ | node --input-type=module
if ($LASTEXITCODE) { throw 'Clean bundle check failed' }

npx.cmd wrangler deploy --tag room27-public
if ($LASTEXITCODE) { throw 'Clean deployment failed' }
npx.cmd wrangler deployments status --json
(Send-Room27 HEAD "$worker/v1/demo/certificate" $null).StatusCode # 200
$qaLink = Get-Content -LiteralPath '<закрытый путь к актуальному mobile-acceptance.local>' | Where-Object { $_ -match '^https://' } | Select-Object -First 1
if (([uri]$qaLink).Fragment -cnotmatch '^#room27-test=([A-Za-z0-9_-]{43})$') { throw 'Unexpected QA URL' }
(Send-Room27 POST "$worker/v1/demo/access" $Matches[1]).StatusCode # 204
Assert-Room27Assets $worker $issueA $sessionA 401
```

## 4. Удалить неактивные приватные версии и проверить URL

Перед каждым удалением сверьте `npx.cmd wrangler deployments status --json`, `npx.cmd wrangler versions list --json` и список сохранённых UUID. Удаляйте только подтверждённые приватные версии после снятия с трафика. Если происхождение версии неясно, остановитесь до сверки. Используйте полный UUID, никогда `latest`. Для API возьмите ID текущего аккаунта из Cloudflare и токен с полномочием `Workers Scripts Write` или другим указанным правом записи. Введите токен скрыто в локальном PowerShell. Проверьте операцию отдельно для каждого UUID. [Удаление версии по ID](https://developers.cloudflare.com/api/workers/versions/methods/delete/)

```powershell
$account = '<ID аккаунта Cloudflare>'
$version = [guid]'<полный UUID одной неактивной приватной версии>'
$apiToken = Read-Host 'Cloudflare API token' -AsSecureString
$apiCredential = [pscredential]::new('Cloudflare', $apiToken)
try {
  $apiHeaders = @{ Authorization = 'Bearer ' + $apiCredential.GetNetworkCredential().Password }
  $versionApi = "https://api.cloudflare.com/client/v4/accounts/$account/workers/workers/room27-notify/versions/$version"
  $deleted = Invoke-RestMethod -Method Delete -MaximumRedirection 0 -Headers $apiHeaders `
    -Uri $versionApi -ErrorAction Stop
  if ($deleted.success -ne $true) { throw 'Cloudflare did not confirm deletion' }
  $metadataStatus = try {
    (Invoke-WebRequest -Method Get -Uri $versionApi -Headers $apiHeaders -UseBasicParsing `
      -MaximumRedirection 0 -ErrorAction Stop).StatusCode
  } catch {
    if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode }
    else { throw 'Version verification failed without an HTTP response' }
  }
  if ($metadataStatus -ne 404) { throw "Unexpected version metadata status: $metadataStatus" }
  "Deleted version $version"
} finally {
  Remove-Variable apiHeaders,apiToken,apiCredential -ErrorAction SilentlyContinue
}
npx.cmd wrangler versions list --json
npx.cmd wrangler deployments status --json
$versionBase = 'https://' + $version.ToString().Substring(0, 8) + '-room27-notify.marina-egereva.workers.dev'
Assert-Room27Assets $versionBase $issueA $null @(401, 403, 404, 410)
Assert-Room27Assets $versionBase $issueA $sessionA @(401, 403, 404, 410)
```

Для каждого удалённого UUID проверьте исчезновение из списка версий и GET обоих файлов на сохранённом URL версии и всех известных алиасах. Также проверьте адрес с действовавшим UUID выдачи, связанным с каждой версией. Если адрес не разрешается в DNS, отдельно зафиксируйте именно этот результат вместо HTTP. Любой `2xx`, перенаправление или необъяснённый сетевой сбой требует разбирательства. При отказе API или сохранившейся версии этап не пройден. Успех API, исчезновение UUID и недоступный URL подтверждают удаление на уровне сервиса выдачи. Физическое стирание данных из внутренних систем Cloudflare остаётся неподтверждённым. [Хранение версий](https://developers.cloudflare.com/workers/versions-and-deployments/#version-retention)

## 5. Восстановить подарок и закрыть приёмку

Восстановите сборку из локальных оригиналов с тем же манифестом и ревизией. Запишите новый UUID Worker и проверьте трафик и версии с выключенными Version URLs. После восстановления снова проверьте `401` для токена A и сохранённой сессии A. Сверьте, что в D1 осталось прежнее значение `revoked_at`. URL удалённых версий проверьте повторно.

```powershell
Assert-Room27Hash $env:ROOM27_PRIVATE_PDF $baseline.pdf
Assert-Room27Hash $env:ROOM27_PRIVATE_PREVIEW $baseline.png
npm.cmd run check:private-bundle
if ($LASTEXITCODE) { throw 'Private dry-run failed' }
npm.cmd run deploy:private
if ($LASTEXITCODE) { throw 'Private deployment failed' }
npx.cmd wrangler deployments status --json
(Send-Room27 POST "$worker/v1/gift/access" $tokenA).StatusCode # 401
Assert-Room27Assets $worker $issueA $sessionA 401
```

Создайте и зарегистрируйте тестовое приглашение B по [порядку развёртывания](README.md#контролируемое-развёртывание-после-согласования) в отдельном каталоге. Выполните новое прохождение на iPhone. Повторите получение, проверку обоих хешей на авторизованных GET и сравнение PDF из «Файлов» с исходным манифестом. Проверьте, что действующая сессия B получает `404` на выдачу A и `200` на свою выдачу. Нажмите «Я скачала» и подтвердите новое фактическое сообщение с новым ID. Повтор запроса с UUID B должен вернуть `duplicate` без второй отправки. Сравните записи A и B в D1 и сохраните доказательство, что A сохранила исходные `issued_at`, `confirmed_at`, `status` и `telegram_message_id`, а B добавлена с отдельными UUID и `telegram_message_id`.

```powershell
$issueB = ([guid]'<серверный UUID выдачи B из D1>').ToString()
$tokenB = Read-Room27Invite '<закрытый путь к gift-invitation.local для B>'
$accessB = Send-Room27 POST "$worker/v1/gift/access" $tokenB
if ($accessB.StatusCode -ne 200) { throw 'B authorization failed' }
$sessionB = ($accessB.Content | ConvertFrom-Json).session
Assert-Room27Assets $worker $issueA $sessionB 404
Assert-Room27Assets $worker $issueB $sessionB 200
Assert-Room27Assets $worker $issueB $null 401
Assert-Room27Hash '<закрытая копия восстановленного PDF из Файлов iPhone>' $baseline.pdf
npx.cmd wrangler d1 execute room27-db --remote --command "SELECT playthrough_id, invite_id, issued_at, confirmed_at, status, telegram_message_id FROM room27_gift_issues WHERE playthrough_id IN ('$issueA', '$issueB') ORDER BY issued_at" --json
# После сверки фактического сообщения B и статуса sent
Assert-Room27Duplicate $issueB $sessionB
```

После успешной сверки отзовите B и оставшиеся тестовые приглашения тем же способом. До вручения проверьте отдельное приёмочное приглашение с `--final`. Отмените системное меню и скачайте тот же PDF до подтверждения. После «Я скачала» повторы должны вернуть `duplicate`, в том числе из второй сессии. Проверьте один `confirmed_at`, один `telegram_message_id` и одно фактическое сообщение. Оба файла должны вернуть `410` со старой и новой сессиями. После перезагрузки, нового прохождения, очистки хранилища и открытия в другом браузере должна быть доступна финальная карточка без повторной выдачи. Отзовите это приёмочное приглашение после проверки.

Для Юли подготовьте новый каталог вне клона и создайте отдельное финальное приглашение после приёмки. Команда с `--final` помечает запись как `once`. Для регистрации нужны применённая `0003`, проверенный SHA Pages и активный Worker с поддержкой `once`. Проверьте в D1 ID, срок, `issue_policy` записи и отсутствие выдачи по этому ID. Проверьте вход в чистом профиле до «Погнали!». Действующая ссылка сразу открывает начало полной игры. Передайте её Юле по закрытому каналу после завершения всех проверок.

```powershell
npm.cmd run create:gift-invite -- '<закрытый каталог финального приглашения>' '<будущий срок ISO 8601 с часовым поясом>' --final
$env:ROOM27_INVITE_SQL = '<закрытый путь к финальному gift-invitation.sql.local>'
npx.cmd wrangler d1 execute room27-db --remote --file $env:ROOM27_INVITE_SQL
```

На macOS запустите те же команды через `npm` и `npx`. Перед генерацией выполните `umask 077` и задайте срок с часовым поясом. `--file` получает закрытый путь к SQL-файлу. Держите `WRANGLER_WRITE_LOGS=false` для команд D1.

После регистрации любого приглашения `once` для отката используйте только версию Worker, которая сохраняет эту политику, либо чистую сборку для временного снятия файлов. Прежняя приватная тестовая версия обслуживает выдачу по прохождениям и может открыть оригиналы после подтверждения.

Гейт закрывается после физической приёмки A и B, сверки двух доставок с дедупликацией, проверки чистого бандла, удаления прежних приватных UUID, проверки их URL, сверки истории D1 и отдельной приёмки `once`. Сохраните UUID восстановленного Worker и данные для повторного снятия после вручения.
