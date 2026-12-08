# SCHOOLPOINT_LLM_ROUTER_TECH_SPEC.md

**Статус:** техническая спецификация для утверждения Product Owner
**Версия:** 1.0
**Среда исполнения:** DeepSeek Harness Desktop `0.2.2-rc.3`
**Владелец документа:** Product Owner (PO)
**Нормативный источник процесса:** `.ai/instructions/SCHOOLPOINT_AI_TEAM_PROTOCOL.md`

---

## Легенда

- `[ПОДТВЕРЖДЕНО]` — механизм подтверждён исходным кодом/документацией Harness `0.2.2-rc.3`; указан файл/API.
- `[ПРОЕКТНОЕ РЕШЕНИЕ]` — решение, принятое в рамках данной спецификации.
- `[ПРЕДПОЛОЖЕНИЕ]` — требует проверки на этапе реализации.
- `[ВОПРОС PO]` — требуется решение Product Owner.

---

## 1. Назначение и границы ответственности плагина

Плагин `SchoolPoint LLM Router` — Host-плагин DeepSeek Harness, который регистрирует **виртуальный провайдер** `schoolpoint-router` с одной виртуальной моделью `schoolpoint-default`.

Назначение:
- обеспечить единую точку маршрутизации всех LLM-запросов AI-команды SchoolPoint;
- направлять запросы в OpenRouter (только бесплатные модели `:free`);
- при исчерпании лимита OpenRouter или недоступности бесплатных моделей — автоматически переключаться на DeepSeek Account;
- блокировать платные модели OpenRouter до отправки запроса;
- вести бюджет DeepSeek: дневной лимит 5 CNY, месячный лимит 20 CNY, неприкосновенный остаток 2 CNY;
- при недоступности резерва или исчерпании бюджета — останавливать выполнение (fail-stop);
- не допускать циклических переключений и повторных списаний.

Границы:
- плагин не управляет выбором модели со стороны агентов (выбор отключён);
- плагин не изменяет протокол `SCHOOLPOINT_AI_TEAM_PROTOCOL.md` и полномочия ролей;
- плагин не подменяет Code Review, QA, Approval Gates;
- плагин не является заменой `dsh-llm-retry` и `dsh-cost-meter`; он взаимодействует с ними (раздел 6);
- плагин не гарантирует кассовую точность биллинга; он гарантирует, что **до отправки** резервного запроса бюджет проверен и зарезервирован.

---

## 2. Архитектура и место плагина в жизненном цикле LLM-запроса Harness

### 2.1. Выбранная точка расширения — собственный LLM-адаптер

`[ПОДТВЕРЖДЕНО]`
`dsh-llm` позволяет зарегистрировать собственный провайдерный адаптер:
- `ctx.llm.registerAdapter(providers: string[], adapter: LlmAdapter)` — файл `dsh-llm/src/index.ts`, строки 416–470;
- абстрактный класс `LlmAdapter` и обязательный метод `stream(options): AsyncIterable<StreamChunk>` — файл `dsh-llm/src/index.ts`, строки 218–340;
- `LlmRuntime.stream(options)` сначала пропускает запрос через waterfall `llm/stream`, затем вызывает `adapterCall.stream(options)` — файл `dsh-llm/src/index.ts`, строки 1183–1200.

Схема жизненного цикла:

```
agent-loop (dsh-agent-loop)
  -> prepareRequest (провайдер/модель фиксируются decision.selection)
  -> ctx.llm.stream(options)                          # options.provider = "schoolpoint-router"
       -> waterfall 'llm/stream'                      # dsh-cost-meter и др. обёртки
       -> adapterStream()
            -> SchoolPoint LLM Router.stream(options) # ЭТОТ ПЛАГИН
                 -> primary:  HTTP OpenRouter /chat/completions (stream)
                 -> fallback: HTTP DeepSeek  /chat/completions (stream)
                 -> возвращает единый AsyncIterable<StreamChunk>
  -> agent-loop собирает чанки в assistant/message
```

### 2.2. Почему выбран адаптер, а не обёртка `llm/stream`

`[ПОДТВЕРЖДЕНО]`
- Обёртка `llm/stream` находится **до** выбора адаптера и получает уже подготовленный `options`. Подменить `options.provider` нельзя: `prepareCall`/запрос уже связаны с конкретным адаптером (`dsh-llm/src/index.ts`, `PreparedDispatch`, строки 1224–1243).
- Вложенный вызов `ctx.llm.stream` из обёртки порождает повторный waterfall `llm/stream`, что ломает учёт `dsh-cost-meter` (он сам вводит `AsyncLocalStorage`-защиту от вложенных вызовов, см. `dsh-cost-meter/lib/billing-stream.js`).
- В адаптере точка перехвата максимально поздняя: плагин получает полностью собранный `options` и **сам** возвращает поток чанков. Агентский цикл не видит разницы между одним провайдером и внутренним failover.
`[ПОДТВЕРЖДЕНО]` `dsh-agent-loop/src/agent.ts` потребляет `for await (const chunk of stream)` и не проверяет, кто именно произвёл чанки.

### 2.3. Влияние на durable-лог

`[ПОДТВЕРЖДЕНО]`
Агентский цикл записывает в `assistant/message` источник `{ provider: request.provider, model: request.model }` — `dsh-agent-loop/src/agent.ts`, блок после успешного `finish`.

`[ПРОЕКТНОЕ РЕШЕНИЕ PO №5]`
В `assistant/message` фиксируется **только виртуальный** маршрут `schoolpoint-router/schoolpoint-default`.
Физические `provider/model` — фактический провайдер и модель — относятся **исключительно к аудиту Router**.
Запись физического `provider/model` в `assistant/message` не добавляется и не должна представляться как реализованный или обязательный механизм.

`[НЕ ПОДТВЕРЖДЕНО]`
Штатный API не подтверждает возможность записи физического маршрута в `assistant/message`: loop формирует `source` из `request.provider`/`request.model` (`dsh-agent-loop/src/agent.ts`), а `LlmAdapter.stream` не имеет механизма изменить этот `source`. Если PO потребует такой механизм, нужна отдельная доработка.

