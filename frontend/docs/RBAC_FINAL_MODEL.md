# SchoolPoint RBAC — Финальная бизнес-модель разрешений

> Каноническая модель. Единственный источник истины для backend, frontend и базы данных.

---

## Принципы формирования модели

1. **Permission защищает бизнес-операцию, не HTTP-метод.**  
   Не нужно механически добавлять VIEW/CREATE/EDIT/DELETE каждой сущности.  
   Операция должна быть осмысленным бизнес-действием.

2. **Не дублировать.**  
   Если `MANAGE` покрывает CREATE+EDIT+DELETE — не добавлять каждую отдельно.

3. **Минимально необходимый набор.**  
   Каждый permission обоснован бизнес-процессом SchoolPoint.  
   Permission без потребителя удаляется или депрекейтится.

4. **Единое имя для одной сущности.**  
   Не `SUBJECTS_VIEW` и `SUBJECT_VIEW` одновременно.

5. **Разделение на бизнес-агрегаты.**  
   Каждый агрегат имеет свой домен в PermissionCatalog.

---

## Архитектурные принципы проектирования Permission

Следующие правила являются обязательными для всех модулей SchoolPoint.  
Нарушение правила должно быть явно документировано как исключение с бизнес-обоснованием.

### Правило 1. Permission описывает бизнес-операцию, а не HTTP-метод

```
Правильно:  QUESTION_PUBLISH  — публикация вопроса
            DRAFT_SUBMIT      — отправка черновика на ревью
            USER_STATUS_MANAGE — управление статусом пользователя

Неправильно:  QUESTION_PUT     — PUT-запрос к вопросу
              DRAFT_PATCH      — PATCH-запрос к черновику
              USER_POST        — POST-запрос к пользователю
```

HTTP-метод (GET/POST/PUT/DELETE) — деталь реализации транспортного уровня.  
Permission должен именоваться по бизнес-смыслу операции.

### Правило 2. Не создавать лишние permissions без бизнес-ценности

Каждый permission должен иметь хотя бы одного потребителя:
- `@PreAuthorize` на backend
- `PermissionRoute` на frontend
- `hasPermission()` в компоненте
- `NAVIGATION_POLICIES` в sidebar

Если потребителей нет — permission удаляется или депрекейтится.

### Правило 3. Не дублировать одинаковые операции разными именами

```
Правильно:  SUBJECTS_VIEW + SUBJECT_MANAGE
Неправильно: SUBJECTS_VIEW + SUBJECT_VIEW + SUBJECT_CREATE + SUBJECT_EDIT + SUBJECT_DELETE
```

Если MANAGE покрывает CREATE+EDIT+DELETE — отдельные CREATE/EDIT/DELETE не создаются.

### Правило 4. Все новые модули обязаны использовать один из утверждённых шаблонов

Новый модуль выбирает одну из четырёх моделей. Модель — строгий enum, варианты не допускаются:

| Модель | Для чего | Базовый набор | Субтипы |
|---|---|---|---|
| `REFERENCE` | Справочники | `VIEW`, `MANAGE` | Read Only / Manageable |
| `CRUD` | Бизнес-сущности | `VIEW`, `CREATE`, `EDIT`, `DELETE` | Может добавлять extensions |
| `WORKFLOW` | Процессы | Только шаги процесса | Определяется картой процесса |
| `ADMINISTRATIVE` | Системные функции | Один permission на операцию | Нет субтипов |

Шаблон определяется на этапе архитектурного ревью. Любое отклонение от шаблона — исключение, документируется в разделе "Допустимые исключения".

### Правило 5. PermissionCatalog является единым источником истины

Все уровни системы используют коды из PermissionCatalog:

```
PermissionCatalog
  → Backend @PreAuthorize("hasAuthority('CODE')")
  → Frontend PermissionRoute / hasPermission()
  → Navigation Policy (sidebar)
  → Navigation Manifest
  → База данных (permissions.code)
```

Запрещено:
- Использовать строковые литералы вместо `PermissionCatalog.*.code`
- Иметь permission в backend, отсутствующий в Catalog
- Иметь permission в Catalog, отсутствующий в backend (кроме плановых)

### Правило 6. Backend, Frontend, Navigation, Router и База данных используют одинаковые коды

```
TOPIC_VIEW присутствует в:
  ✅ PermissionCatalog
  ✅ @PreAuthorize("TOPIC_VIEW")
  ✅ PermissionRoute(PermissionCatalog.TOPICS.VIEW.code)
  ✅ NAVIGATION_POLICIES[CONTENT_TOPICS]
  ✅ permission_entity.code = 'TOPIC_VIEW'
```

Если код меняется в одном месте — он меняется во всех.

### Правило 7. Каждый permission документирован

В доменном файле PermissionCatalog каждый permission содержит:
- `code` — уникальный код
- `label` — человекочитаемое название
- `group` — группа (PermissionGroups)
- `description` — бизнес-описание операции

---

## Стандартные модели Permission (enum)

Тип модели указывается для каждого агрегата строго одним из четырёх значений: `REFERENCE`, `CRUD`, `WORKFLOW`, `ADMINISTRATIVE`. Субтипы и вариации не допускаются. Исключения — только через раздел "Допустимые исключения".

---

### REFERENCE (Справочники)

**Когда используется**: Для справочных данных.

**Стандартный набор**:
```
VIEW         — просмотр справочника
MANAGE       — создание, редактирование, удаление записей
```

**Субтипы (варианты набора)**:
| Субтип | Набор |
|---|---|
| Read Only | только `VIEW` |
| Manageable | `VIEW` + `MANAGE` |

**Правила**:
- `MANAGE` включает CREATE, EDIT, DELETE — отдельные коды не создаются
- Если справочник read-only — используется субтип Read Only (только `VIEW`)

**Примеры**: Subjects (Manageable), Cities (Read Only), Grade Levels (Read Only)

---

### CRUD (Бизнес-сущность)

**Когда используется**: Для бизнес-сущностей с полным жизненным циклом.

**Стандартный набор**:
```
VIEW           — просмотр списка и деталей
CREATE         — создание новой записи
EDIT           — изменение существующей записи
DELETE         — удаление записи
```

**Permission Extensions** (добавляются к CRUD по необходимости):
```
PUBLISH        — публикация
ARCHIVE        — архивирование
RESTORE        — восстановление из архива
ASSIGN         — назначение
SUBMIT         — отправка на проверку
APPROVE        — утверждение
REVIEW         — рецензирование
MANAGE         — если CRUD + дополнительные операции не покрывают все бизнес-операции
```

