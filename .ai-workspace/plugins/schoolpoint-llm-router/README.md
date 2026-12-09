# SchoolPoint LLM Router

Host-плагин DeepSeek Harness для AI-команды SchoolPoint.

Регистрирует виртуальный LLM-маршрут:
- provider: `schoolpoint-router`
- model: `schoolpoint-default`

Физически маршрутизирует запросы в OpenRouter:
- модель: `openrouter/free`
- endpoint: `https://openrouter.ai/api/v1/chat/completions`
- credential: `OPENROUTER_API_KEY` через Harness Credentials Service

Плагин использует штатный API `ctx.llm.registerAdapter` и собственный
OpenAI-compatible SSE-клиент на `fetch` без импорта `@deepseek-ai/*` или pi-ai.

## Текущий объём реализации

- Валидация виртуального маршрута.
- Получение API-ключа через `ctx.get('credentials').resolve('OPENROUTER_API_KEY')`;
  при отсутствии ключа — fail-stop без отправки запроса.
- Формирование OpenRouter `/chat/completions` запроса: `stream: true`,
  `stream_options.include_usage: true`, `max_completion_tokens` при наличии
  `options.maxTokens`.
- Обработка SSE и преобразование в Harness `StreamChunk`: `block-start`,
  `text-delta`, `reasoning-delta`, `tool-call-delta`, `block-end`, `usage`,
  `finish`.
- `usage` передаётся только при наличии достоверного usage-чанка;
  нулевое потребление не подставляется.
- Ошибки передаются как `finish` с `FinishReason` Harness.
- Фактическая upstream-модель фиксируется в логе Router.
- Формируется эквивалент `user-agent` из `attributionHeaders()` с проверкой
  `DSH_USER_AGENT_SUFFIX`.

## Не реализовано

DeepSeek fallback, бюджетирование, резервирование средств, Ledger,
автоматический retry поверх OpenRouter.