---

## 3. Контракты и API Harness, используемые плагином

| Контракт/API | Назначение | Источник |
|---|---|---|
| `ctx.llm.registerAdapter(providers, adapter)` | Регистрация виртуального провайдера | `dsh-llm/src/index.ts:416-470` |
| `adapter.providerInfo(provider)` | Метаданные провайдера | `dsh-llm/src/index.ts:223-231` |
| `adapter.providerRetryPolicy(provider)` | Политика retry для виртуального маршрута | `dsh-llm/src/index.ts:234-240` |
| `adapter.listModels(provider)` | Каталог виртуальных моделей | `dsh-llm/src/index.ts:268-277` |
| `adapter.resolveModel(provider, model)` | Метаданные виртуальной модели | `dsh-llm/src/index.ts:282-294` |
| `adapter.stream(options)` | Единственный обязательный метод — поток чанков | `dsh-llm/src/index.ts:315-319` |
| `StreamChunk` vocabulary | `block-start`, `text-delta`, `reasoning-delta`, `tool-call-delta`, `block-end`, `usage`, `finish` | `dsh-llm/src/types.ts:496-512` |
| `LlmFailure`/`LlmError` | Коды `RATE_LIMIT`, `QUOTA`, `ACCOUNT_QUOTA`, `AUTH`, `SERVER`, `TIMEOUT`, `TRANSPORT`, `EMPTY_RESPONSE`, `NO_ADAPTER` и др. | `dsh-llm/src/error.ts`, `dsh-llm/README.md` |
| `ctx.credentials.resolve(ref)` | Получение ключа OpenRouter из credential store/env | `dsh-llm-pi-ai/src/index.ts:213-228` |
| `deepseekAccount.resolveToken(url)` / `resolveDeepSeekAccountToken(ctx, endpoint)` | Получение account-токена DeepSeek | `dsh-llm-deepseek/src/credential.ts:44`, `dsh-deepseek-account/src/index.ts:454-470` |
| `dsh-llm-retry` / `agent/request-error` | Внешний retry, который плагин должен учитывать | `dsh-llm-retry/src/index.ts`, `dsh-agent-loop/src/agent.ts:555-567` |
| `providerRetryPolicy` schema | Позволяет `maxRetries: 0` (min 0) | `dsh-llm/src/retry-policy.ts:92` |

`[ПРЕДПОЛОЖЕНИЕ]`
Плагин, установленный в профиль, реализует адаптер как plain-объект с методами `providerInfo`, `providerRetryPolicy`, `listModels`, `resolveModel`, `prepareCall`, `stream`. Импорт классов `@deepseek-ai/dsh-llm` не обязателен: `registerAdapter` не проверяет `instanceof` в рантайме (типизация TypeScript). Это предположение требуется подтвердить на первом шаге Phase 2.

---

## 4. Алгоритм выбора основного и резервного провайдера

### 4.1. Виртуальный маршрут

`[ПРОЕКТНОЕ РЕШЕНИЕ]`
- Провайдер: `schoolpoint-router`.
- Модель: `schoolpoint-default`.
- `agent-default-model` (root Team Lead) и `dsh-tool-subagent.agentOptions` (все SubAgents) указывают на `schoolpoint-router/schoolpoint-default`.
- Агенты не выбирают модели: `subagent-model-selection-settings.enabled: false`, `dsh-tool-subagent.modelSelection: false`, `modelDiscovery: false`.

### 4.2. Внутренние маршруты плагина

`[ПРОЕКТНОЕ РЕШЕНИЕ]`
- **Primary**: OpenRouter.
  - конфигурация: `primaryApiKeyEnv: OPENROUTER_API_KEY`, `primaryBaseURL: https://openrouter.ai/api/v1`, `primaryModels` — доверенный allowlist, формируемый только из записей с подтверждённым статусом бесплатности и разрешением PO.
  - формат записи allowlist:
    ```json
    {
      "id": "openrouter/free",
      "freeClaim": true,
      "freeClaimSource": "openrouter_catalog:2026-11-18",
      "approvedByPo": true
    }
    ```
  - `id` — идентификатор модели; `freeClaim`/`freeClaimSource` — заявление о бесплатности и его источник; `approvedByPo` — подтверждение PO, разрешающее использование.
  - `freeClaim: true` **не является** самостоятельным доказательством бесплатности. Допуск к отправке даёт только `approvedByPo: true` при наличии подтверждённого `freeClaimSource`.
  - суффикс `:free` сам по себе не является пропуском; он лишь дополнительный признак, который всё равно должен быть подтверждён allowlist’ом.
  - Утверждённая PO primary-модель: `openrouter/free`.
  - `[ПОДТВЕРЖДЕНО]` Название `openrouter/free` не является гарантией бесплатности; маршрут допускается только при подтверждённом `freeClaimSource` и `approvedByPo: true`.
  - Порядок фиксации и проверки разрешения PO:
    1. PO утверждает запись allowlist (id, источник, дата) в профиле `cordis.patch.yml`.
    2. При загрузке плагин допускает только записи с `approvedByPo: true`, непустым `freeClaimSource` и уникальным `id`.
    3. Каждая загрузка фиксирует в аудите fingerprint allowlist (список id + источники + версия), чтобы изменение списка было наблюдаемым.
    4. `[НЕ ПОДТВЕРЖДЕНО]` Harness не предоставляет механизма криптографического/подписанного подтверждения конфигурации. Плагин технически не может отличить санкционированное изменение allowlist от несанкционированного.
  - Защита от незаметного расширения allowlist — организационная (контроль изменений `cordis.patch.yml` по протоколу и аудит fingerprint), а не криптографическая. Плагин гарантирует только fail-stop для неподтверждённых маршрутов.
- **Fallback**: DeepSeek Account.
  - конфигурация: `fallbackModel: deepseek-v4-pro`, endpoint `https://api.deepseek.com`.
  - токен запрашивается через `resolveDeepSeekAccountToken(ctx, 'https://api.deepseek.com')`.