**Правила**:
- Базовый CRUD добавляется полностью, если сущность поддерживает все операции
- Если сущность read-only — используется `REFERENCE` (Read Only), а не CRUD
- Extensions добавляются только при наличии бизнес-процесса
- Если extensions не покрывают потребности — разрешён `MANAGE` (документируется как исключение)

**Примеры**: Programs, Curriculum, Topics, Lessons, Questions

---

### WORKFLOW (Процесс)

**Когда используется**: Для многошаговых бизнес-процессов с утверждением.

**Стандартный набор** (определяется картой процесса — не все коды обязательны):
```
VIEW      — просмотр списка задач
CREATE    — создание задачи/черновика
ASSIGN    — назначение ответственного
SUBMIT    — отправка на следующий этап
REVIEW    — проверка/рецензирование
APPROVE   — утверждение
DECIDE    — принятие решения
PUBLISH   — публикация
ARCHIVE   — архивирование
RESTORE   — восстановление
COMMENT   — комментирование
CANCEL    — отмена
```

**Правила**:
- Не используется искусственный CRUD — только реальные шаги процесса
- Каждый шаг процесса — отдельный permission
- Шаги могут быть назначены разным ролям

**Примеры**: Drafts, Moderation, Topic Proposals

---

### ADMINISTRATIVE (Административная операция)

**Когда используется**: Для системных и административных функций, не являющихся CRUD или Workflow.

**Стандартный набор**: Один permission на операцию.

**Именование**: `СУЩНОСТЬ_ДЕЙСТВИЕ` или просто `ДЕЙСТВИЕ`.

**Правила**:
- Permission полностью описывает одну бизнес-операцию
- Не группируется в CRUD
- Не имеет субтипов

**Примеры**: `ACCESS_RECOVERY_MANAGE`, `STAFF_FORCE_LOGOUT`, `SYSTEM_HEALTH_VIEW`, `USER_STATUS_MANAGE`, `ONBOARDING_ACCESS`

---

## Допустимые исключения

Некоторые агрегаты могут отклоняться от стандартной модели. Причина отклонения должна быть явно документирована.

### Исключение 1. Users (CRUD + ADMINISTRATIVE)

**Модель**: `CRUD` + `ADMINISTRATIVE` (смешанная)

**Причина**: Users требует одновременно:
- CRUD-операцию создания пользователя (`USER_CREATE`), которая отделена от `USER_MANAGE`, потому что USER_CREATE вызывается из контекста регистрации/инвайта, где нет полного CRUD
- Административные операции: `USER_STATUS_MANAGE` (блокировка), `USER_VERIFY_EMAIL` (верификация)
- `MANAGE` здесь не заменяет `CREATE` — CREATE вызывается в другом контексте

**Набор**:
```
ADMINISTRATIVE:  USER_CREATE, USER_STATUS_MANAGE, USER_VERIFY_EMAIL
CRUD (через MANAGE): USER_MANAGE (покрывает VIEW + EDIT)
```

### Исключение 2. Invitations (CRUD через MANAGE)

**Модель**: `REFERENCE`

**Набор**: `VIEW`, `MANAGE`

**Причина**: У приглашений ограниченный lifecycle — только создание и отзыв. Полный CRUD (EDIT, DELETE) не имеет смысла.

### Исключение 3. Sections (CRUD — VIEW only)

**Модель**: `REFERENCE` (Read Only)

**Набор**: `SECTION_VIEW`

**Причина**: Модуль находится в постепенной имплементации. На данный момент реализован только просмотр. При добавлении CRUD модель будет изменена на `CRUD`.

### Исключение 4. Media Library, Exercises, Scenarios (REFERENCE — VIEW only)

**Модель**: `REFERENCE` (Read Only)

**Набор**: `LIBRARY_VIEW`, `EXERCISE_VIEW`, `SCENARIO_VIEW` и т.д.

**Причина**: Модули находятся в постепенной имплементации. На данный момент реализована только навигация. При добавлении CRUD модель будет изменена.

### Исключение 5. Organizations (CRUD + MANAGE)

**Модель**: `CRUD` + `MANAGE` extension

**Набор**: `VIEW`, `CREATE`, `UPDATE`, `EDIT`, `DELETE`, `MANAGE`

**Причина**: `MANAGE` покрывает оперативные действия (активация, приостановка), которые выходят за рамки CRUD. Одновременное использование `CRUD` и `MANAGE` обосновано тем, что `MANAGE` здесь — не замена CRUD, а дополнительная операция.

**Примечание**: `UPDATE` используется вместо `EDIT` — это исторически сложившееся расхождение, которое будет исправлено при рефакторинге.

---

## Как проектировать новый модуль

### Шаг 1. Определить модель агрегата

Задать вопрос: чем является новый модуль?

| Вопрос | Если да → модель |
|---|---|
| Это справочник? | **REFERENCE** (Read Only или Manageable) |
| Это бизнес-сущность с CRUD? | **CRUD** |
| Это многошаговый процесс с утверждением? | **WORKFLOW** |
| Это системная/административная функция? | **ADMINISTRATIVE** |

Если модуль подходит под несколько моделей — выбрать доминирующую и документировать исключение для остальных.

### Шаг 2. Выбрать базовый набор permissions

| Модель | Базовый набор |
|---|---|
| REFERENCE | `VIEW`, `MANAGE` (или только `VIEW` для Read Only) |
| CRUD | `VIEW`, `CREATE`, `EDIT`, `DELETE` |
| WORKFLOW | Определяется картой процесса |
| ADMINISTRATIVE | Один permission на операцию |

### Шаг 3. Добавить Permission Extensions (только для CRUD)

Если нужны дополнительные бизнес-операции — добавить их как extensions:
```
PUBLISH, ARCHIVE, RESTORE, ASSIGN, SUBMIT, APPROVE, REVIEW, MANAGE
```

Extensions добавляются только при наличии бизнес-процесса.

### Шаг 4. Проверить необходимость каждого permission

Для каждого permission выполнить проверку:
- Какая бизнес-операция им защищается?
- Кто будет выполнять эту операцию?
- Что произойдёт, если permission убрать?
- Есть ли потребитель этого permission на backend, frontend, navigation?

Если на любой вопрос нет ответа — permission не нужен.

### Шаг 5. Синхронизировать все уровни

После утверждения набора permissions обновить:

```
1. PermissionCatalog (src/auth/permissions/domains/*.ts)
2. Backend @PreAuthorize (controller)
3. Frontend PermissionRoute (AppRouter)
4. Navigation Policy (navigationPolicy.ts)
5. Navigation Manifest (workspace manifests)
6. Frontend hasPermission() (component)
7. Seed data / Flyway migration (permissions table)
8. Документация (данный документ)
```

### Шаг 6. Архитектурное ревью

Перед мержем изменения проходят ревью на соответствие:
- Принципам проектирования (раздел "Архитектурные принципы")
- Выбранной модели (раздел "Стандартные модели Permission")
- Полноте синхронизации (шаг 5)

---



## Анализ каждого permission

---

### 1. DASHBOARD_VIEW

| Аспект | Значение |
|---|---|
| Операция | Просмотр главной панели управления |
| Кто имеет | Все роли с доступом к workspace |
| Используется | ✅ Sidebar, Router |
| Дублирует | Нет |
| Решение | **KEEP** |

**Итог**: `DASHBOARD_VIEW` — единственная нужная permission для Dashboard.

---

### 2. DASHBOARD_CREATE / DASHBOARD_DELETE / DASHBOARD_EDIT / DASHBOARD_SHARE

| Аспект | Значение |
|---|---|
| Операция | Нет бизнес-операции |
| Используется | Нигде |
| Решение | **REMOVE** |

**Обоснование**: Невозможно "создать" или "удалить" дашборд. Это страница, а не сущность.

---

### 3. USER_VIEW

| Аспект | Значение |
|---|---|
| Операция | Просмотр пользователей |
| Используется | Нет (нигде не вызывается) |
| Дублирует | `USER_MANAGE` (MANAGE неявно включает VIEW) |
| Решение | **REMOVE** |

---

### 4. USER_VIEW_DETAILS

| Аспект | Значение |
|---|---|
| Операция | Просмотр деталей пользователя |
| Используется | Нет |
| Дублирует | `USER_MANAGE` |
| Решение | **REMOVE** |

---

### 5. USER_CREATE

| Аспект | Значение |
|---|---|
| Операция | Создание учётной записи (администратором) |
| Используется | ✅ `hasPermission`, backend `@PreAuthorize("USER_CREATE")` |
| Дублирует | Нет |
| Решение | **KEEP** |

---

### 6. USER_MANAGE

| Аспект | Значение |
|---|---|
| Операция | Полное управление пользователями (список, просмотр, блокировка) |
| Используется | ✅ Router (`USERS.MANAGE`), backend `@PreAuthorize("USER_MANAGE")` |
| Дублирует | Заменяет `USER_VIEW`, `USER_VIEW_DETAILS`, `USER_EDIT`, `USER_UPDATE`, `USER_READ` |
| Решение | **KEEP** (как VIEW + EDIT для users) |

---

### 7. USER_VERIFY_EMAIL

| Аспект | Значение |
|---|---|
| Операция | Принудительное подтверждение email администратором |
| Используется | ✅ `hasPermission`, backend `@PreAuthorize("EMAIL_VERIFICATION_MANAGE")` |
| Дублирует | Backend использует `EMAIL_VERIFICATION_MANAGE` (другое имя) |
| Решение | **KEEP** (но согласовать имя с backend: `EMAIL_VERIFICATION_MANAGE` или `USER_VERIFY_EMAIL`) |

---

### 8. USER_STATUS_MANAGE

| Аспект | Значение |
|---|---|
| Операция | Блокировка/разблокировка/удаление пользователей |
| Используется | ❌ Нет в Catalog. Backend `@PreAuthorize("USER_STATUS_MANAGE")` |
| Дублирует | `USER_MANAGE` не включает статусные операции |
| Решение | **ADD** — необходима отдельная permission для lock/unlock/delete/restore |

---

### 9. USER_ACTIVATE / USER_DEACTIVATE / USER_DELETE / USER_EDIT / USER_UPDATE / USER_READ / USER_MANAGE_ROLES / USER_PERMISSION_GRANT / USER_PERMISSION_REVOKE

| Аспект | Значение |
|---|---|
| Используется | Нигде |
| Решение | **REMOVE** — все покрываются USER_MANAGE + USER_STATUS_MANAGE |

---

### 10. ROLE_VIEW

| Аспект | Значение |
|---|---|
| Операция | Просмотр списка ролей и их разрешений |
| Используется | ✅ Sidebar, Router, backend |
| Решение | **KEEP** |

---

### 11. ROLE_ASSIGN

| Аспект | Значение |
|---|---|
| Операция | Назначение роли пользователю + управление разрешениями роли |
| Используется | ✅ Router, backend |
| Решение | **KEEP** |

---

### 12. ROLE_VIEW_DETAILS / ROLE_MANAGEMENT_RULE_MANAGE / ROLE_PERMISSION_ASSIGN / ROLE_PERMISSION_MANAGE

| Аспект | Значение |
|---|---|
| Используется | Нигде |
| Дублирует | `ROLE_ASSIGN` покрывает управление разрешениями роли |
| Решение | **REMOVE** |

---

### 13. PERMISSION_VIEW

| Аспект | Значение |
|---|---|
| Операция | Просмотр списка permissions |
| Используется | ✅ Sidebar, backend |
| Решение | **KEEP** |

---

### 14. PERMISSION_ASSIGN

| Аспект | Значение |
|---|---|
| Операция | Назначение direct permission пользователю |
| Используется | ✅ `hasPermission` |
| Дублирует | Нет |
| Решение | **KEEP** |

---

### 15. PERMISSION_GRANT / PERMISSION_REVOKE

| Аспект | Значение |
|---|---|
| Операция | Временное делегирование permission |
| Используется | ❌ Frontend нигде. Backend `@PreAuthorize` есть |
| Дублирует | Нет |
| Решение | **KEEP** (делегирование — бизнес-функция, реализована в backend) |

---

### 16. PERMISSION_READ / PERMISSION_GRANTOR_MANAGE

| Аспект | Значение |
|---|---|
| Используется | Нигде |
| Решение | **REMOVE** |

---

### 17. ADMINISTRATOR_VIEW

| Аспект | Значение |
|---|---|
| Операция | Просмотр списка администраторов |
| Используется | ✅ Sidebar |
| Дублирует | Нет |
| Решение | **KEEP** |

---

### 18. ADMINISTRATOR_ASSIGN

| Аспект | Значение |
|---|---|
| Операция | Назначение администратора |
| Используется | ✅ `hasPermission` |
| Решение | **KEEP** |

---

### 19. ADMINISTRATOR_MANAGE

