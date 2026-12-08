# Read-only аудит runtime-контракта пользовательского LLM-адаптера DeepSeek Harness

## 1. Среда и точная версия Harness

Целевая версия по утверждённой спецификации: DeepSeek Harness Desktop `0.2.2-rc.3`
(`.ai/specs/SCHOOLPOINT_LLM_ROUTER_TECH_SPEC.md:L5`).

Фактически установленный Desktop-archive:

- `/Applications/DeepSeek Harness.app/Contents/Resources/app.asar/package.json:L1-L29` — пакет `@deepseek-ai/dsh-desktop`, версия `0.2.2-rc.5`.
- `/Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh/desktop-runtime.json:L1-L5` — release version `0.2.2-rc.5`.
- `/Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh/package.json:L1-L4` — `@deepseek-ai/dsh-desktop-runtime`, версия `0.2.2-rc.5`.
- `/Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/package.json:L1-L4` — `@deepseek-ai/dsh-llm`, версия `0.2.2-rc.5`.

В корне проекта объявлены зависимости `0.2.2-rc.3` (`package.json:L1-L30`), а профиль Desktop содержит отдельные пакеты `0.2.2-rc.3` (`~/.dsh/profiles/desktop/package.json:L1-L17`), но эти манифесты не являются исходным кодом установленного runtime и не доказывают, что загружается `0.2.2-rc.3`.

В доступных locations не найдены исходники `@deepseek-ai/dsh-llm` версии `0.2.2-rc.3`. Найденные копии:

- установленный runtime: `0.2.2-rc.5` в `app.asar`;
- npm/npx cache: две копии `@deepseek-ai/dsh-llm` версии `0.2.2-rc.1` в `~/.npm/_npx/*/node_modules/@deepseek-ai/dsh-llm/package.json:L1-L4`.

Выводы о совместимости **не переносятся** с `rc.5` или `rc.1` на `rc.3`. Итоговый вердикт по целевой версии — `INSUFFICIENT EVIDENCE`.

## 2. Источники исследования: файлы, символы и диапазоны строк

Все пути ниже — внутренние пути установленного `app.asar` Desktop `0.2.2-rc.5`, если не указано иное.

- Вersion/bootstrap:
  - `app.asar/package.json:L1-L29`
  - `app.asar/dsh/desktop-runtime.json:L1-L5`
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/package.json:L1-L48`
- Registration:
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/src/index.ts:L408-L470`
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/lib/index.js:L1940-L1985`
- Adapter type/runtime class:
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/src/index.ts:L217-L318`
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/lib/index.js:L1770-L1861`
- Runtime dispatch:
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/src/index.ts:L975-L1030`
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/src/index.ts:L1078-L1142`
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/src/index.ts:L1174-L1208`
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/lib/index.js:L2420-L2470`
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/lib/index.js:L2500-L2525`
- `GenerateOptions`, `StreamChunk`, `LlmFailure`:
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/src/types.ts:L48-L66`
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/src/types.ts:L155-L185`
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/src/types.ts:L490-L508`
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/src/types.ts:L560-L606`
- Attribution:
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/src/attribution.ts:L25-L34`
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/src/attribution.ts:L74-L90`
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/src/index.ts:L41-L45`
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/lib/index.js:L2540`
- Errors:
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/src/index.ts:L81-L145`
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/src/error.ts:L17-L74`
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/src/adapter-failure.ts:L17-L29`
- Plugin module resolution:
  - `app.asar/dsh/node_modules/@deepseek-ai/cordis-plugin-loader/src/config/tree.ts:L181-L200`
  - `app.asar/dsh/node_modules/@deepseek-ai/cordis-plugin-loader/src/resolve.ts:L22-L40`
  - `app.asar/dsh/node_modules/@deepseek-ai/cordis-plugin-loader/src/resolve.ts:L66-L74`
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-app-boot/src/index.ts:L1242`
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh-app-boot/src/config-schema/collect.ts:L231`
- Official adapter guide in installed runtime:
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh/docs/user/develop/practice/llm-adapter.md:L9-L12`
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh/docs/user/develop/practice/llm-adapter.md:L52-L110`
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh/docs/user/develop/practice/llm-adapter.md:L112-L124`
  - `app.asar/dsh/node_modules/@deepseek-ai/dsh/docs/user/develop/practice/llm-adapter.md:L154-L189`