### 4.3. Порядок работы `stream(options)`

1. Проверить `options.provider === 'schoolpoint-router'` и `options.model === 'schoolpoint-default'`; иначе вернуть `finish/error` с кодом `INVALID_REQUEST` без сети.
2. Выбрать primary-модель из доверенного allowlist `primaryModels`: запись обязана иметь `approvedByPo: true` и подтверждённый `freeClaimSource`. Запись без подтверждённого статуса бесплатности или без разрешения PO не допускается к отправке.
3. Отправить primary-запрос в OpenRouter.
4. Если primary вернул успешный поток — отдавать чанки наверх как есть.
5. Если primary завершился ошибкой, классифицировать её (раздел 5).
6. Для failover-допустимой ошибки — выполнить бюджетное резервирование DeepSeek (разделы 8–9).
   - резерв разрешён → отправить fallback-запрос в DeepSeek и отдавать его чанки;
   - резерв запрещён бюджетом/остатком → вернуть **исходную** primary-ошибку.
7. Если fallback тоже ошибся **до выдачи первого fallback-чанка** — вернуть **исходную** primary-ошибку; ошибку fallback зафиксировать в аудите и причине. Если fallback ошибся **после** выдачи первого fallback-чанка — вернуть ошибку fallback (раздел 14); primary-ошибку в этот момент уже нельзя подменять. Резерв в обоих случаях закрывается по автомату раздела 9.
8. Переключение обратно на OpenRouter в рамках одного запроса запрещено.

---

## 5. Таблица ошибок и условий запуска failover

| Код ошибки (OpenRouter) | Failover на DeepSeek | Обоснование |
|---|---|---|
| `RATE_LIMIT` | Да | Исчерпание лимита/rate limit OpenRouter |
| `QUOTA` | Да | Исчерпание квоты OpenRouter |
| `SERVER` | Да | Недоступность OpenRouter |
| `TIMEOUT` | Да | Недоступность/зависание OpenRouter |
| `TRANSPORT` | Да | Сетевой сбой до ответа |
| `EMPTY_RESPONSE` | Да | Пустой ответ primary |
| `AUTH` | Нет | Ошибка авторизации; не маскировать |
| `INVALID_CREDENTIAL` | Нет | Ошибка конфигурации ключа |
| `MISSING_CREDENTIAL` | Нет | Отсутствует ключ OpenRouter |
| `NO_ADAPTER` | Нет | Внутренняя ошибка конфигурации |
| `UNKNOWN_MODEL` | Нет | Платная/неизвестная модель; блок до сети |
| `INVALID_REQUEST` | Нет | Некорректный запрос |
| `CONTEXT_WINDOW_EXCEEDED` | Нет | Проблема размера запроса, а не провайдера |

Правила:
- Ошибки авторизации и конфигурации **не маскируются** failover’ом.
- Если fallback вернул любую ошибку — наверх уходит **первичная** ошибка; fallback-ошибка попадает в `cause`/аудит.
- Переключение DeepSeek → OpenRouter в рамках одного запроса запрещено.

---

## 6. Взаимодействие с `dsh-llm-retry`, исключение повторных и циклических переключений

`[ПОДТВЕРЖДЕНО]`
- `dsh-llm-retry` исполняет retry-политику провайдера на waterfall `agent/request-error` и повторяет **тот же** шаг с **тем же** `decision.selection` — `dsh-agent-loop/src/agent.ts:448-470, 555-567`.
- Retry-политика принадлежит адаптеру через `providerRetryPolicy(provider)` — `dsh-llm/src/index.ts:234-240`.

`[ПРОЕКТНОЕ РЕШЕНИЕ]`
1. Для виртуального маршрута `schoolpoint-router` плагин возвращает `providerRetryPolicy = { mode: 'normal', maxRetries: 0, retryableCodes: ['RATE_LIMIT'], backoff: {...} }`.
   - `maxRetries: 0` допустим схемой — `dsh-llm/src/retry-policy.ts:92`.
   - `[ПОДТВЕРЖДЕНО]` Полное отключение внешнего retry при `maxRetries: 0` подтверждено исходным кодом `dsh-llm-retry/src/index.ts`: в `recover()` для normal-режима выполняется `if (policy.mode === 'normal' && previousRetry >= policy.maxRetries) return next()`. При `maxRetries: 0` и начальном `previousRetry = 0` условие `0 >= 0` истинно, поэтому `next()` возвращается без retry.
2. Все повторные попытки и failover выполняются **внутри** `stream()` плагина.
3. Внутренний failover — строго один переход: `primary -> fallback`. Повторный вызов primary в рамках того же `stream()` запрещён.
4. Если primary вернул ошибку после того, как часть чанков уже была отдана, failover не выполняется: частичный поток необратимо виден модели. Такой сценарий завершается `finish/error` (fail-stop).
   `[ПРЕДПОЛОЖЕНИЕ]` Необходимо подтвердить, что на практике OpenRouter не отдаёт частичные чанки до терминальной ошибки; иначе failover возможен только до первого отданного чанка.

Таким образом исключаются:
- двойной retry (внутренний + внешний);
- цикл `OpenRouter -> DeepSeek -> OpenRouter`;
- повторный failover после частичного ответа.

---

## 7. Централизованная политика разрешённых моделей

`[ПРОЕКТНОЕ РЕШЕНИЕ]`
- Единственная точка правды — конфигурация плагина `SchoolPoint LLM Router`.
- Для OpenRouter допустимы **только** модели из доверенного allowlist `primaryModels`, у которых одновременно:
  - `freeClaimSource` подтверждён (источник зафиксирован и проверен);
  - `approvedByPo: true` (PO явно разрешил маршрут).
