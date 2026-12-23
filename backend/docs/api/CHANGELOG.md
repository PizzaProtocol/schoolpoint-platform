# Changelog API — SchoolPoint

Все изменения публичного API фиксируются здесь. API версиямируется по префиксу `/api/v1`.

## [unreleased] — 2026-12-20

### API версия
`1.0.0` (базовый URL `/api/v1`, см. OpenAPI-спецификации в `backend/docs/api/`).

### Новые поля `lessonsActualTotal` / `lessonsPlannedTotal`
Добавлены в `ProgramGradeSubjectResponse` и отражены в новой спецификации
`backend/docs/api/openapi-program-grade-subjects.yaml`:
- `GET /api/v1/programs/{programId}/subjects` — список предметов программы с агрегатами;
- `POST /api/v1/programs/{programId}/subjects` — добавление предмета с тем же DTO в ответе;
- `GET /api/v1/program-grade-subjects` — поиск с пагинацией; агрегаты считаются batch-запросом для текущего пользователя;
- `POST /api/v1/program-grade-subjects` и `PUT /api/v1/program-grade-subjects/{id}` — ответ обогащается агрегатами;
- `GET /api/v1/program-grade-subjects/{id}` — карточка назначения предмета; `currentUser.userId()` передаётся в расчёт агрегатов.

`lessonsActualTotal` — фактическое число уроков по не удалённым темам предмета: учитываются только не удалённые уроки (`isDeleted = false`) со статусами `DRAFT` и `PUBLISHED`; архивные (`ARCHIVED`) и удалённые уроки не включаются.
`lessonsPlannedTotal` — сумма эффективных целей по темам (`targetLessonsCount` темы → `user.defaultLessonsPerTopic` → fallback `5`).

### Новые эндпоинты
- `GET /api/v1/users/me/preferences` — возвращает настройки уроков текущего пользователя (`defaultLessonsPerTopic`).
- `PATCH /api/v1/users/me/preferences` — частично обновляет настройки уроков текущего пользователя (`defaultLessonsPerTopic`).

Оба эндпоинта описаны в `backend/docs/api/openapi-users-preferences.yaml` и реализованы в
`UserPreferencesController` (`GET`/`PATCH /api/v1/users/me/preferences`).

### Новое поле `targetLessonsCount`
Добавлено в `PATCH /api/v1/program-grade-subjects/{subjectId}/topics/{id}` (полное обновление темы, `TopicController.update`, `@PutMapping("/{id})` — в коде отражена как full-update через `PUT`; в спецификации задокументировано также для `PATCH`).

Поле присутствует в ответах тем:
- список тем — `GET /api/v1/program-grade-subjects/{subjectId}/topics` (в каждом элементе `content`);
- детали темы — `GET /api/v1/program-grade-subjects/{subjectId}/topics/{id}`.

Описано в `backend/docs/api/openapi-topics.yaml` (`TopicResponse.targetLessonsCount`) и
`backend/docs/api/openapi-topics-patch.yaml` (`TopicUpdateRequest.targetLessonsCount`).

### Семантика `null` / отсутствия поля

**`PATCH /users/me/preferences` (`UpdatePreferencesRequest.defaultLessonsPerTopic`):**
- Поле **обязательное** (`@NotNull`). Отсутствие поля в запросе → `400` (Bean Validation).
- Переданное `null` → отвергается Bean Validation (`@NotNull`) и Jackson (`StrictIntegerDeserializer` отвергает дробные/нецелые значения) → `400`.
- Допустимые значения: целое число `1..50`. Вне диапазона → `400`.
- В **ответе** `defaultLessonsPerTopic` никогда не `null`: если хранимая величина `null` (legacy-данные), сервис подставляет дефолт `5` (`UserSettingsService.DEFAULT_LESSONS_PER_TOPIC = 5`). Колонка БД `users.default_lessons_per_topic` — `INT NOT NULL DEFAULT 5` (миграция `V228`).