| Аспект | Значение |
|---|---|
| Операция | Управление администраторами (блокировка и т.д.) |
| Используется | ✅ `hasPermission` |
| Решение | **KEEP** |

---

### 20. ADMINISTRATOR_CREATE

| Аспект | Значение |
|---|---|
| Используется | Нигде |
| Дублирует | `ADMINISTRATOR_ASSIGN` |
| Решение | **REMOVE** |

---

### 21. STAFF_PASSWORD_RESET / STAFF_FORCE_LOGOUT

| Аспект | Значение |
|---|---|
| Операция | Сброс пароля / принудительный выход сотрудника |
| Используется | ✅ Frontend + backend |
| Решение | **KEEP** |

---

### 22. INVITATION_VIEW

| Аспект | Значение |
|---|---|
| Операция | Просмотр списка приглашений |
| Используется | ✅ Sidebar |
| Решение | **KEEP** |

---

### 23. INVITATION_MANAGE

| Аспект | Значение |
|---|---|
| Операция | Создание/отзыв приглашений |
| Используется | ❌ Frontend нигде. Backend есть |
| Решение | **KEEP** (invitations module planned) |

---

### 24. AUDIT_VIEW

| Аспект | Значение |
|---|---|
| Используется | ✅ Sidebar |
| Дублирует | `AUDIT_READ` |
| Решение | **MERGE → AUDIT_READ**. Sidebar должен использовать `AUDIT_READ` |

---

### 25. AUDIT_READ

| Аспект | Значение |
|---|---|
| Операция | Просмотр аудит-лога |
| Используется | ✅ Router, backend |
| Решение | **KEEP** (merge AUDIT_VIEW в AUDIT_READ) |

---

### 26. AUDIT_EXPORT

| Аспект | Значение |
|---|---|
| Операция | Экспорт аудит-лога |
| Используется | Нигде |
| Решение | **REMOVE** (добавить при реализации экспорта) |

---

### 27. SETTINGS_VIEW

| Аспект | Значение |
|---|---|
| Операция | Просмотр настроек платформы |
| Используется | ✅ Router, Sidebar |
| Решение | **KEEP** |

---

### 28. SETTINGS_MANAGE

| Аспект | Значение |
|---|---|
| Операция | Изменение настроек платформы |
| Используется | ✅ Backend |
| Решение | **KEEP** |

---

### 29. SETTINGS_READ / SETTINGS_UPDATE

| Аспект | Значение |
|---|---|
| Используется | Нигде |
| Дублирует | `SETTINGS_VIEW` + `SETTINGS_MANAGE` |
| Решение | **REMOVE** |

---

### 30. SUBJECTS_VIEW

| Аспект | Значение |
|---|---|
| Операция | Просмотр справочника предметов |
| Используется | ✅ Sidebar, Router |
| Решение | **KEEP** |

---

### 31. SUBJECT_MANAGE

| Аспект | Значение |
|---|---|
| Операция | Создание/изменение/удаление предметов |
| Используется | ✅ Backend `@PreAuthorize("SUBJECT_MANAGE")` |
| Дублирует | Заменяет `SUBJECT_CREATE`, `SUBJECT_EDIT`, `SUBJECT_DELETE`, `SUBJECT_VIEW` |
| Решение | **KEEP** (MANAGE = полный CRUD) |

---

### 32. SUBJECT_VIEW / SUBJECT_CREATE / SUBJECT_EDIT / SUBJECT_DELETE

| Аспект | Значение |
|---|---|
| Используется | Нигде (кроме SUBJECT_VIEW — но это дубль SUBJECTS_VIEW) |
| Дублирует | `SUBJECTS_VIEW` + `SUBJECT_MANAGE` |
| Решение | **REMOVE** |

---

### 33. SUBJECT_TYPES_VIEW

| Аспект | Значение |
|---|---|
| Операция | Просмотр типов предметов |
| Используется | ✅ Sidebar, Router |
| Решение | **KEEP** |

---

### 34. SUBJECT_TYPE_MANAGE

| Аспект | Значение |
|---|---|
| Операция | Управление типами предметов |
| Используется | ✅ Backend |
| Решение | **KEEP** |

---

### 35. PROGRAM_VIEW / PROGRAM_CREATE / PROGRAM_EDIT / PROGRAM_DELETE

| Аспект | Значение |
|---|---|
| Операция | Полный CRUD для образовательных программ |
| Используется | ✅ Backend (все 4). Frontend частично |
| Решение | **KEEP** — стандартный CRUD-набор |

---

### 36. PROGRAM_CURRICULUM_VIEW / PROGRAM_CURRICULUM_CREATE / PROGRAM_CURRICULUM_EDIT / PROGRAM_CURRICULUM_DELETE / PROGRAM_CURRICULUM_ARCHIVE / PROGRAM_CURRICULUM_RESTORE / PROGRAM_CURRICULUM_REQUEST_CREATE / PROGRAM_CURRICULUM_REQUEST_MODERATE

| Аспект | Значение |
|---|---|
| Операция | Управление привязкой учебного плана к программе |
| Используется | ✅ Все на backend. Частично на frontend |
| Решение | **KEEP** — все 8 кодов бизнес-обоснованы |

---

### 37. CURRICULUM_VIEW / CURRICULUM_CREATE / CURRICULUM_EDIT / CURRICULUM_PUBLISH / CURRICULUM_ARCHIVE

| Аспект | Значение |
|---|---|
| Операция | Управление учебными планами |
| Используется | ✅ Backend (все 5). Frontend частично |
| Решение | **KEEP** |

---

### 38. CURRICULUM_DELETE / CURRICULUM_MANAGER / CURRICULUM_UPDATE

| Аспект | Значение |
|---|---|
| Статус | **Уже помечены `@deprecated`** |
| Используется | Нигде |
| Решение | **REMOVE** (подтверждаем удаление deprecated кодов) |

---

### 39. TOPIC_VIEW

| Аспект | Значение |
|---|---|
| Операция | Просмотр тем учебной программы |
| Используется | ✅ Sidebar, Router, backend |
| Решение | **KEEP** |

---

### 40. TOPIC_CREATE / TOPIC_EDIT / TOPIC_DELETE

| Аспект | Значение |
|---|---|
| Операция | CRUD для тем |
| Используется | ✅ Backend (все 3). Frontend Catalog: ❌ отсутствуют |
| Дублирует | Нет |
| Решение | **ADD** — необходимый CRUD-набор |

---

### 41. LESSON_VIEW