## 3. Фактический механизм `registerAdapter` (rc.5, справочно)

`ctx.llm` — это `LlmRuntime` (`app.asar/dsh/node_modules/@deepseek-ai/dsh-llm/src/index.ts:L369-L379`). `registerAdapter(providers, adapter)` объявлен как метод, принимающий `providers: string[]` и `adapter: LlmAdapter` (`L416`).

Фактическая проверка при регистрации:

- пустой массив `providers` отклоняется `LlmError(..., 'INVALID_ADAPTER')` (`src/index.ts:L423-L425`, `lib/index.js:L1951-L1953`);
- `prepareRoutes()` проверяет каждый route:
  - пустое имя → `INVALID_ADAPTER` (`src/index.ts:L452-L459`);
  - дубликат или уже занятый route → `DUPLICATE_ADAPTER` (`src/index.ts:L457-L459`);
  - вызывает `adapter.providerInfo(provider)` и проверяет `info.id === provider`, непустой `info.name` (`src/index.ts:L460-L463`, `lib/index.js:L1979-L1980`);
  - вызывает `adapter.providerRetryPolicy(provider)`; при `undefined` использует default через `resolveRetryPolicy` (`src/index.ts:L465-L466`, `lib/index.js:L1982`);
- dispose удаляет route'ы и эмитит событие (`src/index.ts:L426-L431`);
- `replace()` повторно валидирует полный набор route'ов (`src/index.ts:L436-L444`).

В приведённых регистрационных путях **не найдено** `instanceof LlmAdapter`, проверки прототипа или проверки цепочки наследования. Runtime использует структурный доступ к методам напрямую. Это подтверждено только для rc.5; для rc.3 NOT CONFIRMED.

Возможные ошибки регистрации: `INVALID_ADAPTER`, `DUPLICATE_ADAPTER`, `REGISTRATION_DISPOSED`. Дополнительно возможен обычный `TypeError`, если plain-object не реализует метод, который runtime вызывает напрямую; это не является обычным `LlmError` и не классифицируется как ошибка валидации регистрации.

## 4. Полный runtime-контракт адаптера (rc.5, справочно)

TypeScript-контракт `LlmAdapter` — abstract class с methods (`src/index.ts:L223-L318`):

| Метод | TypeScript-статус | Фактическое runtime-использование |
|---|---|---|
| `providerInfo(provider)` | concrete default `id/name` (`L229-L231`) | обязателен при `registerAdapter`/`replace` (`L460-L463`, `lib/index.js:L1979-L1980`) |
| `providerRetryPolicy(provider)` | concrete default `undefined` (`L238-L240`) | вызывается при каждой регистрации route (`L465-L466`, `lib/index.js:L1982`) |
| `imageRequestPricing(provider, model)` | concrete default `undefined` (`L251-L253`) | вызывается через `LlmRuntime.imageRequestPricing` (`src/index.ts:L696-L697`) |
| `imageRequestTarget(provider, model, image)` | concrete default preserving size (`L263-L265`) | вызывается через `LlmRuntime.imageRequestTarget` (`L707-L708`) |
| `listModels(provider)` | concrete default `Promise.resolve([])` (`L275-L277`) | вызывается catalog/GUI path через `LlmRuntime.listModels` (`L733-L748`) |
| `resolveModel(provider, model, signal?)` | concrete default identity (`L288-L294`) | вызывается при exact-model resolution (`L775-L790`) и внутри default `prepareCall` (`L305-L309`) |
| `prepareCall(provider, model, signal?)` | concrete default binding `resolveModel` + `stream` (`L305-L310`) | вызывается `LlmRuntime.prepareCall` (`L975-L983`) и `adapterStream` (`L1095`); agent loop вызывает `llm.prepareCall` (`dsh-agent-loop/src/agent.ts:L647-L658`) |
| `stream(options)` | **abstract**, единственный обязательный по TypeScript (`L312-L317`) | вызывается dispatch: `adapterCall.stream(options)` / `dispatch(...)` (`L1098`, `L1137`, `lib/index.js:L2432`, `L2460`) |

