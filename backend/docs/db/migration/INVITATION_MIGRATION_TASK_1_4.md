# Task 1.4 — Миграция модели приглашений (SchoolPoint)

## Обзор

Реализована согласованная стратегия миграции модели приглашений для существующих и новых баз данных.
Исторические миграции не изменяются. Новые корректирующие миграции приводят данные и ограничения
в соответствие с целевой бизнес-моделью.

## Созданные файлы

| Файл | Назначение |
|------|------------|
| `backend/src/main/resources/db/migration/V2024_12_04_01__fix_invitation_data_after_v224.sql` | Валидация и нормализация данных приглашений после исторических миграций |
| `backend/src/main/resources/db/migration/V2024_12_04_02__align_invitation_constraints.sql` | Выравнивание ограничений таблицы `invitations` с целевой моделью |
| `backend/db/bootstrap/apply_baseline.sh` | Скрипт применения миграций до базовой версии 2024.12.3.1 |
| `backend/db/bootstrap/README.md` | Процедура чистой установки иbootstrap-артефакт |
| `backend/docs/db/migration/INVITATION_MIGRATION_TASK_1_4.md` | Эта документация |

## Версии миграций

Фактический порядок Flyway:

```
V222 → V224 → V225 → V2024_12_03_01 → V2024_12_04_01 → V2024_12_04_02
```

Новые миграции имеют версии `V2024_12_04_01` и `V2024_12_04_02`.

## V2024_12_04_01__fix_invitation_data_after_v224.sql

### Назначение

Валидирует и нормализует существующие данные приглашений без удаления записей
и без перезаписи исторических счётчиков использования.

### Проверяемые поля

- `invitation_type` — должен быть `TRIAL` или `REGISTRATION`
- `invitation_mode` — должен быть `PERSONAL` или `GROUP`
- `target_role` — должен быть `STUDENT`, `TEACHER`, `PARENT` или `ADMIN`
- `status` — должен быть одним из `CREATED`, `ACTIVE`, `EXHAUSTED`, `EXPIRED`, `REVOKED`, `PENDING`, `ACCEPTED`, `DECLINED`

### Проверяемые бизнес-правила

- **TRIAL**: `trial_duration_days` должен быть в диапазоне 1–90
- **REGISTRATION**: `trial_duration_days` должен быть `NULL`
- **GROUP**: `max_usages` должен быть не-null и ≥ 1
- **PERSONAL**: `max_usages` должен быть `NULL` (одноразовое использование)
- **PERSONAL**: `current_usages` должен быть 0 или 1; значения > 1 приводят к остановке миграции
- `current_usages` ≥ 0; для GROUP: `current_usages ≤ max_usages`

### Безопасные нормализации (не изобретают значения, не перезаписывают историю)

- `PENDING` → `ACTIVE` (выравнивание legacy-статуса)
- PERSONAL с не-null `max_usages` → `max_usages := NULL`
- REGISTRATION с не-null `trial_duration_days` → `trial_duration_days := NULL`

### Контролируемая остановка

Миграция останавливается с `RAISE EXCEPTION` если:
- Любое enum-значение не попадает в допустимое множество
- TRIAL имеет недопустимое или отсутствующее `trial_duration_days`
- GROUP имеет отсутствующий или некорректный `max_usages`
- `current_usages` отрицателен, NULL, или превышает `max_usages` для GROUP
- PERSONAL имеет `current_usages > 1` (историю использования перезаписывать нельзя)

Приглашения не удаляются.

## V2024_12_04_02__align_invitation_constraints.sql

### Назначение

Приводит ограничения таблицы `invitations` в соответствие с целевой моделью.

### Разрешаемый конфликт target_role

- **V222** создаёт `chk_invitations_target_role CHECK (target_role IN ('STUDENT', 'TEACHER'))` — только две роли.
- **V224 / V2024_12_03_01** создаёт `chk_target_role CHECK (target_role IN ('STUDENT', 'TEACHER', 'PARENT', 'ADMIN'))` — четыре роли.
- Если оба ограничения présentes, узкое ограничение V222 блокирует `PARENT` и `ADMIN`.
- Миграция удаляет `chk_invitations_target_role`, если оно всё ещё существует.

### Ограничения, которые создаются (если отсутствуют)

- `chk_invitation_type` — `invitation_type IN ('TRIAL', 'REGISTRATION')`
- `chk_invitation_mode` — `invitation_mode IN ('PERSONAL', 'GROUP')`
- `chk_target_role` — `target_role IN ('STUDENT', 'TEACHER', 'PARENT', 'ADMIN')`
- `chk_invitation_status` — все валидные статусы жизненного цикла (включая legacy)
- `chk_email_personal_required` — PERSONAL требует `email IS NOT NULL`; GROUP — email опционален
- `chk_trial_duration_consistency` — TRIAL требует 1–90, REGISTRATION требует NULL
- `chk_max_usages_mode_consistency` — GROUP требует max_usages ≥ 1, PERSONAL требует NULL
- `chk_current_usages_nonneg` — `current_usages >= 0`
- `chk_current_usages_not_exceed_max` — для GROUP `current_usages <= max_usages`
- `chk_current_usages_personal_limit` — для PERSONAL `current_usages <= 1`

### Проверка перед добавлением ограничений

Перед добавлением `chk_email_personal_required` проверяется, что у всех PERSONAL-приглашений
есть email. Если есть PERSONAL без email — миграция останавливается с диагностикой.

### Nullability и значения по умолчанию