- `freeClaim`/`freeClaimSource` — заявление о бесплатности; самостоятельным доказательством не является.
- Неизвестный или неподтверждённый маршрут, а также маршрут без `approvedByPo: true` считается запрещённым.
- `[НЕ ПОДТВЕРЖДЕНО]` Техническая невозможность отличить санкционированное изменение allowlist от несанкционированного: Harness не имеет подписанной конфигурации. Контроль изменений — организационный (протокол, аудит fingerprint allowlist).
- Проверка выполняется **до отправки сети**:
  - при загрузке плагина — если в `primaryModels` есть запись без подтверждённого `freeClaimSource` или без `approvedByPo: true`, плагин не активируется (fail-fast);
  - в `stream()` — если выбранная модель не из allowlist или не подтверждена, запрос не отправляется, возвращается `INVALID_REQUEST` (fail-stop).
- Платные модели не могут быть выбраны агентами, потому что:
  - root-агент использует `agent-default-model = schoolpoint-router/schoolpoint-default`;
  - SubAgents наследуют тот же маршрут при `modelSelection: false`;
  - `subagent-model-selection-settings.enabled: false`.
`[ПРОЕКТНОЕ РЕШЕНИЕ]` Primary-модель зафиксирована PO: `openrouter/free`. Допуск — только при подтверждённом `freeClaimSource` и `approvedByPo: true` (разделы 4.2, 7).

---

## 8. Алгоритм бюджетного контроля DeepSeek

### 8.1. Параметры

| Параметр | Значение |
|---|---|
| `budget.dailyLimitCny` | 5 |
| `budget.monthlyLimitCny` | 20 |
| `budget.untouchableBalanceCny` | 2 |
| `budget.maxRequestCostCny` | 0.50 |
| `fallback.inputPriceCnyPerM` | подтверждённый тариф DeepSeek, CNY за 1M input-токенов |
| `fallback.outputPriceCnyPerM` | подтверждённый тариф DeepSeek, CNY за 1M output-токенов |
| `fallback.maxOutputTokens` | верхняя граница output-токенов fallback-модели |
| `balance.apiUrl` | `https://api.deepseek.com/user/balance` |
| `balance.field` | `total_balance` |
| `balance.currency` | CNY |

### 8.2. Учёт

Плагин ведёт собственный журнал фактических расходов DeepSeek (раздел 10) и реестр активных резервирований (раздел 9). Проверка бюджета **не полагается только на текущий баланс**: она опирается на:
- фактический расход за день/месяц по ledger;
- сумму активных резервирований;
- оценку стоимости предстоящего запроса;
- неприкосновенный остаток 2 CNY.

Формула допуска fallback:

```
reserveCost = estimatedUpperBoundCostCny

estimatedUpperBoundCostCny =
    promptTokens * inputPriceCnyPerM / 1_000_000
  + maxOutputTokens * outputPriceCnyPerM / 1_000_000

costCapAllowed =
  estimatedUpperBoundCostCny определена
  AND estimatedUpperBoundCostCny <= budget.maxRequestCostCny

allowed =
  costCapAllowed
  AND ledger.todayCost + ledger.activeReserveSum + reserveCost <= dailyLimitCny
  AND ledger.monthCost + ledger.activeReserveSum + reserveCost <= monthlyLimitCny
  AND (knownBalance - ledger.activeReserveSum - reserveCost) >= untouchableBalanceCny
```

Правила верхней границы:
- `reserveCost` обязан быть **верхней границей** фактической стоимости запроса. Использование `min()` или иной заниженной оценки запрещено.
- `[ПОДТВЕРЖДЕНО]` Полная цепочка передачи `max_tokens` в официальном DeepSeek adapter:
  - `stream(options)` получает `options.maxTokens` (поле `GenerateOptions.maxTokens`);
  - `dsh-llm-deepseek/src/serialize.ts:154` — `max_tokens: options.maxTokens ?? model?.maxTokens ?? connection.maxTokens`;
  - приоритет: `options.maxTokens` > `model.maxTokens` > `connection.maxTokens`.
- `[ПРОЕКТНОЕ РЕШЕНИЕ]` Router не вызывает официальный DeepSeek adapter для fallback, а формирует HTTP-запрос DeepSeek самостоятельно. Поэтому Router не полагается на приоритет официального адаптера и навязывает собственный жёсткий предел:
  - `effectiveMaxTokens = min(options.maxTokens ?? fallback.maxOutputTokens, fallback.maxOutputTokens)`;
  - в HTTP-тело fallback-запроса всегда передаётся `max_tokens = effectiveMaxTokens`;
  - вызывающая сторона не может обойти предел, передав больший `options.maxTokens`.
- Строгая валидация `fallback.maxOutputTokens`:
  - обязательное поле; должно быть **положительным целым числом**;
  - отсутствующее значение, `0`, отрицательное, дробное или некорректное значение — **fallback блокируется до отправки запроса**;
  - валидация выполняется при загрузке конфигурации (fail-fast) и повторно перед каждым fallback-запросом.
- Строгая валидация `effectiveMaxTokens`:
  - после вычисления проверяется, что `effectiveMaxTokens` — положительное целое число и `effectiveMaxTokens <= fallback.maxOutputTokens`; иначе fallback блокируется до отправки.
- Непосредственно перед отправкой HTTP-запроса проверяется фактическое значение `max_tokens` в теле запроса: оно должно быть строго равно `effectiveMaxTokens` и не превышать `fallback.maxOutputTokens`. При расхождении запрос не отправляется.
- `promptTokens` до отправки вычисляется по фактическому wire-формату DeepSeek Messages:
  - сериализация `messages`, `system`, `tools` — по правилам `dsh-llm-deepseek/src/serialize.ts`;
  - подсчёт токенов — консервативным методом, по умолчанию по правилам `dsh-token-meter/src/estimate.ts` (4 символа на токен + структурная надбавка);
  - полученная оценка **не является гарантированной верхней границей** до подтверждения токенизатора/метода PO.