| Аспект | Значение |
|---|---|
| Операция | Просмотр уроков |
| Используется | ✅ Sidebar, Router, backend |
| Решение | **KEEP** |

---

### 42. LESSON_CREATE / LESSON_EDIT / LESSON_DELETE

| Аспект | Значение |
|---|---|
| Операция | CRUD для уроков |
| Используется | ✅ Backend (все 3). Frontend Catalog: ❌ |
| Решение | **ADD** |

---

### 43. SECTION_VIEW

| Аспект | Значение |
|---|---|
| Операция | Просмотр разделов учебной программы |
| Используется | ✅ Sidebar |
| Решение | **KEEP** |

---

### 44. QUESTION_VIEW / QUESTION_CREATE / QUESTION_EDIT / QUESTION_DELETE / QUESTION_PUBLISH

| Аспект | Значение |
|---|---|
| Операция | Полный CRUD + публикация для вопросов |
| Используется | ✅ Backend + frontend |
| Решение | **KEEP** — QUESTIONS — ядро Assessment |

---

### 45. QUESTION_MANAGE

| Аспект | Значение |
|---|---|
| Операция | Администрирование вопросов (backend: AdminQuestionController) |
| Используется | ✅ Backend `@PreAuthorize("QUESTION_MANAGE")` |
| Дублирует | Нет |
| Решение | **ADD** — отдельная операция для администрирования |

---

### 46. QUESTION_ANSWER

| Аспект | Значение |
|---|---|
| Операция | Ответ на вопрос (студент) |
| Используется | ✅ Backend `@PreAuthorize("QUESTION_ANSWER")` |
| Дублирует | Нет |
| Решение | **ADD** — студенческая операция, отдельная от QUESTION_VIEW |

---

### 47. QUIZ_VIEW / QUIZ_CREATE / QUIZ_EDIT / QUIZ_DELETE / QUIZ_PUBLISH / QUIZ_ARCHIVE / QUIZ_ASSIGN / QUIZ_REVIEW

| Аспект | Значение |
|---|---|
| Операция | Полный lifecycle для тестов |
| Используется | ✅ Frontend частично (VIEW, CREATE). Backend: ❌ (кроме QUIZ_ATTEMPT) |
| Решение | **KEEP** — весь набор необходим для Assessment. Backend @PreAuthorize отсутствуют — нужно добавить |

---

### 48. QUIZ_ATTEMPT

| Аспект | Значение |
|---|---|
| Операция | Прохождение теста студентом |
| Используется | ✅ Backend. Frontend: ❌ |
| Решение | **KEEP** |

---

### 49. EXERCISE_VIEW / SCENARIO_VIEW

| Аспект | Значение |
|---|---|
| Операция | Просмотр упражнений/сценариев |
| Используется | ✅ Frontend (nav, router). Backend: ❌ |
| Решение | **KEEP** (модули плановые, VIEW нужен сейчас для навигации) |

---

### 50. LIBRARY_VIEW / CHARACTER_VIEW / IMAGE_VIEW / VIDEO_VIEW / AUDIO_VIEW / COVERAGE_VIEW / USAGE_VIEW / RECOMMENDATION_VIEW / PUBLISHED_VIEW / ARCHIVE_VIEW | DRAFT_VIEW / REVIEW_VIEW

| Аспект | Значение |
|---|---|
| Операция | Просмотр соответствующих разделов |
| Используется | ✅ Frontend (nav, router) |
| Решение | **KEEP** — все VIEW для навигации. Backend защита может быть добавлена позже |

---

### 51. DRAFT_CREATE / DRAFT_EDIT / DRAFT_DELETE / DRAFT_SUBMIT / DRAFT_APPROVE / DRAFT_REVIEW / DRAFT_PUBLISH / DRAFT_ARCHIVE / DRAFT_RESTORE

| Аспект | Значение |
|---|---|
| Операция | Content Management Framework — полный workflow |
| Используется | ✅ Backend (все 9). Frontend Catalog: ❌ |
| Решение | **ADD** — необходим для CMF workflow |

---

### 52. MODERATION_VIEW / MODERATION_CREATE / MODERATION_ASSIGN / MODERATION_REVIEW / MODERATION_DECIDE / MODERATION_COMMENT / MODERATION_CANCEL

| Аспект | Значение |
|---|---|
| Операция | Модерация контента |
| Используется | ✅ Backend (все 7). Frontend Catalog: ❌ |
| Решение | **ADD** — нужен модуль модерации |

---

### 53. SNAPSHOT_VIEW

| Аспект | Значение |
|---|---|
| Операция | Просмотр снимков контента (version history) |
| Используется | ✅ Backend |
| Решение | **ADD** — нужен для Content Versioning |

---

### 54. GRADE_SUBJECT_VIEW / GRADE_SUBJECT_CREATE / GRADE_SUBJECT_EDIT / GRADE_SUBJECT_DELETE

| Аспект | Значение |
|---|---|
| Операция | Управление связями класс-предмет |
| Используется | ✅ Backend (Education Context) |
| Решение | **ADD** — новый модуль GradeSubject в Education |

---

### 55. GRADE_SCALE_MANAGE / GRADE_VALUE_MANAGE

| Аспект | Значение |
|---|---|
| Операция | Управление шкалами оценивания |
| Используется | ✅ Backend |
| Решение | **ADD** — справочник шкал оценивания |

---

### 56. EMAIL_VERIFICATION_MANAGE

| Аспект | Значение |
|---|---|
| Операция | Принудительная верификация email администратором |
| Используется | ✅ Backend |
| Дублирует | Frontend: `USER_VERIFY_EMAIL` |
| Решение | **RENAME**: Frontend `USER_VERIFY_EMAIL` → `EMAIL_VERIFICATION_MANAGE` (по стандарту backend) |

---

### 57. CLASS_MANAGE

| Аспект | Значение |
|---|---|
| Операция | Управление классами (буквы, шаблоны) |
| Используется | ✅ Sidebar, Router, backend |
| Решение | **KEEP** |

---

### 58. SCHOOLS_VIEW / SCHOOL_CLASS_CREATE / SCHOOL_CLASS_DELETE / SCHOOL_CLASS_EDIT / SCHOOL_CLASS_VIEW

| Аспект | Значение |
|---|---|
| Операция | Управление школами и классами |
| Используется | ✅ Sidebar (SCHOOLS_VIEW). Backend: CLASS_MANAGE |
| Решение | **REMOVE SCHOOL_CLASS_*** (дублируют CLASS_MANAGE). **KEEP SCHOOLS_VIEW** |

