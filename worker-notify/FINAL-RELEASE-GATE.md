# FINAL RELEASE GATE — жизненный цикл сертификата

Проведите весь цикл на контролируемом развёртывании до передачи финального приглашения. Для первой и восстановленной приватных сборок используйте тестовые приглашения A и B с политикой `per-playthrough`. Удалённая миграция, публикации, записи и отзывы приглашений, подтверждения с отправкой в Telegram и удаление версий выполняются после отдельного согласования. До согласования этот документ служит планом.

Текущая проверка production подтвердила две отправки Telegram по A. A остаётся действующим, приватная версия обслуживает трафик. Перед отзывом зафиксируйте фактические результаты физической проверки A, включая сохранённый PDF. Затем выполните этапы 3–5 и сохраните доказательства по B. Сверьте локальные оригиналы и резервные копии PDF и PNG с манифестом до каждого удаления приватной версии.

## 1. Подготовить оригиналы и первое развёртывание

В закрытом каталоге вне клона сохраните PDF, PNG и резервную копию обоих файлов. Доступ к каталогу и тестовым приглашениям ограничьте участниками приёмки. Команды ниже предназначены для PowerShell в `worker-notify/` с Node.js и Wrangler из lockfile. Подставьте свои закрытые пути. В журнал приёмки записывайте только SHA сборки, ID, даты, HTTP-статусы, результаты сравнений и доставки. Работайте без PowerShell transcript, отладочных логов запросов и публичных артефактов. Ссылки, Bearer, API-токен и содержимое файлов остаются в закрытом контуре.

```powershell
$env:ROOM27_PRIVATE_PDF = '<закрытый путь к оригинальному PDF>'
$env:ROOM27_PRIVATE_PREVIEW = '<закрытый путь к оригинальному PNG>'
$evidence = '<существующий закрытый каталог вне клона>'
$env:WRANGLER_WRITE_LOGS = 'false'
$manifest = Join-Path $evidence 'certificate-sha256.json'
if (!(Test-Path -LiteralPath $manifest)) {
  [ordered]@{
    pdf = (Get-FileHash -LiteralPath $env:ROOM27_PRIVATE_PDF -Algorithm SHA256 -ErrorAction Stop).Hash
    png = (Get-FileHash -LiteralPath $env:ROOM27_PRIVATE_PREVIEW -Algorithm SHA256 -ErrorAction Stop).Hash
  } | ConvertTo-Json | Set-Content -LiteralPath $manifest -Encoding utf8
}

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

Сверьте резервные копии через `Assert-Room27Hash` с `$baseline.pdf` и `$baseline.png`. Сохраните манифест вместе с резервной копией. Выполните [порядок первого развёртывания](README.md#контролируемое-развёртывание-после-согласования) с приглашением A. Приватный Worker публикуется `npm run deploy:private` после `npm run check:private-bundle`. Зафиксируйте SHA Pages, UUID версии, долю трафика и состояние Version URLs. Для всех версий с оригиналами ведите список полных UUID и адресов по формату Version URLs, включая известные алиасы. Учитывайте версии, создаваемые изменением секретов или настроек. Сохраняйте Version URLs выключенными. [Формат и настройки Version URLs](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/)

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

Непосредственно перед удалением с трафика заново прочитайте сохранённый манифест. Сверьте существующие локальные оригиналы и резервные копии обоих файлов. При любом расхождении остановите процедуру. Затем отзовите A и все вспомогательные приглашения по одному известному UUID. Проверьте прежний токен и прежнюю сессию до выкладки чистого Worker. Возврат `401` для ранее работавшей сессии подтверждает отзыв отдельно от снятия файлов. Очистка истории D1 в цикл не входит.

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
$qaLink = Get-Content -LiteralPath 'mobile-acceptance.local' | Where-Object { $_ -match '^https://' } | Select-Object -First 1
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

После успешной сверки отзовите B и оставшиеся тестовые приглашения тем же способом. До вручения проверьте отдельное приёмочное приглашение с `--final`: отмените системное меню и скачайте тот же PDF до подтверждения. После «Я скачала» повтор запроса должен вернуть `duplicate`, оба файла должны вернуть `410` со старой и новой сессиями. После нового прохождения и очистки хранилища доступна финальная карточка без повторной выдачи. Отзовите это приёмочное приглашение после проверки.

Для получателя подготовьте новый каталог вне клона и создайте отдельное финальное приглашение. Команда с `--final` помечает запись как `once`. Для регистрации нужны применённая `0003` и согласованные новые Worker и Pages. Проверьте в D1 ID, срок и `issue_policy` записи. Открытие действующей ссылки должно сразу привести к началу полной игры, без QA. Для проверки входа достаточно увидеть «Погнали!». Финальная ссылка передаётся по закрытому каналу после завершения всех проверок.

```powershell
npm.cmd run create:gift-invite -- '<закрытый каталог финального приглашения>' '<будущий срок ISO 8601 с часовым поясом>' --final
$env:ROOM27_INVITE_SQL = '<закрытый путь к финальному gift-invitation.sql.local>'
npx.cmd wrangler d1 execute room27-db --remote --file $env:ROOM27_INVITE_SQL
```

Гейт закрывается, когда подтверждены оба прохождения, физическая приёмка, обе реальные доставки с дедупликацией, чистый бандл, удаление всех прежних приватных UUID, недоступность их URL и сохранность истории D1. Для оставленного восстановленного Worker сохраняйте его UUID и данные для повторного снятия после вручения.