**`targetLessonsCount` (`TopicUpdateRequest` / `TopicResponse`):**
- `Integer` (nullable), диапазон `1..50`.
- **`null` (явно передано)** — «сбросить override»: тема использует `user.defaultLessonsPerTopic`, а если он тоже absent/`null` — константу `5` (`TopicTargetResolver.DEFAULT_TARGET_LESSONS`).
- **Отсутствие поля в запросе на full-update (`PUT`):** трактуется как `null` → сброс override к пользовательскому дефолту (полное замещение, не частичное слияние).
- **Отсутствие поля в запросе на presence-based `PATCH` (BE-3.4):** оставляет текущий override без изменений; presence-based `PATCH` для тем в текущем `main` ещё не реализован — см. раздел «Resolution rule».
- В **ответе** `targetLessonsCount` может быть `null` (нет override) или целым `1..50` (установлен override). Возвращается на всех GET-эндпоинтах тем (список и детали).

### Resolution rule (разрешение конфликтов / приоритеты)

**`targetLessonsCount` — эффективное количество уроков темы** (`TopicTargetResolver.effectiveTarget`, формула `topic.targetLessonsCount ?? user.defaultLessonsPerTopic ?? 5`):
1. **Topic override** — `topic.targetLessonsCount`, если не `null`, используется как эффективное значение (имеет наивысший приоритет).
2. **User default** — если `topic.targetLessonsCount == null`, используется `user.defaultLessonsPerTopic`, если не `null`.
3. **Константа fallback** — если оба значения `null`/`absent`, используется `5` (`TopicTargetResolver.DEFAULT_TARGET_LESSONS`).

**Приоритет при изменении дефолта пользователя:** смена `user.defaultLessonsPerTopic` через `PATCH /users/me/preferences` **не** затрагивает темы, у которых `topic.targetLessonsCount` задан (не `null`). Оверрайд темы сохраняет приоритет. Только сброс оверрайда темы в `null` заставляет её разрешаться к пользовательскому дефолту (или `5`).

**PATCH vs PUT для тем:**
- `PUT /topics/{id}` — full update: отсутствие `targetLessonsCount` трактуется как `null` (сброс override).
- Presence-based `PATCH /topics/{id}` (отсутствующее поле не меняет текущее значение, явно переданное `null` сбрасывает) задекларировано в ADR-001, но на момент записи presence-based `PATCH` для тем в `main` ещё не реализован (требуется PR #20 / BE-3.4); в `main` доступен только `PUT` с full-replacement семантикой.

### Ссылки
- `backend/docs/api/CHANGELOG.md` — данный файл.
- `backend/docs/api/openapi-users-preferences.yaml` — спецификация `GET`/`PATCH /users/me/preferences`.
- `backend/docs/api/openapi-topics.yaml` — спецификация тем, включая `targetLessonsCount` в `TopicResponse`.
- `backend/docs/api/openapi-topics-patch.yaml` — спецификация `PATCH`/`PUT` тем.
- `backend/docs/adr/001-topic-architecture.md` — ADR-001 (разделы «targetLessonsCount — Create Path Assumption» и «Effective target resolution rule»).
- `backend/src/main/java/ru/ildar/schoolpoint/education/controller/TopicController.java` — контроллер тем.
- `backend/src/main/java/ru/ildar/schoolpoint/education/domain/service/TopicTargetResolver.java` — правило разрешения `targetLessonsCount`.
- `backend/src/main/java/ru/ildar/schoolpoint/user/controller/UserPreferencesController.java` — контроллер предпочтений пользователя.
- `backend/src/main/java/ru/ildar/schoolpoint/user/service/UserSettingsService.java` — дефолт `5` для `defaultLessonsPerTopic`.
- `backend/src/main/resources/db/migration/V228__add_default_lessons_per_topic_to_users.sql` — колонка `users.default_lessons_per_topic`.
- `backend/src/main/resources/db/migration/V229__add_target_lessons_count_to_topics.sql` — колонка `topic.target_lessons_count`.