- `[НЕ ПОДТВЕРЖДЕНО]` Конкретные тарифы DeepSeek и метод токенизации на момент финализации спецификации не подтверждены. Это предусловие включения fallback: до подтверждения PO тарифов и метода токенизации `estimatedUpperBoundCostCny` **не является гарантированной верхней границей**, и fallback блокируется до отправки запроса.
- Эвристика «4 символа на токен + коэффициент» (`dsh-token-meter/src/estimate.ts`) **не считается** гарантированной верхней границей без доказательства. Для гарантии требуется подтверждённый PO токенизатор/метод; до подтверждения fallback блокируется.

Семантика `knownBalance`:
- `knownBalance` — **текущий** баланс DeepSeek API Platform, полученный из `GET https://api.deepseek.com/user/balance`, поле `total_balance`, валюта CNY.
- Баланс должен относиться к **тому же аккаунту API Platform**, который используется для fallback-запросов DeepSeek.
- При проверке фиксируются: валюта (CNY), актуальность (timestamp получения), совпадение аккаунта. Недостоверный/устаревший баланс — **fallback блокируется**.
- Текущий баланс уже отражает все фактические расходы; повторно вычитать `ledger.monthCost` из `knownBalance` запрещено (это двойной учёт).
- Контроль дневного/месячного расхода ведётся отдельно по `ledger.todayCost` и `ledger.monthCost`.

`[ПРОЕКТНОЕ РЕШЕНИЕ]` Источник баланса зафиксирован PO: DeepSeek API Platform, `GET https://api.deepseek.com/user/balance`, поле `total_balance`. При отсутствии/недостоверности баланса fallback **запрещён** (fail-stop).

---

## 9. Атомарное резервирование средств для параллельных запросов

`[ПРОЕКТНОЕ РЕШЕНИЕ]`
Резервирование выполняется в оперативной памяти процесса через **последовательную асинхронную очередь** плагина (одна очередь на Host-процесс). Все запросы всех агентов (root + максимум 3 SubAgents) проходят через одну точку `stream()` плагина; Node.js исполняет JS в одном потоке, поэтому синхронная проверка и создание записи резерва в рамках одной очереди атомарны.

`[ПОДТВЕРЖДЕНО]`
- В Desktop-профиле все агенты и SubAgents исполняются внутри **одного** Host-процесса (`dsh-subagent` spawn/fork — in-process backend).
- Межпроцессная блокировка для ledger в текущем подтверждённом сценарии не требуется.

`[ПРОЕКТНОЕ РЕШЕНИЕ]`
Текущая архитектура — **строго однопроцессная**:
- Все операции с ledger выполняются в одном Host-процессе через in-process очередь.
- Многопроцессный режим **не реализуется и не включается** до отдельного решения PO и подтверждённого механизма межпроцессной атомарности.

Правила lock-файла:
1. При старте плагин создаёт собственный lock-файл `$DSH_HOME/storages/schoolpoint-llm-router/ledger.lock` через `fs.open(path, 'wx')` с записью `{ "instanceId": "<uuid>", "pid": <pid>, "hostname": "<host>", "createdAt": "<ISO>" }`.
2. Если lock-файл уже существует — эксклюзивный доступ не подтверждён; **fallback отключается** до ручного вмешательства PO.
3. Автоматическое удаление, переиспользование или перезапись чужого lock-файла **запрещены**.
4. `process.kill(pid, 0)` **не считается** достаточным доказательством завершения владельца; критерий `lockTtlMs` не используется.
5. Освобождение собственной блокировки выполняется только владельцем, создавшим её, после полного сброса/закрытия ledger.
6. При неизвестном владельце или невозможности подтвердить эксклюзивный доступ — fail-stop: fallback отключается до ручного вмешательства PO.

Запись резерва:

```json
{
  "reservationId": "uuid",
  "status": "PENDING",
  "agentId": "...",
  "sessionId": "...",
  "step": 12,
  "provider": "deepseek-account",
  "model": "deepseek-v4-pro",
  "estimatedUpperBoundCostCny": "<computed>",
  "createdAt": "ISO",
  "updatedAt": "ISO"
}
```

Порядок:
1. Захват очереди резервирования.
2. Проверка лимитов по разделу 8.2.
3. Если лимит не позволяет — резерв не создаётся; запрос не отправляется.
4. Создание `PENDING`-резерва.
5. Освобождение очереди.
6. Отправка fallback-запроса.

Состояния резерва (единый автомат для разделов 4.3, 9, 10, 14):

| # | Ситуация | Состояние резерва | Освобождение | Консервативная стоимость | Повторный запрос |
|---|---|---|---|---|---|
| S1 | HTTP-запрос гарантированно не передавался (`fetch()` не вызывался) | `RELEASED` | Да, сумма освобождается | Нет | Не выполняется |
| S2 | Передача началась, но неизвестно, получил ли провайдер запрос (`fetch()` вызван, сетевой сбой до ответа) | `CONSERVATIVE_SETTLED` | Нет | `estimatedUpperBoundCostCny` | Запрещён |
| S3 | Провайдер получил запрос, но ответ не поступил (соединение/ответ установлено, `usage` отсутствует) | `CONSERVATIVE_SETTLED` | Нет | `estimatedUpperBoundCostCny` | Запрещён |
| S4 | Получен ответ с достоверным `usage` | `SETTLED` | Только разница между `estimatedUpperBoundCostCny` и фактом | Нет, фиксируется фактическая стоимость | Не требуется |
| S5 | Ошибка после выдачи части fallback-чанков | при `usage` → `SETTLED`; без `usage` → `CONSERVATIVE_SETTLED` | Нет | При отсутствии `usage` — `estimatedUpperBoundCostCny` | Запрещён |

Правила:
- При любой неопределённости относительно получения запроса провайдером (S2, S3) резерв автоматически не освобождается.
- Повторный запрос после неопределённого результата (S2, S3, S5) запрещён.
- S1 освобождается, но повторный fallback в рамках того же `stream()` не выполняется.
- `PENDING` — промежуточное состояние с момента создания резерва до наступления S1–S5; сумма `PENDING` входит в `activeReserveSum`.

---

## 10. Учёт фактических расходов и корректировка резервов