---

### 59. GRADE_LEVELS_VIEW / GRADING_SYSTEMS_VIEW / SCORE_RULES_VIEW / CITIES_VIEW / DISTRICTS_VIEW / STREETS_VIEW / MICRODISTRICTS_VIEW / STATISTICS_VIEW

| Аспект | Значение |
|---|---|
| Операция | Просмотр справочников |
| Используется | ✅ Sidebar |
| Решение | **KEEP** (все VIEW для справочников) |

---

### 60. ONBOARDING_ACCESS

| Аспект | Значение |
|---|---|
| Операция | Доступ к онбордингу |
| Используется | ✅ Backend `@PreAuthorize("ONBOARDING_ACCESS")` |
| Решение | **KEEP** |

---

### 61. ONBOARDING_MANAGE / ONBOARDING_VIEW

| Аспект | Значение |
|---|---|
| Используется | Нигде |
| Решение | **REMOVE** (онбординг не управляется через админку) |

---

### 62. ORGANIZATION_VIEW / CREATE / UPDATE / DELETE / MANAGE

| Аспект | Значение |
|---|---|
| Операция | Управление организациями |
| Используется | ✅ Sidebar (VIEW) |
| Решение | **KEEP** (модуль плановый) |

---

### 63. PROFILES (6 кодов: PARENT/STUDENT/TEACHER_PROFILE_VIEW/EDIT)

| Аспект | Значение |
|---|---|
| Операция | Просмотр/редактирование профилей |
| Используется | Нигде |
| Решение | **REMOVE** (профили управляются через аутентификацию) |

---

### 64. REPORT_GENERATE / REPORT_VIEW

| Аспект | Значение |
|---|---|
| Операция | Генерация/просмотр отчётов |
| Используется | Нигде |
| Решение | **REMOVE** (добавить при реализации модуля отчётов) |

---

### 65. SUPPORT_REQUEST_* (4 кода)

| Аспект | Значение |
|---|---|
| Операция | Обращения в поддержку |
| Используется | Нигде |
| Решение | **REMOVE** (добавить при реализации модуля поддержки) |

---

### 66. ACHIEVEMENT_* / GAMIFICATION_*

| Аспект | Значение |
|---|---|
| Операция | Геймификация (будущий модуль) |
| Используется | Нигде (модуль не реализован) |
| Решение | **KEEP с @deprecated** или **REMOVE** (добавить при реализации) |

---

### 67. SYSTEM_ADMIN_CREATE / SYSTEM_ADMIN_INVITATION_RESEND

| Аспект | Значение |
|---|---|
| Операция | Создание/приглашение SYSTEM_ADMIN |
| Используется | ✅ Backend |
| Решение | **KEEP** (защита критической операции) |

---

### 68. SYSTEM_HEALTH_VIEW / SYSTEM_HEALTH_MANAGE

| Аспект | Значение |
|---|---|
| Операция | Мониторинг здоровья системы |
| Используется | ✅ Frontend + backend (VIEW). MANAGE не используется |
| Решение | **KEEP VIEW**, **REMOVE MANAGE** |

---

### 69. TAG_MANAGE

| Аспект | Значение |
|---|---|
| Операция | Управление тегами |
| Используется | ✅ Backend |
| Решение | **KEEP** |

---

### 70. ACCESS_RECOVERY_MANAGE

| Аспект | Значение |
|---|---|
| Операция | Восстановление доступа (админ) |
| Используется | ✅ Router, backend |
| Решение | **KEEP** |

---

### 71. WORKSPACES (6 кодов: SYSTEM/ADMIN/CONTENT/TEACHER/STUDENT/PARENT_WORKSPACE)

| Аспект | Значение |
|---|---|
| Операция | Определение доступных workspace для пользователя |
| Используется | Вычисляется backend. Frontend: ❌ никогда не читает |
| Решение | **KEEP** — backend использует для вычисления workspace пользователя |

---

### 72. COURSE_* (4 кода)

| Аспект | Значение |
|---|---|
| Используется | Нигде |
| Решение | **REMOVE** (добавить при реализации модуля курсов) |

---

### 73. GRADE_* (7 кодов)

| Аспект | Значение |
|---|---|
| Используется | Нигде |
| Решение | **REMOVE** (добавить при реализации модуля оценок) |

---

### 74. CONTENT_* (10 кодов)

| Аспект | Значение |
|---|---|
| Используется | Нигде |
| Дублирует | DRAFT_*, REVIEW_*, PUBLISHED_*, ARCHIVE_* |
| Решение | **REMOVE** (устарели, заменены CMF модулем) |

---

## Проверка текущей модели на соответствие архитектурным правилам

### Архитектурное соответствие

| Статус | Количество | Агрегаты |
|---|---|---|
| ✅ Соответствует модели | 29 | Dashboard, Staff, Roles, Permissions, Audit, Settings, Subjects, Programs, Program→Curriculum, Curriculum, Topics, Lessons, Questions, Quiz, Drafts, Moderation, GradeSubject, Grading, Content Versioning, Media Library, Content Publication, Exercises, Directories, Schools, System, Onboarding, Workspaces |
| ⚠️ Имеет документированное исключение | 2 | **Users** (№1 — смешанная CRUD+ADMIN), **Organizations** (№5 — CRUD+MANAGE) |
| ✅ Исключение по имплементации | 3 | **Invitations** (№2 — ограниченный lifecycle), **Sections** (№3 — постепенная имплементация), **Media/Exercises** (№4 — постепенная имплементация) |

**Итого**: 31 агрегат, 29 соответствуют модели, 2 имеют архитектурные исключения.

### Техническая синхронизация (Catalog ↔ Backend)

| Статус | Количество | Агрегаты |
|---|---|---|
| ✅ Полностью синхронизированы | 24 | Все, кроме перечисленных ниже |
| ⚠️ Требуют добавления в PermissionCatalog | 7 | **Topics** (CREATE/EDIT/DELETE), **Lessons** (CREATE/EDIT/DELETE), **Drafts** (9 workflow codes), **Moderation** (7 codes), **GradeSubject** (4 codes), **Grading** (2 codes), **SNAPSHOT_VIEW** |

**Итого**: 24/31 синхронизированы. 7 требуют добавления 27 кодов в PermissionCatalog.

---

## Итоговая матрица: Количество permissions

