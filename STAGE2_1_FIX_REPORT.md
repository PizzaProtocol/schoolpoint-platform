# SchoolPoint — Этап 2.1: Исправление безопасности токенов приглашений

## Статус
Реализация завершена. Исправлены три блокирующих замечания из первичного аудита:
1. Несовместимость со старой колонкой `token` (NOT NULL в V3) — исправлено через V227
2. Несоответствие длины поля `token_hash` (255 в Entity vs 64 в миграции) — приведено к 64
3. Неоднозначный формат секретного ключа (Base64 + UTF-8 fallback) — заменено на строгий Base64

Тесты, сборка и миграции БД не запускались.

---

## 1. Какие проблемы из отчёта Stage 2 устранены

| Проблема | Статус | Как устранена |
|---|---|---|
| Plaintext токен сохраняется в БД вместо хеша | ИСПРАВЛЕНО | `InvitationService.createInvitation()` хеширует через `tokenHasher.hash()` и сохраняет через `setTokenHash()` |
| Метод `setToken()` не существует в сущности | ИСПРАВЛЕНО | Используется существующий `setTokenHash()` |
| `InvitationTokenHasher` не используется | ИСПРАВЛЕНО | `tokenHasher.hash()` вызывается при создании и валидации |
| Методы `findByToken()` / `findByTokenForUpdate()` не существуют | ИСПРАВЛЕНО | Заменены на `findByTokenHash()` / `findByTokenHashForUpdate()` |
| Входящий токен не хешируется перед поиском | ИСПРАВЛЕНО | Хешируется через `tokenHasher.hash()` перед каждым поиском |
| Секретный ключ не сконфигурирован | ИСПРАВЛЕНО | `schoolpoint.invitation.token.secret` в `application.yml` через env var |
| Несоответствие схемы БД и сущности | ИСПРАВЛЕНО | V226 добавляет `token_hash`, V227 делает `token` nullable, bootstrap обновлён |
| Длина поля `token_hash` не согласована | ИСПРАВЛЕНО | Entity и миграции приведены к `length = 64` / `VARCHAR(64)` |
| Неоднозначный формат секрета | ИСПРАВЛЕНО | Только строгий Base64, без UTF-8 fallback |
| Токен не возвращается создателю | ИСПРАВЛЕНО | `toResponse()` принимает и возвращает `rawToken` |

---

## 2. Изменённые файлы

### Основные изменения

| Файл | Изменение |
|---|---|
| `backend/src/main/java/ru/ildar/schoolpoint/onboarding/application/service/InvitationService.java` | Хеширование токена при создании, поиск по хешу при валидации, возврат raw token в ответе |
| `backend/src/main/resources/application.yml` | Добавлен `schoolpoint.invitation.token.secret: \${SCHOOLPOINT_INVITATION_TOKEN_SECRET:}` |
| `backend/src/main/resources/db/migration/V226__add_token_hash_column.sql` (новый) | Добавление колонки `token_hash VARCHAR(64)`, CHECK-констрейнт, индекс |
| `backend/src/main/resources/db/migration/V227__make_invitation_token_nullable.sql` (новый) | Делает старую колонку `token` nullable для совместимости с новым INSERT |
| `backend/db/bootstrap/schema_baseline.sql` | Добавлена колонка `token_hash`, CHECK-констрейнт, индекс; `token` сделан nullable |
| `backend/src/main/java/ru/ildar/schoolpoint/onboarding/domain/model/Invitation.java` | `tokenHash`: `length = 64`, `nullable = true` |
| `backend/src/main/java/ru/ildar/schoolpoint/onboarding/domain/security/InvitationTokenHasher.java` | Строгий Base64-декодирование без UTF-8 fallback |

### Обновления тестов (добавлены моки `InvitationTokenHasher`)

| Файл | Изменение |
|---|---|
| `.../onboarding/application/service/InvitationCreationTest.java` | Добавлен `@Mock InvitationTokenHasher`, `@BeforeEach` со stubbing |
| `.../onboarding/application/service/InvitationDuplicateProtectionTest.java` | Добавлен mock и stubbing `tokenHasher.hash()` |
| `.../onboarding/application/service/InvitationValidationServiceTest.java` | Добавлен mock и stubbing `tokenHasher.hash()` |
| `.../onboarding/application/service/InvitationUsernameGenerationTest.java` | Добавлен `@Mock`, `@BeforeEach` со stubbing |
| `.../onboarding/application/service/InvitationServiceConcurrencyTest.java` | Добавлен `@Mock`, `@BeforeEach` со stubbing |
| `.../onboarding/application/service/InvitationGroupWithoutEmailTest.java` | Добавлен `@Mock`, `@BeforeEach` со stubbing |
| `.../onboarding/application/service/InvitationExpirationPolicyTest.java` | Добавлен `@Mock InvitationTokenHasher tokenHasher` |

---

## 3. Как теперь генерируется, хешируется и сохраняется токен

### Генерация (`InvitationTokenGenerator.generate()`)
- `java.security.SecureRandom` (CSPRNG), 32 байта (256 бит энтропии), hex-кодирование
- **Файл:** `InvitationTokenGenerator.java`