`[ПРОЕКТНОЕ РЕШЕНИЕ]`
Фактический расход DeepSeek вычисляется из чанка `usage` (`dsh-llm/src/types.ts:496-512`) по формуле:

```
costCny = inputTokens * inputPriceCnyPerM / 1_000_000
        + outputTokens * outputPriceCnyPerM / 1_000_000
        + reasoningTokens * reasoningPriceCnyPerM / 1_000_000
```

Тарифы хранятся в конфигурации плагина; обновляются только по решению PO.
- Собственный ledger Router — **единственный авторитетный источник** для бюджетного контроля DeepSeek.
- `dsh-cost-meter` используется **только для отображения статистики**; его данные не участвуют в допуске fallback и не влияют на резервирование.

После завершения потока:
- резерв переводится в `SETTLED`, в ledger добавляется фактический `costCny`;
- разница между `estimatedUpperBoundCostCny` и фактической суммой освобождается автоматически;
- для `CONSERVATIVE_SETTLED` фактическая сумма принимается равной `estimatedUpperBoundCostCny` до ручной/автоматической сверки с балансом;
- если fallback-поток завершился ошибкой **после** выдачи хотя бы одного fallback-чанка агенту: при наличии `usage` резерв закрывается как `SETTLED`, при отсутствии `usage` — как `CONSERVATIVE_SETTLED` (раздел 9). Повторный запрос после неопределённого результата запрещён.

Ежедневная агрегация:
- `ledger.days["2026-11-18"].costCny`
- `ledger.months["2026-11"].costCny`
- `ledger.reservations` — активные резервы.

---

## 11. Восстановление состояния после перезапуска или аварийного завершения

`[ПРОЕКТНОЕ РЕШЕНИЕ]`
При старте плагин:
1. Читает ledger из `$DSH_HOME/storages/schoolpoint-llm-router/ledger.json`.
2. Все `PENDING`-резервы старше `reservationTtlMs` (по умолчанию 15 минут) переводит в `CONSERVATIVE_SETTLED` на сумму `estimatedUpperBoundCostCny` — консервативная трактовка: раз не зафиксирован `usage`, возможен фактический расход.
3. `PENDING`-резервы младше TTL оставляет активными.
4. Если ledger повреждён — перемещает его в `ledger.json.corrupt-<timestamp>`, **не создаёт** новый пустой ledger и **отключает fallback** до сверки и восстановления достоверного состояния бюджета (fail-stop). Возобновление расходов без сверки запрещено.

`[ПРЕДПОЛОЖЕНИЕ]` TTL 15 минут достаточен, поскольку максимальный таймаут одного LLM-запроса в Harness ограничен (`dsh-bash`/stream timeout); точное значение подтвердить на этапе реализации.

---

## 12. Хранение ledger и защита от повреждения данных

`[ПРОЕКТНОЕ РЕШЕНИЕ]`
- Путь: `$DSH_HOME/storages/schoolpoint-llm-router/ledger.json`.
- Формат: JSON, schemaVersion `1`.
- Запись:
  1. сериализация в `ledger.json.tmp`;
  2. `fsync` на файле;
  3. атомарный `rename` поверх `ledger.json`;
  4. `fsync` на каталоге.
- Повреждение:
  - при ошибке парсинга файл не перезаписывается, а переименовывается в `ledger.json.corrupt-<timestamp>`;
  - новый пустой ledger **не создаётся**; fallback отключён до ручной сверки/восстановления и решения PO;
  - возобновление расходов по пустому или непроверенному ledger запрещено.
- Секреты в ledger не хранятся.

---

## 13. Логирование, диагностика и аудит расходов

`[ПРОЕКТНОЕ РЕШЕНИЕ]`
- Основной канал: `ctx.logger` с префиксом `[schoolpoint-llm-router]`.
- События аудита — отдельный JSONL `$DSH_HOME/storages/schoolpoint-llm-router/audit.jsonl`:
  - `ROUTE_SELECTED { provider, model }`
  - `PRIMARY_FAILED { code, status, requestId }`
  - `FAILOVER_ALLOWED { reservationId, estimatedUpperBoundCostCny }`
  - `FAILOVER_DENIED { reason, code }`
  - `FAILOVER_FAILED { primaryCode, fallbackCode }`
  - `RESERVE_CREATED`, `RESERVE_SETTLED`, `RESERVE_RELEASED`
  - `BUDGET_EXCEEDED { limit }`
- Не логировать содержимое сообщений и ключи; логировать только коды, статусы, суммы, session/agent id.

---

## 14. Обработка ошибок и fail-stop

`[ПРОЕКТНОЕ РЕШЕНИЕ]`
- Primary-ошибка классифицируется по `LlmFailure.code`.
- Если failover не разрешён (раздел 5) или запрещён бюджетом — наверх уходит исходная primary-ошибка.
- Если fallback вернул ошибку **до** выдачи первого fallback-чанка — наверх уходит исходная primary-ошибка; fallback-ошибка сохраняется в `cause` и аудите.
- Если fallback вернул ошибку **после** выдачи хотя бы одного fallback-чанка — наверх уходит ошибка fallback (первичную ошибку OpenRouter возвращать уже нельзя: часть ответа fallback видна модели). Повторный запрос не выполняется; резерв закрывается по правилам раздела 10.
- `options.signal` пробрасывается в оба HTTP-запроса; при отмене — `finish/aborted`.
- Плагин никогда не подменяет ошибку успехом и не выполняет «тихий» выбор другого маршрута.

---

## 15. Конфигурация и интеграция с шестью ролевыми пресетами

### 15.1. Текущая конфигурация (сохраняется)

`[ПОДТВЕРЖДЕНО]`
- `~/.dsh/profiles/desktop/cordis.patch.yml`: `dsh-subagent.maxActiveSubagents: 3`; `agent-preset-registry`; `llm-pi-ai` OpenRouter-провайдеры; `mcp-manager.notion`; LSP; UI; `subagent-model-selection-settings`.
- Активные bundle-слои `~/.dsh/profiles/desktop/package.json`.
- `dsh-cost-meter` и `cc-safety-net` — остаются активными.