Runtime JavaScript-класс `LlmAdapter` содержит те же concrete defaults (`lib/index.js:L1776-L1861`). Plain object **не наследует** эти defaults: если он реализует только `stream()`, регистрация упадёт на `adapter.providerInfo` или `adapter.providerRetryPolicy`; при использовании catalog/capability путей потребуются остальные методы.

Для rc.5: plain-object совместим как форма значения, если он структурно реализует методы, вызываемые на конкретном пути. Наследование от `LlmAdapter` не требуется registration-кодом. Для rc.3 это NOT CONFIRMED.

## 5. Контракт `stream(options)` и `StreamChunk` (rc.5, справочно)

`GenerateOptions` (`src/types.ts:L564-L606`):

- обязательные поля: `provider: string`, `model: string`, `messages: RequestMessage[]` (`L565-L576`);
- опциональные: `reasoningEffort`, `system`, `tools`, `toolHistory`, `temperature`, `maxTokens`, `stop`, `signal`, `sessionId`, `purpose` (`L568-L605`);
- runtime передаёт fully assembled request; adapter должен honoring `options.signal` (`src/index.ts:L312-L317`, guide `llm-adapter.md:L112-L124`).

`stream(options)` возвращает `AsyncIterable<StreamChunk>` (`src/index.ts:L206`, `L317`). Допустимые chunk types (`src/types.ts:L496-L508`):

- `block-start`: `index`, `blockType`;
- `text-delta`: `index`, `text`;
- `reasoning-delta`: `index`, `text`;
- `tool-call-delta`: `index`, `id`, optional `name`, `argumentsDelta`;
- `block-end`: `index`, `block`;
- `usage`: `usage`;
- `finish`: `reason`, optional `replayState`.

`FinishReason` (`src/types.ts:L163-L172`): `stop`, `tool-calls`, `max-tokens`, `aborted` + `failure`, `error` + `failure`. `TokenUsage` начинается с обязательных `inputTokens` и `outputTokens` (`L182-L185`). Guide fixates key rules: block-start matched by block-end, index from 0, `finish` final, `usage` before `finish` (`llm-adapter.md:L104-L110`).

Completion/error handling in runtime:

- adapter selection, `prepareCall`, iterator construction and iteration errors are converted to terminal `finish` chunk (`src/index.ts:L1078-L1081`, `L1137-L1141`, `L1148-L1157`);
- `adapterFailureChunk` emits `finish` with `aborted` when signal aborted/code `ABORTED`, otherwise `error` (`L1202-L1208`, `lib/index.js:L2513-L2525`);
- if `iterator.next()` fails, runtime yields failure chunk and stops (`L1148-L1157`);
- if consumer/middleware fails after yield, failures remain thrown, not converted to adapter failure (`L1162-L1170`, `L1174-L1181`);
- no structural runtime validation of every chunk field is visible in shown adapterStream; source type declaration is TypeScript-level proof only.

Для rc.3 контракт stream NOT CONFIRMED.

## 6. Доступность attribution headers (rc.5, справочно)

`attributionHeaders(identity = APP_IDENTITY)` определён в `src/attribution.ts:L79-L90` и возвращает `{ 'user-agent': userAgent(identity) }`. `userAgent()` формирует `product/version (+url)` plus optional suffix (`L74-L77`). `APP_IDENTITY` формирует идентификатор из версии пакета and `DSH_USER_AGENT_SUFFIX` (`L53-L65`, `L39-L51`).

