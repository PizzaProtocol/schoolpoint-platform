# SchoolPoint — Этап 2: Аудит логирования исходных токенов приглашений

## Статус
Режим: READ-ONLY. Никаких изменений файлов и конфигурации не выполнено. Тесты, сборка и миграции не запускались.

---

## 1. Scope — проверенные компоненты и файлы

| Компонент | Файл | Проверено |
|---|---|---|
| InvitationController | `backend/src/main/java/ru/ildar/schoolpoint/onboarding/application/controller/InvitationController.java` | Да |
| InvitationService | `backend/src/main/java/ru/ildar/schoolpoint/onboarding/application/service/InvitationService.java` | Да |
| RequestContextEnricher (MDC uri) | `backend/src/main/java/ru/ildar/schoolpoint/config/logging/RequestContextEnricher.java` | Да |
| RequestLoggingFilter | `backend/src/main/java/ru/ildar/schoolpoint/config/logging/RequestLoggingFilter.java` | Да |
| MaskingMessageConverter | `backend/src/main/java/ru/ildar/schoolpoint/config/logging/MaskingMessageConverter.java` | Да |
| SensitiveDataMasker | `backend/src/main/java/ru/ildar/schoolpoint/config/logging/SensitiveDataMasker.java` | Да |
| ConsoleLayout | `backend/src/main/java/ru/ildar/schoolpoint/config/logging/ConsoleLayout.java` | Да |
| logback-spring.xml | `backend/src/main/resources/logback-spring.xml` | Да |
| logging.yml | `backend/src/main/resources/config/logging.yml` | Да |
| Reverse proxy / gateway / ingress | Не найдены в репозитории | Нет |
| APM / distributed tracing | Не найдены в репозитории | Нет |

---

## 2. Controller Audit — InvitationController

### Обработка `{token}` в URL

Все публичные endpoints принимают токен как `@PathVariable String token`:

| Endpoint | Метод | Токен в URL |
|---|---|---|
| `GET /{token}` | `getInvitation()` | Да, строка 83-89 |
| `POST /{token}/accept` | `acceptInvitation()` | Да, строка 98-106 |
| `POST /{token}/decline` | `declineInvitation()` | Да, строка 113-119 |

### Логирование входящих запросов

Контроллер **не содержит явных вызовов `log.`**. Токен передаётся в сервис без логирования на уровне контроллера.

### Токен в сообщениях об ошибках

Контроллер не включает токен в сообщения об ошибках. Все исключения (`NotFoundException`, `DuplicateException` и т.д.) содержат общие сообщения без деталей токена.

### Передача токена в сервисы

Токен передаётся в `InvitationService` как параметр метода. Сервис не логирует токен (подтверждено отсутствием вызовов `log.` в `InvitationService.java`).

---

## 3. Application Logging — логирование приложения

### RequestContextEnricher — MDC `uri` содержит полный путь с токеном

**Файл:** `backend/src/main/java/ru/ildar/schoolpoint/config/logging/RequestContextEnricher.java`

Строка 44: `MDC.put(URI, request.getRequestURI());`

`request.getRequestURI()` возвращает полный путь запроса, включая токен в path переменной. Например:
```
/api/v1/onboarding/invitations/abc123def456...
```

Это значение попадает в MDC под ключом `uri` и доступно всем appenders.

### RequestLoggingFilter — логирует метод + uri

**Файл:** `backend/src/main/java/ru/ildar/schoolpoint/config/logging/RequestLoggingFilter.java`

Строки 50-62: Логгирует `method` и `uri` из MDC:

```java
log.atInfo()
    .addMarker(LogMarkers.API)
    .addKeyValue("status", status)
    .addKeyValue("durationMs", duration)
    .log("{} {}", method, uri);
```

Сообщение `"{}" {}` с параметрами `method` и `uri` форматируется в строку вида:
```
GET /api/v1/onboarding/invitations/abc123def456...
```

### SensitiveDataMasker — не маскирует bare hex-токен в пути

**Файл:** `backend/src/main/java/ru/ildar/schoolpoint/config/logging/SensitiveDataMasker.java`

| Паттерн | Маскирует | Не маскирует |
|---|---|---|
| `token_kv` | `token=abc123` (key=value) | bare hex в пути URL |
| `BEARER_PATTERN` | `Bearer <token>` | bare hex в пути URL |
| `JWT_PATTERN` | JWT токены | hex-токены приглашений |

Токен приглашения — это 64-символьный hex-строка (32 байта). В URL он aparece как часть пути: `/api/v1/onboarding/invitations/<64-hex-chars>`. Паттерн `token_kv` требует `token=...`, что не совпадает с bare hex в path.

### logback-spring.xml — конфигурация appenders

| Appender | Маскирует message | Маскирует MDC `uri` |
|---|---|---|
| CONSOLE (dev) | `%maskedMsg` ✅ | Нет ❌ |
| CONSOLE (prod) | `%maskedMsg` ✅ | Нет ❌ |
| FILE | `%maskedMsg` ✅ | Нет ❌ |
| JSON_FILE | `LogstashEncoder` | `uri` из MDC напрямую ❌ |

**JSON appender** включает `uri` из MDC через `includeMdcKeyName` без какого-либо маскирования.

### Вывод по Application Logging

**Риск подтверждён.** Исходный токен приглашения попадает в логи приложения в двух местах:

1. **Текстовые логи (CONSOLE, FILE):** Через `RequestLoggingFilter`, который логирует `method + " " + uri`._URI содержит полный путь с токеном. `SensitiveDataMasker.maskTokenValue()` не маскирует bare hex-токен в пути (только `token=...`).

2. **JSON логи:** Поле `uri` из MDC записывается в JSON без маскирования.

---

## 4. Proxy/Gateway Audit

**Не найдены в репозитории.**

Поиск 수행ён по файлам: `nginx*`, `traefik*`, `*ingress*`, `Dockerfile*`, `docker-compose*`.

Инфраструктурные конфигурации (Nginx, Traefik, Kubernetes Ingress, API Gateway) отсутствуют в репозитории. Их логи доступа могут содержать полный URL с токеном в пути, но это не может быть подтверждено или опровергнуто на основе доступного кода.

---

## 5. APM/Tracing Audit

**Не найдены в репозитории.**

Поиск по зависимостям: `opentelemetry`, `micrometer.tracing`, `otel`, `apm`, `sentry`, `zipkin`, `jaeger`, `spring.cloud.sleuth`.

Никаких зависимостей или конфигураций APM/distributed tracing не обнаружено. Если они подключены внешним образом, их поведение не может быть проверено.

---

## 6. Findings — обнаруженные риски

### FINDING-1: Исходный токен попадает в HTTP access logs приложения

**Серьезность:** Высокая

**Описание:** Токен приглашения в формате hex (64 символа) передаётся как path переменная в URL. `RequestContextEnricher` помещает `request.getRequestURI()` в MDC под ключом `uri`. `RequestLoggingFilter` логирует этот URI в формате `GET /api/v1/onboarding/invitations/<token>`. `SensitiveDataMasker` не маскирует bare hex-токен в пути URL (только `token=...` patterns).

**Файлы:**
- `RequestContextEnricher.java`, строка 44: `MDC.put(URI, request.getRequestURI())`
- `RequestLoggingFilter.java`, строки 50-62: `.log("{} {}", method, uri)`
- `SensitiveDataMasker.java`, строка 72: `TOKEN_kv = Pattern.compile("(token\\s*=\\s*)\\S+")` — не совпадает с bare hex в пути

**Последствия:** Исходный токен приглашения записывается в текстовые логи приложения (CONSOLE, FILE) в открытом виде. При компрометации логов злоумышленник получает bezpośredni доступ к приглашениям.

### FINDING-2: Исходный токен попадает в JSON логи

**Серьезность:** Высокая

**Описание:** JSON appender (`LogstashEncoder`) включает поле `uri` из MDC через `includeMdcKeyName`. Значение `uri` содержит полный путь запроса с токеном. Маскирование не применяется к MDC значениям в JSON encodeре.

**Файлы:**
- `logback-spring.xml`, JSON appender: `includeMdcKeyName uri`
- `RequestContextEnricher.java`, строка 44: `MDC.put(URI, request.getRequestURI())`

**Последствия:** Токен доступен в JSON логах, которые могут передаваться в системы агрегации логов (ELK, Loki и т.д.).

### FINDING-3: Обратный прокси/шлюз не проверен

**Серьезность:** Средняя

**Описание:** Конфигурации Nginx, Traefik, Kubernetes Ingress, API Gateway отсутствуют в репозитории. Логи доступа инфраструктурного уровня могут содержать полный URL с токеном.

**Статус:** Требуется отдельная проверка инфраструктурного уровня.

### FINDING-4: APM/Tracing не проверен

**Серьезность:** Средняя

**Описание:** Конфигурации OpenTelemetry, Micrometer Tracing, Sentry и т.д. отсутствуют в репозитории. Если подключены внешним образом, они могут записывать полный URL с токеном в tracing spans.

**Статус:** Требуется отдельная проверка.

---

## 7. Final Verdict

**FAIL** — обнаружено логирование исходного токена в проверенной области.

### Обоснование

1. **Приложение логирует исходный токен в HTTP access logs.** `RequestContextEnricher` сохраняет `request.getRequestURI()` (содержащий токен в пути) в MDC. `RequestLoggingFilter` записывает этот URI в лог. `SensitiveDataMasker` не маскирует bare hex-токен в пути URL.

2. **JSON логи содержат токен в поле `uri`.** `LogstashEncoder` включает MDC `uri` без маскирования.

3. **Инфраструктурный уровень и APM не проверены.** Их конфигурации отсутствуют в репозитории.

### Рекомендации (не реализовывать в рамках этого задания)

1. Маскировать токен в URL перед логированием (например, заменять path переменную на `<token>` в `RequestContextEnricher` или `RequestLoggingFilter`).
2. Расширить `SensitiveDataMasker` для маскировки bare hex-токенов длиной 64 символа в путях URL.
3. Исключить поле `uri` из JSON логов или применять к нему маскирование.
4. Проверить инфраструктурный уровень (reverse proxy, gateway, ingress) на наличие логирования полного URL.
5. Проверить APM/tracing системы на запись полного URL в tracing spans.

---

## 8. Ограничения

- Инфраструктурные конфигурации (reverse proxy, gateway, ingress) отсутствуют в репозитории и не проверены.
- APM/tracing конфигурации отсутствуют в репозитории и не проверены.
- Фактическое применение к production среде не проверено.
- Тесты, сборка и миграции не запускались.
- Никаких изменений кода и конфигурации не выполнено.

---

**Отчёт подготовлен для независимой проверки. Stage 2 не принимается самостоятельно.**