### 15.2. Изменения профиля (Phase 2, после утверждения спецификации)

1. Установить плагин `SchoolPoint LLM Router` **только в выделенный профиль AI-команды SchoolPoint** (Team Lead + пять SubAgents). В общих профилях Desktop Router не устанавливается.
2. В `cordis.patch.yml` выделенного профиля AI-команды:
   - `agent-default-model` → `{ provider: 'schoolpoint-router', model: 'schoolpoint-default' }`;
   - `subagent-model-selection-settings.enabled: false`;
   - добавить строку конфигурации плагина `schoolpoint-llm-router` (primary/fallback/budget).
   - `[ПОДТВЕРЖДЕНО]` Harness не поддерживает per-пресетный model route; поэтому ограничение областью применения достигается выделенным профилем, а не флагом в пресете.
3. В шести пресетах:
   - Team Lead (`sp-lead`): `dsh-tool-subagent` с `modelSelection: false`, `modelDiscovery: false`, `maxDepth: 1`; **без `agentOptions`**.
   - `[ПОДТВЕРЖДЕНО]` При отсутствии `agentOptions` и выключенном `modelSelection` SubAgent наследует provider/model родителя: `dsh-tool-subagent/src/model-selection.ts` (`requestedAgentOptions` возвращает `configured` = `undefined`, когда нет model-запроса) и `dsh-subagent/src/child-agent.ts:98-118` (`resolveChildAgentOptions` копирует provider/model родителя при отсутствии override).
   - Поэтому все пять SubAgents получают `schoolpoint-router/schoolpoint-default` автоматически; явный `agentOptions` не используется, чтобы не создавать второй источник маршрута.
   - PM/Analyst/QA/Docs/Developer: не содержат собственных LLM-маршрутов и не монтируют LLM-адаптеры.
4. Ни один пресет не монтирует `dsh-llm-*` и не даёт агентам инструмент выбора модели.

`[ПРОЕКТНОЕ РЕШЕНИЕ]` Router устанавливается только в выделенный профиль AI-команды SchoolPoint; в этом профиле `agent-default-model` изменяется на виртуальный маршрут. Общие профили Desktop не затрагиваются.

---

## 16. Тестовые сценарии и критерии приёмки

| № | Сценарий | Ожидание |
|---|---|---|
| 1 | OpenRouter доступен, `:free`-модель отвечает | Запрос уходит только в OpenRouter; fallback не вызывается |
| 2 | OpenRouter `RATE_LIMIT`/`QUOTA` | Failover на DeepSeek; в аудите `FAILOVER_ALLOWED` |
| 3 | OpenRouter `AUTH`/`INVALID_CREDENTIAL` | Без failover; исходная ошибка наверх |
| 4 | DeepSeek недоступен | Исходная primary-ошибка; `FAILOVER_FAILED` |
| 5 | Дневной лимит 5 CNY исчерпан | Failover запрещён; `BUDGET_EXCEEDED`; исходная primary-ошибка |
| 6 | Месячный лимит 20 CNY исчерпан | Failover запрещён |
| 7 | Остаток DeepSeek ≤ 2 CNY | Failover запрещён |
| 8 | Два параллельных запроса при остатке лимита 0.60 CNY (по 0.50) | Один резерв разрешён, второй запрещён |
| 9 | Сетевой обрыв после отправки fallback без `usage` | Резерв `CONSERVATIVE_SETTLED`; лимит не превышается |
| 10 | Перезапуск Harness с `PENDING`-резервом старше TTL | Резерв закрыт консервативно |
| 11 | Повреждённый ledger | Fallback отключён; исходная primary-ошибка |
| 12 | Платный `:free`-id в `primaryModels` | Плагин не активируется (fail-fast) |
| 13 | Агент пытается выбрать модель | Нет инструмента выбора; маршрут `schoolpoint-router` |
| 14 | Три SubAgents параллельно | `maxActiveSubagents: 3` сохранено; резервы согласованы |
| 15 | Глубина рекурсии | SubAgent не может создать вложенного SubAgent (`maxDepth: 1`) |

Критерии приёмки:
- ни один запрос не ушёл на платную OpenRouter-модель;
- ни один fallback не превысил дневной/месячный лимит и не тронул неприкосновенные 2 CNY;
- исходная primary-ошибка сохранена при неудачном fallback;
- циклических переключений нет;
- агентский цикл и durable-лог остаются корректными (виртуальный маршрут в логе сессии).

---

## 17. Ограничения, риски и решения PO

### 17.1. Архитектурные ограничения

- Штатный `dsh-llm-retry` не поддерживает cross-provider failover; поэтому failover реализуется **внутри** виртуального адаптера, а внешний retry отключается (`maxRetries: 0`).
- Обычная обёртка `llm/stream` **не является** безопасной точкой failover (см. 2.2).
- Баланс DeepSeek без подтверждённого источника не позволяет соблюсти «неприкосновенный остаток 2 CNY»; до решения PO fallback при отсутствии источника баланса отключается.
- Платные OpenRouter-модели блокируются на уровне конфигурации плагина; это не заменяет общего policy-движка Harness.

### 17.2. Риски

- Частичный стрим от primary до ошибки — failover невозможен (fail-stop).
- Взаимодействие с `dsh-cost-meter`: cost-meter видит виртуальный маршрут и используется только для отображения статистики; авторитетным источником бюджетного контроля DeepSeek является ledger Router.
- Резолвинг `@deepseek-ai/*` из профильного плагина: плагин должен работать без импорта классов (duck typing); требуется подтверждение на первом шаге Phase 2.
- Тарифы DeepSeek и OpenRouter `:free`-моделей могут меняться; обновление тарифов — только по решению PO.

### 17.3. Решения PO (внесены в документ)