Функция экспортируется из главного point package: `export * from './attribution.ts'` (`src/index.ts:L41-L45`) and runtime export list includes `attributionHeaders` and `userAgent` (`lib/index.js:L2540`). Guide requires every provider HTTP request to merge `attributionHeaders()` and forward `options.signal` (`llm-adapter.md:L154-L189`); runtime class doc states same (`src/index.ts:L217-L221`, `lib/index.js:L1770-L1774`).

Однако доступность `@deepseek-ai/dsh-llm` внешнему profile plugin **не подтверждена**; см. §8. Эквивалентного `ctx` service для attribution в исследованных исходниках **NOT FOUND**. Для внешнего плагина readonly-fact:

- сама функция существует и экспортируется внутри bundled runtime rc.5;
- импорт из profile plugin требует resolvable package; proof availability absent;
- mandatory header in rc.5 contract: `user-agent`.

Для rc.3 доступность attribution headers NOT CONFIRMED.

## 7. Контракт ошибок (rc.5, справочно)

`LlmFailure` — serializable facts: `message`, `code`, optional `status`, `providerRetryAfterMs`, `requestId`, `offloadImages` (`src/types.ts:L48-L66`). `LlmError extends HarnessError`, constructor validates non-empty message/code and optional facts, stores frozen `failure` (`src/index.ts:L100-L134`). For provider-specific codes, `LlmError.fromFailure()` is the sanctioned path (`L136-L145`). Built-in codes and retry choices are in `src/error.ts:L17-L74`.

`normalizeLlmFailure()`:

- for non-`Error` throw wraps into `HarnessError(..., 'UNKNOWN')` (`adapter-failure.ts:L17-L20`);
- trusts own `failure`/`code` snapshots only when valid (`L21-L29`, `L41-L92`);
- code from foreign SDK errors degrades to `UNKNOWN` (`L105-L108`).

Runtime behavior:

- sync throw before iterator creation → terminal `finish` chunk (`src/index.ts:L1137-L1141`);
- rejected `prepareCall()` Promise → same path (`L1088-L1099`, `L1139-L1141`);
- error thrown inside AsyncIterable (`iterator.next()` rejection) → terminal `finish` chunk (`L1148-L1157`);
- ordinary `Error` may be thrown by adapter; runtime normalizes it at adapter boundary, but guide says adapters should throw `LlmError` with stable code (`llm-adapter.md:L154-L156`).

Для rc.3 error contract NOT CONFIRMED.

## 8. Доступность внутренних пакетов для профильного плагина

Profile loader imports bare plugin specifiers via `createResolve(this.ctx.baseUrl)` and then native `import(resolvedUrl)` (`cordis-plugin-loader/src/config/tree.ts:L181-L200`). `createResolve()` anchors ESM resolution in nearest ancestor with `package.json` relative to config `baseUrl` (`cordis-plugin-loader/src/resolve.ts:L22-L40`, `L66-L74`). `ctx.baseUrl` is set to the config file directory (`dsh-app-boot/src/index.ts:L1242`), and profile config collection uses `profile.dir/cordis.yml` (`dsh-app-boot/src/config-schema/collect.ts:L231`).

Desktop profile manifest lists dependencies but does **not** list `@deepseek-ai/dsh-llm` (`~/.dsh/profiles/desktop/package.json:L1-L17`). Directory `~/.dsh/profiles/desktop/node_modules/@deepseek-ai` contains bundled profile packages (`dsh-app-boot`, `dsh-lsp`, etc.) but no `dsh-llm` directory. Local Router plugin manifest declares no dependencies on DSH internal packages (`plugins/schoolpoint-llm-router/package.json:L1-L24`).

Поэтому для внешнего profile plugin импорт `@deepseek-ai/dsh-llm` (и других внутренних `@deepseek-ai/*`, не установленных в profile scope) **не подтверждён**. READ-ONLY conclusion: plugin package scope does not contain `dsh-llm`; no loader-provided alias/injection for it was found in reviewed source. Implementation must not assume availability.