### Хеширование (`InvitationTokenHasher.hash()`)
- HMAC-SHA-256, ключ из `schoolpoint.invitation.token.secret`
- Ключ декодируется строго из Base64 (ошибка при некорректном значении)
- Минимальная длина ключа: 32 байта после декодирования
- Результат: hex-представление 32-байтового хеша (64 символа)
- **Файл:** `InvitationTokenHasher.java`

### Сохранение (`InvitationService.createInvitation()`)
1. `rawToken = tokenGenerator.generate()`
2. `tokenHash = tokenHasher.hash(rawToken)`
3. `invitation.setTokenHash(tokenHash)` — сохраняется только хеш
4. `rawToken` передаётся в `toResponse(saved, rawToken)` для ответа создателю
5. **Никогда не сохраняется в БД**

---

## 4. Как выполняется поиск приглашения по входящему токену

1. Получается raw token из path variable
2. `tokenHash = tokenHasher.hash(token)`
3. Поиск через репозиторий:
   - `getInvitationDetails()` → `findByTokenHash(tokenHash)`
   - `acceptInvitation()` → `findByTokenHashForUpdate(tokenHash)` (с пессимистичной блокировкой)
   - `declineInvitation()` → `findByTokenHashForUpdate(tokenHash)` (с пессимистичной блокировкой)
4. Если не найден — `NotFoundException("Invitation not found")`

**Убраны вызовы:** `findByToken()` и `findByTokenForUpdate()`

---

## 5. Как загружается секретный ключ

| Аспект | Реализация |
|---|---|
| Свойство | `schoolpoint.invitation.token.secret` |
| Источник | Переменная окружения `SCHOOLPOINT_INVITATION_TOKEN_SECRET` |
| Конфигурация | `application.yml`: `${SCHOOLPOINT_INVITATION_TOKEN_SECRET:}` (нет дефолта) |
| Валидация | `@NotBlank` в `InvitationTokenProperties` + проверка ≥32 байт в `InvitationTokenHasher` |
| Формат | Строгий Base64, ошибка при некорректном значении (без UTF-8 fallback) |

---

## 6. Согласованность сущности, миграций и bootstrap-схемы

### Сущность `Invitation`
- `@Column(name = "token_hash", nullable = true, unique = true, length = 64)`

### Миграция V226
- `ADD COLUMN IF NOT EXISTS token_hash VARCHAR(64)`
- `CHECK (token_hash IS NULL OR token_hash ~ '^[a-f0-9]{64}$')`
- `CREATE UNIQUE INDEX uk_invitations_token_hash ON invitations (token_hash) WHERE token_hash IS NOT NULL`

### Миграция V227
- `ALTER TABLE invitations ALTER COLUMN token DROP NOT NULL` — позволяет INSERT новых записей без заполнения `token`

### Bootstrap схема
- `token VARCHAR(255)` (nullable)
- `token_hash VARCHAR(64)` с CHECK и частичным уникальным индексом

---

## 7. Совместимость с существующими приглашениями

### Что сохранено
- Старая колонка `token` не удалена, сделано nullable (V227)
- Старые миграции V3–V225 не изменены
- Существующие записи с plaintext токенами в `token` остаются нетронутыми

### Известное ограничение
- Существующие приглашения имеют `token_hash = NULL` — не будут найдены при поиске по хешу
- Требуется отдельная миграция данных `token` → `token_hash` (варианты А/Б/В описаны в предыдущем отчёте)
- Колонка `token` можно удалять только после подтверждённого переноса данных

---

## 8. Возврат исходного токена создателю

- При создании: `InvitationResponse` содержит поле `token` со значением `rawToken`
- В списке приглашений: `toResponse(invitation, null)` — токен не возвращается
- В деталях приглашения: `InvitationDetailsResponse` не имеет поля `token`
- Raw token не восстанавливается из БД

---

## 9. Проверки, подготовленные но не запускаемые

| Проверка | Причина |
|---|---|
| Компиляция backend | Ограничение задания |
| Юнит-тесты InvitationService | Ограничение задания |
| Миграция V226/V227 на тестовой БД | Ограничение задания |
| Старт приложения с секретом / без секрета | Ограничение задания |

---

## 10. Оставшиеся ограничения

1. **Нет автоматической миграции существующих plaintext-токенов** — требуется продуктовое решение
2. **Секретный ключ не задан в конфигурационных файлах** — только через env var
3. **Колонка `token` содержит plaintext для существующих записей** — удалить только после миграции данных
4. **Нет поддержки ротации ключей (`hashKeyId`)** — один постоянный секрет

---

## Итог

Все три блокирующих замечания устранены:
1. ✅ Колонка `token` made nullable (V227) — INSERT новых записей не упадёт
2. ✅ Длина `token_hash` приведена к 64 символам во Entity и миграциях
3. ✅ Строгий Base64 для секретного ключа без UTF-8 fallback

Stage 2.1 готов к повторной технической проверке. Этап 3 не начат.