| № | Параметр | Утверждённое решение | Отражено в разделах |
|---|---|---|---|
| 1 | Primary | OpenRouter `openrouter/free` (при подтверждённой гарантии бесплатности) | 4.2, 7 |
| 2 | Источник баланса | DeepSeek API Platform, `GET https://api.deepseek.com/user/balance`, поле `total_balance` | 8.1, 8.2 |
| 3 | Контроль стоимости | Консервативный расчёт по токенам + жёсткий лимит 0,50 CNY на запрос | 8.1, 8.2 |
| 4 | Область применения | Только AI-команда SchoolPoint: Team Lead + пять SubAgents | 15.2 |
| 5 | Фиксация маршрута | В `assistant/message` — только виртуальный маршрут `schoolpoint-router/schoolpoint-default`; физические `provider/model` — исключительно в аудите Router. Запись физического `provider/model` в `assistant/message` не подтверждена и не является обязательным механизмом | 2.3 |
| 6 | Учёт расходов | Собственный ledger Router — единственный источник истины для бюджетного контроля; `dsh-cost-meter` — только отображение статистики | 10, 17.2 |

Оставшиеся технические ограничения после решений PO:
- Механизм записи физического `provider/model` в `assistant/message` не подтверждён штатным API и не используется; физический маршрут фиксируется только в аудите Router (раздел 2.3).

---

## Приложение A. Схема архитектуры

```
┌────────────────────────────────────────────────────────────────┐
│                     DeepSeek Harness Desktop                    │
│                                                                │
│  agent-loop (root Team Lead + до 3 SubAgents)                   │
│     │ request {provider:'schoolpoint-router',                   │
│     │          model:'schoolpoint-default'}                     │
│     ▼                                                          │
│  dsh-llm.stream()                                              │
│     │ waterfall 'llm/stream' (dsh-cost-meter, ...)              │
│     ▼                                                          │
│  SchoolPoint LLM Router (LlmAdapter.stream)                    │
│     │                                                          │
│     ├─ 1) validate model/policy (only :free OpenRouter)        │
│     ├─ 2) primary: OpenRouter /chat/completions                │
│     │        └─ success -> yield StreamChunk                    │
│     ├─ 3) failover-eligible error?                             │
│     │        ├─ no  -> yield terminal error (primary)          │
│     │        └─ yes -> budget reserve DeepSeek                 │
│     │                    ├─ allowed -> DeepSeek /chat/completions
│     │                    │     └─ success -> yield StreamChunk  │
│     │                    └─ denied -> yield terminal error      │
│     └─ 4) audit + ledger settle                                │
│                                                                │
│  Ledger: $DSH_HOME/storages/schoolpoint-llm-router/            │
└────────────────────────────────────────────────────────────────┘
```

## Приложение B. Алгоритм failover

```
stream(options):
  if options.provider != 'schoolpoint-router'
     or options.model not in allowedVirtualModels:
     yield finish { kind:'error', failure:{ code:'INVALID_REQUEST' } }
     return

  if selected primary model not in allowedFreeModels:
     yield finish { kind:'error', failure:{ code:'UNKNOWN_MODEL' } }
     return

  primaryStream = callOpenRouter(options, primaryModel, options.signal)
  emittedAnyChunk = false

  for chunk in primaryStream:
      emittedAnyChunk = true
      if chunk.type == 'usage': record usage(primary)
      yield chunk

  if primary terminal finish reason != error:
      return

  failure = primary.finish.failure
  if failure.code not in FAILOVER_CODES:
      yield primary error finish
      return

  if emittedAnyChunk:
      // частичный ответ уже виден модели
      yield primary error finish
      return

  reserve = tryReserveDeepSeek(estimateCost(options))
  if reserve == null:
      yield primary error finish
      return

  try:
      fallbackStream = callDeepSeek(options, fallbackModel, reserve)
      for chunk in fallbackStream:
          if chunk.type == 'usage': record usage(fallback); settleReserve(reserve, actual)
          yield chunk
      if fallback terminal finish reason != error:
          return
      settleReserveOnError(reserve, fallback.finish.failure)
  catch fallbackError:
      settleReserveOnError(reserve, fallbackError)

  // резерв не выполнен — вернуть исходную primary-ошибку
  yield primary error finish
```

## Приложение C. Алгоритм бюджетного резервирования

```
tryReserveDeepSeek(estimatedCostCny):
  lockReservationQueue()

  actualDay  = ledger.days[today]
  actualMon  = ledger.months[month]
  activeSum  = sum(ledger.reservations where status == PENDING
                   or status == CONSERVATIVE_SETTLED)

  allowed =
     actualDay  + activeSum + estimatedCostCny <= dailyLimitCny
     actualMon  + activeSum + estimatedCostCny <= monthlyLimitCny
     knownBalance - actualMon - activeSum - estimatedCostCny
                   >= untouchableBalanceCny

  if not allowed:
      unlockReservationQueue()
      return null

  reserve = {
      reservationId: uuid(),
      status: 'PENDING',
      estimatedUpperBoundCostCny: estimatedCostCny,
      createdAt: now()
  }
  ledger.reservations.append(reserve)
  persistLedger()          // tmp + fsync + rename
  unlockReservationQueue()
  return reserve
```

---

## Заключение о технической реализуемости

Спецификация **технически реализуема** в DeepSeek Harness `0.2.2-rc.3` при следующих условиях:
- плагин реализуется как **собственный LLM-адаптер** через `ctx.llm.registerAdapter`;
- внешний retry для виртуального маршрута отключается через `providerRetryPolicy` с `maxRetries: 0`;
- бюджетный контроль и failover реализуются внутри плагина;
- все шесть решений PO внесены в раздел 17.3;
- сохраняются ограничения по неподтверждённым механизмам: бесплатность `openrouter/free`, тарифы и токенизация не являются подтверждёнными фактами;
- если бесплатность `openrouter/free`, тарифы или токенизация не подтверждены, Router применяет fail-stop и не продолжает работу на основании предположения;
- остальные технические ограничения явно описаны в документе (разделы 2.3, 8.2, 17.1, 17.2).

**Конец документа.**