Можно ли реализовать адаптер на standard JavaScript? Для rc.5 — structurally yes only if plugin provides all methods runtime calls on its execution paths and uses own header construction; but `attributionHeaders()` exact behavior can be reimplemented only from observed rc.5 source, not transferred to rc.3. Для rc.3 — NOT CONFIRMED.

## 9. Таблица результатов

| Проверяемое утверждение | Результат | Доказательство |
|---|---|---|
| Plain-object принимается runtime | NOT CONFIRMED для `0.2.2-rc.3`. Для `rc.5` справочно: registration использует структурный доступ к методам, `instanceof` не найден; plain-object должен предоставлять `providerInfo`/`providerRetryPolicy` | `app.asar/.../dsh-llm/src/index.ts:L416-L470`, `lib/index.js:L1948-L1985`; version mismatch `app.asar/dsh/desktop-runtime.json:L1-L5` |
| Наследование от LlmAdapter обязательно | NOT CONFIRMED для `0.2.2-rc.3`. Для `rc.5` registration code не проверяет прототип; TypeScript abstract class только type-level | `src/index.ts:L223-L318`, `L416-L470`, `lib/index.js:L1776-L1861`, `L1948-L1985` |
| Полный набор обязательных методов установлен | NOT CONFIRMED для `0.2.2-rc.3`. Для `rc.5`: registration — `providerInfo`, `providerRetryPolicy`; agent/stream path — `prepareCall`, `stream`; catalog/capability paths — `listModels`, `resolveModel`, image methods | `src/index.ts:L229-L317`, `L416-L470`, `L696-L708`, `L733-L748`, `L975-L983`, `L1083-L1142`; `dsh-agent-loop/src/agent.ts:L647-L658` |
| Контракт stream установлен | NOT CONFIRMED для `0.2.2-rc.3`. Для `rc.5`: `GenerateOptions`, `StreamChunk`, terminal finish/error behavior зафиксированы | `src/types.ts:L496-L508`, `L560-L606`; `src/index.ts:L1078-L1142`, `L1202-L1208` |
| Attribution headers доступны | NOT CONFIRMED для внешнего profile plugin и для `rc.3`. Для `rc.5`: function exists/exported, returns `user-agent`; import availability from plugin scope unproven | `src/attribution.ts:L74-L90`, `src/index.ts:L41-L45`, `lib/index.js:L2540`; plugin resolution `cordis-plugin-loader/src/config/tree.ts:L181-L200`; profile manifest `~/.dsh/profiles/desktop/package.json:L1-L17` |
| Внутренние пакеты доступны плагину | NOT CONFIRMED. В profile scope `dsh-llm` отсутствует; loader не показывает alias | `cordis-plugin-loader/src/resolve.ts:L22-L40`, `L66-L74`; `dsh-app-boot/src/index.ts:L1242`; `~/.dsh/profiles/desktop/package.json:L1-L17`; `plugins/schoolpoint-llm-router/package.json:L1-L24` |

## 10. Итоговый вердикт

`INSUFFICIENT EVIDENCE`

Обоснование:

- целевая версия — строго `0.2.2-rc.3`;
- установленный и доступный для чтения runtime — `0.2.2-rc.5` (`app.asar/package.json:L1-L29`, `dsh/desktop-runtime.json:L1-L5`);
- исходники `@deepseek-ai/dsh-llm@0.2.2-rc.3` не найдены; найденные rc.1/rc.5 source не являются доказательством для rc.3;
- поэтому совместимость plain-object, полный runtime-контракт, stream contract, attribution, errors и module availability для rc.3 не могут быть подтверждены;
- rc.5-facts зафиксированы как справочные и не должны использоваться для изменения архитектуры Router или Harness-конфигурации.

Работа остановлена после подготовки отчёта. К реализации Router и настройке Harness не переходил.