- `email` — `DROP NOT NULL` (GROUP-приглашения могут не иметь email)
- `invitation_type`, `invitation_mode`, `target_role` — `SET NOT NULL`
- `current_usages` — `SET NOT NULL DEFAULT 0`

### Ограничения, которые НЕ трогаются

- Ограничения, не относящиеся к модели приглашений, остаются без изменений.
- Целевые бизнес-ограничения не ослабляются.

## Bootstrap-артефакт для чистой БД

Размещён в `backend/db/bootstrap/`:

- `apply_baseline.sh` — применяет все миграции из `db/migration` в порядке версий
  до и включая `V2024_12_03_01__update_invitation_model.sql`
- `README.md` — полная процедура чистой установки

### Процедура чистой установки

1. Создать пустую PostgreSQL базу.
2. Запустить `./apply_baseline.sh` — применяются все исторические миграции до 2024.12.3.1.
3. Выполнить `flyway baseline -version=2024.12.3.1`.
4. Выполнить `flyway migrate` — применяются только `V2024_12_04_01` и `V2024_12_04_02`.
5. (Опционально) `pg_dump -s` для получения статического schema-артефакта.

Конфигурация Flyway: `baseline-on-migrate: false`, `validate-on-migrate: false`,
`locations: classpath:db/migration`. Автоматический baseline и validate не используются.

## Восстановление существующих баз данных

### Состояние A: V222-only или V222 + failed V224

V224 ожидает новые колонки, которых нет после V222.

**Поддерживаемая процедура:**

1. **Проверить наличие legacy-колонок** `mode`, `max_uses`, `used_count`, `type`.
2. **Создать отсутствующие целевые колонки:**
   - `invitation_mode VARCHAR(20)`
   - `max_usages INTEGER`
   - `current_usages INTEGER`
3. **Перенести значения из legacy-колонок:**
   - `invitation_mode` — из `mode`
   - `max_usages` — из `max_uses` (только для GROUP)
   - `current_usages` — из `used_count`
4. **Не подменять** неизвестные и противоречивые значения предположениями.
5. **Перед повторным запуском V224** проверить все её будущие NOT NULL и CHECK-ограничения,
   включая `invitation_type`, `target_role` и ограничения использования.
6. **Учесть конфликт ограничений** `target_role` (V222 vs V224).
7. **Только после успешной предварительной проверки** разрешить повторный запуск V224 через Flyway.

Исторические миграции не изменяются.

### Состояние B: V222 + V224 без V2024

V224 удалила legacy-колонки, необходимые ожидающей V2024.

**Поддерживаемый путь — восстановление legacy-атрибутов из резервной копии БД до V224:**

1. Сопоставлять записи по `invitations.id`.
2. Восстанавливать только отсутствующие legacy-атрибуты.
3. Не перезаписывать актуальные данные целиком.
4. Для новых записей без соответствия в бэкапе использовать только явно документированные
   и достоверные преобразования из актуальных целевых данных.
5. Если восстановить значение достоверно невозможно — остановить процедуру с диагностикой.
6. После восстановления выполнить V2024, затем новые миграции (`V2024_12_04_01`, `V2024_12_04_02`).

Аналогично обработать состояние **V222 + V224 + V225 без V2024**.

### Состояние C: все четыре исторические миграции применены

Применить новые корректирующие миграции в штатном порядке Flyway:

```
flyway migrate
```

Применятся `V2024_12_04_01` и `V2024_12_04_02`.

## Ограничения реализации

- Исторические миграции (`V222`, `V224`, `V225`, `V2024_12_03_01`) не изменяются.
- `flyway repair` не используется для удаления успешно применённой V224 из истории.
- Ложные записи в `flyway_schema_history` не создаются.
- Существующие приглашения не удаляются.
- Потерянные бизнес-данные не подменяются произвольными значениями.
- API, frontend и другие модули не меняются (если это не требуется для миграции).
- Task 1.4 не расширяется дополнительными функциями.

## Целостность данных

### Встроенные проверки в миграциях

**V2024_12_04_01:**
- Валидация всех перечислительных полей (`invitation_type`, `invitation_mode`, `target_role`, `status`)
- Валидация условных бизнес-правил (TRIAL/REGISTRATION, GROUP/PERSONAL)
- Проверка `current_usages` (>= 0, <= max_usages для GROUP, <= 1 для PERSONAL — ошибка, не перезапись)
- При обнаружении неисправимых данных — остановка с `RAISE EXCEPTION`
- Нет неявных значений по умолчанию для неизвестных бизнес-значений

**V2024_12_04_02:**
- Разрешение конфликта `chk_invitations_target_role` vs `chk_target_role`
- Проверка PERSONAL без email перед добавлением `chk_email_personal_required`
- Создание отсутствующих CHECK-ограничений (идемпотентно через проверку `pg_constraint`)
- Установка NOT NULL и DEFAULT на обязательные колонки
- Сделать `email` nullable для GROUP-приглашений

### Случаи, требующие ручного вмешательства

1. **Состояние A (V222-only или V222 + failed V224)** — требует ручного создания колонок и переноса данных перед повторным запуском V224.
2. **Состояние B (V222 + V224 без V2024)** — требует восстановления из бэкапа БД до V224.
3. **PERSONAL с current_usages > 1** — требует ручной проверки и коррекции usage count перед повторным запуском V2024_12_04_01.
4. **PERSONAL без email** — требует ручного присвоения email или смены режима на GROUP перед V2024_12_04_02.
5. **Неисправимые данные** — неверные enum-значения, отсутствующие `max_usages` для GROUP, недопустимая `trial_duration_days` для TRIAL.
