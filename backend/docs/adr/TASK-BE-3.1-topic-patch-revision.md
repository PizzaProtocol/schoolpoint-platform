# Тикет BE-3.1: Ревизия контракта PATCH /api/v1/program-grade-subjects/{subjectId}/topics/{id}

## Статус
Done — ревизия проведена, решение зафиксировано и утверждено в ADR-002.

**Статус решения:** утверждено (ADR-002 Accepted).

## Краткий вывод ревизии

**Эндпоинт `PATCH /api/v1/program-grade-subjects/{subjectId}/topics/{id}` не существует** (далее — `PATCH /topics/{id}`). Обновление темы реализовано только через `PUT /api/v1/program-grade-subjects/{subjectId}/topics/{id}`, который работает как полная замена (PUT-семантика), а не как частичное обновление.

### Проблемы текущего контракта:
1. `TopicUpdateRequest` требует обязательные поля `title` (`@NotBlank`) и `sortOrder` (`@NotNull`) — отсутствие любого из них → HTTP 400.
2. Опциональные поля `description` и `estimatedHours` при отсутствии в теле запроса десериализуются в `null` и затирают существующие значения в БД.
3. Метод `Topic.update()` не поддерживает presence-семантику — присваивает все поля без проверки, было ли поле передано в запросе.
4. JPA `save()` выполняет полную перезапись сущности.

**Вывод: partial update в текущем контракте НЕ поддерживается.**

## Принятое решение (см. ADR-002)

**Вариант A:** Расширяем существующий контракт — добавляем `PATCH /api/v1/program-grade-subjects/{subjectId}/topics/{id}` (далее — `PATCH /topics/{id}`) с presence-семантикой (по аналогии с `LessonPatchRequest` для уроков).

- `PUT /api/v1/program-grade-subjects/{subjectId}/topics/{id}` остаётся без изменений (обратная совместимость).
- Добавляется `PATCH /api/v1/program-grade-subjects/{subjectId}/topics/{id}` с DTO `TopicPatchRequest` с presence-флагами.
- Поля, отсутствующие в запросе, игнорируются (не меняются).
- Поля, present со значением `null`, очищаются.

## Таблица 1 — Поля, входящие в TopicUpdateRequest / TopicPatchRequest

| Поле | Тип | Обязательное в PUT | Поведение при отсутствии в PATCH | Partial update |
|------|-----|-------------------|----------------------------------|----------------|
| `title` | String | Да (`@NotBlank`) | Игнорируется (не меняется) | Да (в PATCH) |
| `description` | String | Нет | Игнорируется (не меняется) | Да (в PATCH) |
| `sortOrder` | Integer | Да (`@NotNull`) | Игнорируется (не меняется) | Да (в PATCH) |
| `estimatedHours` | Integer | Нет | Игнорируется (не меняется) | Да (в PATCH) |

## Таблица 2 — Поля сущности Topic, не входящие в DTO обновления

| Поле | Тип | Как изменяется |
|------|-----|----------------|
| `code` | String | Неизменяемо (не входит в DTO) |
| `status` | TopicStatus | Через отдельные эндпоинты |
| `visibilityScope` | VisibilityScope | Через `PATCH /api/v1/program-grade-subjects/{subjectId}/topics/{id}/visibility` |

## Смежные проблемы (вынесены отдельными пунктами, не решаются в этой задаче)

1. `Topic.update()` не поддерживает presence-семантику — нужен новый метод `patch()`.
2. JPA `save()` делает полную перезапись — при необходимости добавить `@DynamicUpdate` (оптимизация).
3. Документация `REST_API_SPECIFICATION.md` не содержит `PATCH /api/v1/program-grade-subjects/{subjectId}/topics/{id}` — добавить после реализации.

## Чек-лист DoD

- [x] Описание задачи обновлено с кратким выводом ревизии и принятым решением
- [x] ADR создан: `backend/docs/adr/002-topic-patch-partial-update.md`
- [x] Решение зафиксировано (Вариант A)
- [x] Код не изменялся (подтверждено: в рамках задачи вносились только изменения в документацию — ADR-002 и тикет BE-3.1)