| Действие | Количество |
|---|---|
| **KEEP** | 103 |
| **REMOVE** | ~65 |
| **ADD** | 27 (TOPIC_CREATE/EDIT/DELETE, LESSON_CREATE/EDIT/DELETE, DRAFT_* 9, MODERATION_* 7, QUESTION_MANAGE/ANSWER, SNAPSHOT_VIEW, GRADE_SUBJECT_* 4, GRADE_SCALE_MANAGE, GRADE_VALUE_MANAGE, EMAIL_VERIFICATION_MANAGE, USER_STATUS_MANAGE) |
| **MERGE** | AUDIT_VIEW → AUDIT_READ |
| **RENAME** | USER_VERIFY_EMAIL → EMAIL_VERIFICATION_MANAGE |
| **Финальное количество** | **~130** (103 KEEP + 27 ADD) |

---

## Финальная бизнес-модель по агрегатам

**Обозначения:**
- **Тип** — строгий enum модели
- **Extensions** — необязательные операции, добавляемые поверх базового набора
- **Исключение** — ссылка на раздел "Допустимые исключения" (если применимо)

### 1. Dashboard
```
DASHBOARD_VIEW
```
- **Тип**: `ADMINISTRATIVE`
- **subtype**: Read Only

### 2. User Management
```
USER_CREATE
USER_MANAGE
USER_STATUS_MANAGE
USER_VERIFY_EMAIL
```
- **Тип**: `ADMINISTRATIVE` (с элементами CRUD)
- **Extensions**: —
- **Исключение**: №1 (смешанная модель)

### 3. Staff / Administrators
```
ADMINISTRATOR_VIEW
ADMINISTRATOR_ASSIGN
ADMINISTRATOR_MANAGE
STAFF_PASSWORD_RESET
STAFF_FORCE_LOGOUT
```
- **Тип**: `ADMINISTRATIVE`

### 4. Roles
```
ROLE_VIEW
ROLE_ASSIGN
```
- **Тип**: `ADMINISTRATIVE`

### 5. Permissions
```
PERMISSION_VIEW
PERMISSION_ASSIGN
PERMISSION_GRANT
PERMISSION_REVOKE
```
- **Тип**: `ADMINISTRATIVE`

### 6. Invitations
```
INVITATION_VIEW
INVITATION_MANAGE
```
- **Тип**: `REFERENCE` (Manageable)
- **Extensions**: —
- **Исключение**: №2 (ограниченный lifecycle)

### 7. Audit
```
AUDIT_READ
```
- **Тип**: `ADMINISTRATIVE` (Read Only)

### 8. Settings
```
SETTINGS_VIEW
SETTINGS_MANAGE
```
- **Тип**: `ADMINISTRATIVE`

### 9. Subjects
```
SUBJECTS_VIEW
SUBJECT_MANAGE
```
- **Тип**: `REFERENCE` (Manageable)
- **Extensions**: —
- **Примечание**: Отдельный домен Subject Types имеет ту же модель

### 10. Programs (Образовательные программы)
```
PROGRAM_VIEW
PROGRAM_CREATE
PROGRAM_EDIT
PROGRAM_DELETE
```
- **Тип**: `CRUD`

### 11. Program → Curriculum связь
```
PROGRAM_CURRICULUM_VIEW
PROGRAM_CURRICULUM_CREATE
PROGRAM_CURRICULUM_EDIT
PROGRAM_CURRICULUM_DELETE
PROGRAM_CURRICULUM_ARCHIVE
PROGRAM_CURRICULUM_RESTORE
PROGRAM_CURRICULUM_REQUEST_CREATE
PROGRAM_CURRICULUM_REQUEST_MODERATE
```
- **Тип**: `CRUD`
- **Extensions**: `ARCHIVE`, `RESTORE`, `REQUEST_CREATE`, `REQUEST_MODERATE`

### 12. Curriculum (Учебные планы)
```
CURRICULUM_VIEW
CURRICULUM_CREATE
CURRICULUM_EDIT
CURRICULUM_PUBLISH
CURRICULUM_ARCHIVE
```
- **Тип**: `CRUD`
- **Extensions**: `PUBLISH`, `ARCHIVE`

### 13. Topics (Темы)
```
TOPIC_VIEW
TOPIC_CREATE
TOPIC_EDIT
TOPIC_DELETE
```
- **Тип**: `CRUD`

### 14. Lessons (Уроки)
```
LESSON_VIEW
LESSON_CREATE
LESSON_EDIT
LESSON_DELETE
```
- **Тип**: `CRUD`

### 15. Sections (Разделы)
```
SECTION_VIEW
```
- **Тип**: `REFERENCE` (Read Only)
- **Исключение**: №3 (постепенная имплементация)

### 16. Questions (Банк вопросов)
```
QUESTION_VIEW
QUESTION_CREATE
QUESTION_EDIT
QUESTION_DELETE
QUESTION_PUBLISH
QUESTION_MANAGE
QUESTION_ANSWER
```
- **Тип**: `CRUD`
- **Extensions**: `PUBLISH`, `MANAGE`, `ANSWER`

### 17. Quiz / Tests
```
QUIZ_VIEW
QUIZ_CREATE
QUIZ_EDIT
QUIZ_DELETE
QUIZ_PUBLISH
QUIZ_ARCHIVE
QUIZ_ASSIGN
QUIZ_REVIEW
QUIZ_ATTEMPT
```
- **Тип**: `CRUD`
- **Extensions**: `PUBLISH`, `ARCHIVE`, `ASSIGN`, `REVIEW`, `ATTEMPT`

### 18. Content Management (Draft workflow)
```
DRAFT_VIEW
DRAFT_CREATE
DRAFT_EDIT
DRAFT_DELETE
DRAFT_SUBMIT
DRAFT_APPROVE
DRAFT_REVIEW
DRAFT_PUBLISH
DRAFT_ARCHIVE
DRAFT_RESTORE
```
- **Тип**: `WORKFLOW`

### 19. Moderation
```
MODERATION_VIEW
MODERATION_CREATE
MODERATION_ASSIGN
MODERATION_REVIEW
MODERATION_DECIDE
MODERATION_COMMENT
MODERATION_CANCEL
```
- **Тип**: `WORKFLOW`

### 20. Education Context (GradeSubject)
```
GRADE_SUBJECT_VIEW
GRADE_SUBJECT_CREATE
GRADE_SUBJECT_EDIT
GRADE_SUBJECT_DELETE
```
- **Тип**: `CRUD`

### 21. Grading (Шкалы оценивания)
```
GRADE_SCALE_MANAGE
GRADE_VALUE_MANAGE
```
- **Тип**: `REFERENCE` (Manageable)

### 22. Content Versioning
```
SNAPSHOT_VIEW
```
- **Тип**: `ADMINISTRATIVE` (Read Only)

### 23. Media Library
```
LIBRARY_VIEW
CHARACTER_VIEW
IMAGE_VIEW
VIDEO_VIEW
AUDIO_VIEW
```
- **Тип**: `REFERENCE` (Read Only)
- **Исключение**: №4 (постепенная имплементация)

### 24. Content Publication
```
PUBLISHED_VIEW
ARCHIVE_VIEW
REVIEW_VIEW
COVERAGE_VIEW
USAGE_VIEW
RECOMMENDATION_VIEW
```
- **Тип**: `ADMINISTRATIVE` (Read Only, мониторинг)

### 25. Exercises & Scenarios
```
EXERCISE_VIEW
SCENARIO_VIEW
```
- **Тип**: `REFERENCE` (Read Only)
- **Исключение**: №4 (постепенная имплементация)

### 26. Directories
```
GRADE_LEVELS_VIEW
GRADING_SYSTEMS_VIEW
SCORE_RULES_VIEW
CITIES_VIEW
DISTRICTS_VIEW
STREETS_VIEW
MICRODISTRICTS_VIEW
STATISTICS_VIEW
```
- **Тип**: `REFERENCE` (Read Only)

### 27. Schools & Classes
```
SCHOOLS_VIEW
CLASS_MANAGE
```
- **Тип**: `REFERENCE` (Manageable)

### 28. Organizations
```
ORGANIZATION_VIEW
ORGANIZATION_CREATE
ORGANIZATION_UPDATE
ORGANIZATION_DELETE
ORGANIZATION_MANAGE
```
- **Тип**: `CRUD`
- **Extensions**: `MANAGE`
- **Исключение**: №5 (CRUD + MANAGE)
- **Примечание**: `UPDATE` вместо `EDIT` — исторический артефакт, будет исправлен

### 29. System & Health
```
SYSTEM_ADMIN_CREATE
SYSTEM_ADMIN_INVITATION_RESEND
SYSTEM_HEALTH_VIEW
TAG_MANAGE
ACCESS_RECOVERY_MANAGE
```
- **Тип**: `ADMINISTRATIVE`

### 30. Onboarding
```
ONBOARDING_ACCESS
```
- **Тип**: `ADMINISTRATIVE`

### 31. Workspaces (backend-computed)
```
SYSTEM_WORKSPACE
ADMIN_WORKSPACE
CONTENT_WORKSPACE
TEACHER_WORKSPACE
STUDENT_WORKSPACE
PARENT_WORKSPACE
```
- **Тип**: `ADMINISTRATIVE` (backend-computed)

---

## Итог: Сводные метрики

### Архитектурные метрики

| Показатель | Значение |
|---|---|
| Бизнес-агрегатов | 31 |
| Соответствуют выбранной модели | 29 |
| Имеют документированные архитектурные исключения | 2 (Users, Organizations) |

### Технические метрики

| Показатель | Значение |
|---|---|
| Полностью синхронизированы (Catalog ↔ Backend) | 24 |
| Требуют добавления в PermissionCatalog | 7 |
| Кодов для добавления | 27 |
| Кодов для удаления (устаревшие) | ~65 |
| Кодов для MERGE (AUDIT_VIEW → AUDIT_READ) | 1 |
| Кодов для RENAME (USER_VERIFY_EMAIL → EMAIL_VERIFICATION_MANAGE) | 1 |
| Финальное количество permissions | ~130 |

---

## Сводная таблица агрегатов

| № | Агрегат | Тип | Extensions | Статус |
|---|---|---|---|---|
| 1 | Dashboard | `ADMINISTRATIVE` | — | ✅ |
| 2 | User Management | `ADMINISTRATIVE` | — | ⚠️ Искл. №1 |
| 3 | Staff / Administrators | `ADMINISTRATIVE` | — | ✅ |
| 4 | Roles | `ADMINISTRATIVE` | — | ✅ |
| 5 | Permissions | `ADMINISTRATIVE` | — | ✅ |
| 6 | Invitations | `REFERENCE` | — | ⚠️ Искл. №2 |
| 7 | Audit | `ADMINISTRATIVE` | — | ✅ |
| 8 | Settings | `ADMINISTRATIVE` | — | ✅ |
| 9 | Subjects | `REFERENCE` | — | ✅ |
| 10 | Programs | `CRUD` | — | ✅ |
| 11 | Program → Curriculum | `CRUD` | ARCHIVE, RESTORE, REQUEST_CREATE, REQUEST_MODERATE | ✅ |
| 12 | Curriculum | `CRUD` | PUBLISH, ARCHIVE | ✅ |
| 13 | Topics | `CRUD` | — | ⚠️ ADD 3 кода |
| 14 | Lessons | `CRUD` | — | ⚠️ ADD 3 кода |
| 15 | Sections | `REFERENCE` (Read Only) | — | ⚠️ Искл. №3 |
| 16 | Questions | `CRUD` | PUBLISH, MANAGE, ANSWER | ✅ |
| 17 | Quiz | `CRUD` | PUBLISH, ARCHIVE, ASSIGN, REVIEW, ATTEMPT | ✅ |
| 18 | Drafts | `WORKFLOW` | — | ⚠️ ADD 9 кодов |
| 19 | Moderation | `WORKFLOW` | — | ⚠️ ADD 7 кодов |
| 20 | GradeSubject | `CRUD` | — | ⚠️ ADD 4 кода |
| 21 | Grading | `REFERENCE` | — | ⚠️ ADD 2 кода |
| 22 | Content Versioning | `ADMINISTRATIVE` | — | ⚠️ ADD 1 код |
| 23 | Media Library | `REFERENCE` (Read Only) | — | ⚠️ Искл. №4 |
| 24 | Content Publication | `ADMINISTRATIVE` | — | ✅ |
| 25 | Exercises & Scenarios | `REFERENCE` (Read Only) | — | ⚠️ Искл. №4 |
| 26 | Directories | `REFERENCE` (Read Only) | — | ✅ |
| 27 | Schools & Classes | `REFERENCE` (Manageable) | — | ✅ |
| 28 | Organizations | `CRUD` | MANAGE | ⚠️ Искл. №5 |
| 29 | System & Health | `ADMINISTRATIVE` | — | ✅ |
| 30 | Onboarding | `ADMINISTRATIVE` | — | ✅ |
| 31 | Workspaces | `ADMINISTRATIVE` | — | ✅ |
