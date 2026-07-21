# Техническая спецификация: Learning Area

**Версия:** 2.0
**Дата:** 2026-07-16
**Статус:** Approved for Implementation
**Основание:** ADR-001 (Approved)

---

## 1. Модель данных

### 1.1 Таблица `learning_area`

```sql
CREATE TABLE learning_area (
    id              BIGSERIAL PRIMARY KEY,
    code            VARCHAR(50)  NOT NULL,
    name            VARCHAR(100) NOT NULL,
    name_key        VARCHAR(255) NOT NULL,
    description_key VARCHAR(255),
    icon            VARCHAR(50),
    color           VARCHAR(20),
    sort_order      INT          NOT NULL,
    is_active       BOOLEAN      NOT NULL DEFAULT true,
    created_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    version         BIGINT       NOT NULL DEFAULT 0,
    created_by      BIGINT       NOT NULL,
    updated_by      BIGINT       NOT NULL,
    deleted_at      TIMESTAMP,
    is_deleted      BOOLEAN      NOT NULL DEFAULT false,

    CONSTRAINT uk_learning_area_code UNIQUE (code)
);

CREATE INDEX idx_learning_area_active ON learning_area(is_active);
CREATE INDEX idx_learning_area_sort   ON learning_area(sort_order);
```

**Поля:**

| Поле | Тип | Ограничения | Комментарий |
|------|-----|-------------|-------------|
| `id` | BIGSERIAL | PK | Identity |
| `code` | VARCHAR(50) | NOT NULL, UNIQUE | Стабильный идентификатор (slug: `stem`, `humanities`) |
| `name` | VARCHAR(100) | NOT NULL | Значение по умолчанию (EN), дублируется в i18n |
| `name_key` | VARCHAR(255) | NOT NULL | `learning.area.{code}.name` |
| `description_key` | VARCHAR(255) | NULL | `learning.area.{code}.description` |
| `icon` | VARCHAR(50) | NULL | Material icon name или emoji |
| `color` | VARCHAR(20) | NULL | Hex-цвет (#4CAF50) |
| `sort_order` | INT | NOT NULL | Порядок сортировки |
| `is_active` | BOOLEAN | NOT NULL DEFAULT true | Мягкая деактивация |
| `created_at` | TIMESTAMP | NOT NULL | |
| `updated_at` | TIMESTAMP | NOT NULL | |
| `version` | BIGINT | NOT NULL DEFAULT 0 | Optimistic locking |
| `created_by` | BIGINT | NOT NULL | |
| `updated_by` | BIGINT | NOT NULL | |
| `deleted_at` | TIMESTAMP | NULL | Soft delete |
| `is_deleted` | BOOLEAN | NOT NULL DEFAULT false | Soft delete |

**Обоснование решений:**
- `sort_order` НЕ unique — не блокирует будущий parent_id
- `description_key` nullable — описание необязательно
- `icon`, `color` — в таблице, а не в конфиге UI, чтобы избежать рассинхронизации
- Все поля аудита как в `ContentBaseEntity`

### 1.2 Изменения в `subject`

```sql
ALTER TABLE subject
    ADD COLUMN learning_area_id BIGINT,
    ADD CONSTRAINT fk_s_learning_area
        FOREIGN KEY (learning_area_id) REFERENCES learning_area(id);

ALTER TABLE subject_dictionary
    ADD COLUMN learning_area_id BIGINT,
    ADD CONSTRAINT fk_sd_learning_area
        FOREIGN KEY (learning_area_id) REFERENCES learning_area(id);
```

- `learning_area_id` — **nullable** (обратная совместимость)
- FK добавляется в **обе таблицы** (`subject` + `subject_dictionary`)
- Без `NOT NULL` — существующие Subject остаются валидными

### 1.3 Java Entity

**Новый файл:** `dictionary/learningarea/entity/LearningAreaEntity.java`

```java
package ru.ildar.schoolpoint.dictionary.learningarea.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.*;
import lombok.*;
import ru.ildar.schoolpoint.common.entity.ContentBaseEntity;

@Entity(name = "DictionaryLearningAreaEntity")
@Table(name = "learning_area", uniqueConstraints = {
    @UniqueConstraint(name = "uk_learning_area_code", columnNames = "code")
})
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class LearningAreaEntity extends ContentBaseEntity {

    @NotBlank
    @Size(max = 50)
    @Column(nullable = false, length = 50)
    private String code;

    @NotBlank
    @Size(max = 100)
    @Column(nullable = false, length = 100)
    private String name;

    @Column(name = "name_key", nullable = false, length = 255)
    private String nameKey;

    @Column(name = "description_key", length = 255)
    private String descriptionKey;

    @Size(max = 50)
    @Column(length = 50)
    private String icon;

    @Size(max = 20)
    @Column(length = 20)
    private String color;

    @NotNull
    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder;

    @Column(name = "is_active", nullable = false)
    private Boolean isActive = true;

    // constructor, update(), activate(), deactivate(), markDeleted(), restore()
}
```

**Изменения в SubjectEntity (обе таблицы):**

```java
// dictionary/subject/entity/SubjectEntity.java
@ManyToOne(fetch = FetchType.LAZY)
@JoinColumn(name = "learning_area_id")
private LearningAreaEntity learningArea;

// subject_dictionary/entity/SubjectEntity.java
@ManyToOne(fetch = FetchType.LAZY)
@JoinColumn(name = "learning_area_id")
private LearningAreaEntity learningArea;
```

### 1.4 Пакетная структура

Self-contained модуль (без дублирования DTO):

```
dictionary/
├── learningarea/
│   ├── entity/
│   │   └── LearningAreaEntity.java
│   ├── dto/
│   │   ├── LearningAreaResponse.java
│   │   ├── LearningAreaCreateRequest.java
│   │   ├── LearningAreaUpdateRequest.java
│   │   └── PatchLearningAreaRequest.java
│   ├── mapper/
│   │   └── LearningAreaMapper.java
│   ├── repository/
│   │   └── LearningAreaRepository.java
│   ├── service/
│   │   └── LearningAreaService.java
│   └── controller/
│       └── LearningAreaController.java
```

**Обоснование:** LearningArea — самостоятельный справочник (Dictionary), а не часть Subject. Self-contained структура предотвращает дублирование DTO (в отличие от SubjectType, где DTO продублированы между `dictionary/subjecttype/dto/` и `subjects/dto/`).

---

## 2. RBAC

### 2.1 Permission Catalog (`permission-catalog.yaml`)

Новый ресурс `LEARNING_AREA` (Dictionary model):

```yaml
  LEARNING_AREA:
    resourceId: R-0055
    owner: curriculum
    resourceType: DICTIONARY
    resourceLayer: PUBLIC
    domain: CURRICULUM
    category: CURRICULUM
    ui:
      icon: layers
      order: 72
      navigationGroup: CURRICULUM
    defaultRequires:
      - LEARNING_AREA_VIEW
    defaultScope:
      - GLOBAL
    defaultOwnership: ANY
    defaultAudit: OPTIONAL
    defaultVisibility: PUBLIC
    permissions:
      - action: MANAGE
        id: 1453
        kind: CRUD
        displayName: "Управление областями знаний"
        shortDescription: "Управление областями знаний."
        longDescription: |
          Позволяет создавать, изменять и удалять области знаний (Learning Areas).
          Не позволяет управлять предметами или типами предметов — для этого используются отдельные разрешения.
        technicalDescription: "Create, update, and delete learning areas"
        risk: MEDIUM
        lifecycle:
          status: ACTIVE
        sinceVersion: 1
        implies:
          - LEARNING_AREA_VIEW
      - action: VIEW
        id: 1454
        kind: CRUD
        displayName: "Просмотр областей знаний"
        shortDescription: "Просмотр списка областей знаний."
        longDescription: |
          Позволяет просматривать справочник областей знаний (Learning Areas).
          Не позволяет изменять, добавлять или удалять области знаний.
        technicalDescription: "View learning areas"
        risk: LOW
        lifecycle:
          status: ACTIVE
        sinceVersion: 1
        audit: NONE
```

### 2.2 PermissionCode.java

```java
// ---- LEARNING_AREA ----
public static final String LEARNING_AREA_VIEW = "LEARNING_AREA_VIEW";
public static final String LEARNING_AREA_MANAGE = "LEARNING_AREA_MANAGE";
```

### 2.3 Sidebar

Страница Learning Areas отображается при наличии `LEARNING_AREA_MANAGE` (Dictionary model).

### 2.4 @PreAuthorize

```java
// LearningAreaController
@GetMapping       → LEARNING_AREA_VIEW
@GetMapping("/{id}") → LEARNING_AREA_VIEW
@PostMapping      → LEARNING_AREA_MANAGE
@PutMapping("/{id}")  → LEARNING_AREA_MANAGE
@PatchMapping("/{id}") → LEARNING_AREA_MANAGE
@DeleteMapping("/{id}") → LEARNING_AREA_MANAGE

// SubjectController (изменения)
// learningAreaId в запросе — проверка LEARNING_AREA_VIEW (для чтения существующих LA)
// subjectTypeId (без изменений) — SUBJECT_TYPE_VIEW + SUBJECT_MANAGE
```

---

## 3. REST API

### 3.1 LearningAreaController

```
Base path: /api/v1/learning-areas

GET    /api/v1/learning-areas                → List<LearningAreaResponse>
GET    /api/v1/learning-areas/{id}           → LearningAreaResponse
POST   /api/v1/learning-areas                → LearningAreaResponse (201)
PUT    /api/v1/learning-areas/{id}           → LearningAreaResponse
PATCH  /api/v1/learning-areas/{id}           → LearningAreaResponse
DELETE /api/v1/learning-areas/{id}           → 204 No Content
```

### 3.2 DTO

```java
// LearningAreaResponse
public record LearningAreaResponse(
    Long id,
    String code,
    String name,
    String description,
    String icon,
    String color,
    Integer sortOrder,
    Boolean active
) {}

// LearningAreaCreateRequest
public record LearningAreaCreateRequest(
    @NotBlank @Size(max = 50) String code,
    @NotBlank @Size(max = 100) String name,
    @Size(max = 255) String description,
    @Size(max = 50) String icon,
    @Size(max = 20) String color,
    @NotNull @Min(0) Integer sortOrder
) {}

// LearningAreaUpdateRequest
public record LearningAreaUpdateRequest(
    @NotBlank @Size(max = 100) String name,
    @Size(max = 255) String description,
    @Size(max = 50) String icon,
    @Size(max = 20) String color,
    @NotNull @Min(0) Integer sortOrder,
    @NotNull Boolean isActive
) {}

// PatchLearningAreaRequest
public record PatchLearningAreaRequest(
    @Size(max = 100) String name,
    @Size(max = 255) String description,
    @Size(max = 50) String icon,
    @Size(max = 20) String color,
    @Min(0) Integer sortOrder,
    Boolean isActive
) {}
```

### 3.3 Изменения в Subject DTO

**dictionary/subject/dto/SubjectResponse.java** (class):
```java
private Long learningAreaId;
private String learningAreaName;
```

**subjects/dto/SubjectResponse.java** (record):
```java
Long learningAreaId,
String learningAreaName,
```

**dictionary/subject/dto/SubjectCreateRequest.java** (class):
```java
private Long learningAreaId;  // nullable
```

**subjects/dto/CreateSubjectRequest.java** (record):
```java
@Positive Long learningAreaId  // nullable
```

**subjects/dto/PatchSubjectRequest.java** (record):
```java
Long learningAreaId  // nullable (уже есть typeId, sortOrder, isActive)
```

**dictionary/subject/dto/SubjectUpdateRequest.java** — `Long learningAreaId` (nullable)
**subjects/dto/UpdateSubjectRequest.java** — без изменений (этот record содержит только name)

### 3.4 SubjectController — фильтр по LearningArea

```java
// SubjectController.getAll()
@GetMapping
@PreAuthorize("hasAuthority(T(...PermissionCode).SUBJECT_VIEW)")
public Page<SubjectResponse> getAll(
        @RequestParam(required = false) String search,
        @RequestParam(required = false) Long learningAreaId,
        @PageableDefault(size = 20, sort = "name") Pageable pageable
) {
    if (learningAreaId != null) {
        return subjectService.searchByLearningArea(learningAreaId, pageable)
                .map(mapper::toResponse);
    }
    return subjectService.search(search, pageable)
            .map(mapper::toResponse);
}
```

**SubjectRepository:**
```java
Page<SubjectEntity> findByLearningAreaIdAndIsDeletedFalse(Long learningAreaId, Pageable pageable);
```

**SubjectService:**
```java
@Transactional(readOnly = true)
public Page<SubjectEntity> searchByLearningArea(Long learningAreaId, Pageable pageable) {
    return repository.findByLearningAreaIdAndIsDeletedFalse(learningAreaId, pageable);
}
```

### 3.6 N+1 prevention

Для избежания N+1 запросов при отображении списка Subject:

```java
// SubjectRepository (subjects/repository/)
@Query("SELECT s FROM SubjectEntity s LEFT JOIN FETCH s.type LEFT JOIN FETCH s.learningArea")
Page<SubjectEntity> findAllWithJoins(Pageable pageable);

@Query("SELECT s FROM SubjectEntity s LEFT JOIN FETCH s.type LEFT JOIN FETCH s.learningArea WHERE s.learningArea.id = :learningAreaId")
Page<SubjectEntity> findByLearningAreaIdWithJoins(Long learningAreaId, Pageable pageable);
```

**SubjectService** использует `findAllWithJoins()` вместо `findAll()`.

Аналогично для `dictionary/subject/repository/DictionarySubjectRepository`:
```java
@EntityGraph(attributePaths = {"subjectType", "learningArea"})
Page<SubjectEntity> findByIsDeletedFalseOrderBySortOrderAsc(Pageable pageable);
```

### 3.7 Error handling

При создании/обновлении Subject с `learningAreaId`:
- Если `learningAreaId != null` и LearningArea не существует → `NotFoundException` → 404
- Если `learningAreaId != null` и LearningArea не активна → `BusinessException` → 400
- Если `learningAreaId == null` — пропускаем (LearningArea не обязательна)

При удалении LearningArea:
- Если LearningArea используется Subject → `BusinessException` → 400 (консистентно с SubjectTypeService)

---

## 4. Flyway миграции

Номер следующей миграции: **V68** (текущая последняя — V67).

### 4.1 V68__create_learning_area.sql

```sql
-- =============================================================================
-- V68: Create learning_area table and add FK to subject tables
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Create learning_area table
-- ---------------------------------------------------------------------------
CREATE TABLE learning_area (
    id              BIGSERIAL PRIMARY KEY,
    code            VARCHAR(50)  NOT NULL,
    name            VARCHAR(100) NOT NULL,
    name_key        VARCHAR(255) NOT NULL,
    description_key VARCHAR(255),
    icon            VARCHAR(50),
    color           VARCHAR(20),
    sort_order      INT          NOT NULL,
    is_active       BOOLEAN      NOT NULL DEFAULT true,
    created_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    version         BIGINT       NOT NULL DEFAULT 0,
    created_by      BIGINT       NOT NULL,
    updated_by      BIGINT       NOT NULL,
    deleted_at      TIMESTAMP,
    is_deleted      BOOLEAN      NOT NULL DEFAULT false,
    CONSTRAINT uk_learning_area_code UNIQUE (code)
);

CREATE INDEX idx_learning_area_active ON learning_area(is_active);
CREATE INDEX idx_learning_area_sort   ON learning_area(sort_order);

-- ---------------------------------------------------------------------------
-- 2. Add FK to subject (new dictionary entity)
-- ---------------------------------------------------------------------------
ALTER TABLE subject
    ADD COLUMN learning_area_id BIGINT,
    ADD CONSTRAINT fk_s_learning_area
        FOREIGN KEY (learning_area_id) REFERENCES learning_area(id);

CREATE INDEX idx_subject_learning_area ON subject(learning_area_id);

-- ---------------------------------------------------------------------------
-- 3. Add FK to subject_dictionary (legacy dictionary entity)
-- ---------------------------------------------------------------------------
ALTER TABLE subject_dictionary
    ADD COLUMN learning_area_id BIGINT,
    ADD CONSTRAINT fk_sd_learning_area
        FOREIGN KEY (learning_area_id) REFERENCES learning_area(id);

CREATE INDEX idx_subject_dictionary_learning_area ON subject_dictionary(learning_area_id);
```

### 4.2 V69__seed_default_learning_areas.sql

```sql
-- =============================================================================
-- V69: Seed default Learning Areas
-- =============================================================================
-- Состав набора определяется отдельной спецификацией.

INSERT INTO learning_area (code, name, name_key, icon, color, sort_order, is_active)
VALUES
    ('stem',        'STEM',        'learning.area.stem.name',        'science',  '#4CAF50', 10, true),
    ('humanities',  'Humanities',  'learning.area.humanities.name',  'menu-book','#FF9800', 20, true),
    ('languages',   'Languages',   'learning.area.languages.name',   'language', '#2196F3', 30, true),
    ('arts',        'Arts',        'learning.area.arts.name',        'palette',  '#E91E63', 40, true),
    ('sports',      'Sports',      'learning.area.sports.name',      'sports',   '#009688', 50, true),
    ('business',    'Business',    'learning.area.business.name',    'business', '#607D8B', 60, true),
    ('technology',  'Technology',  'learning.area.technology.name',  'computer', '#3F51B5', 70, true)
ON CONFLICT (code) DO NOTHING;

INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
VALUES
    ('learning.area.stem.name',       'EN', 'STEM',        NOW(), NOW()),
    ('learning.area.humanities.name', 'EN', 'Humanities',  NOW(), NOW()),
    ('learning.area.languages.name',  'EN', 'Languages',   NOW(), NOW()),
    ('learning.area.arts.name',       'EN', 'Arts',        NOW(), NOW()),
    ('learning.area.sports.name',     'EN', 'Sports',      NOW(), NOW()),
    ('learning.area.business.name',   'EN', 'Business',    NOW(), NOW()),
    ('learning.area.technology.name', 'EN', 'Technology',  NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;
```

### 4.3 V70__add_learning_area_permissions.sql

```sql
-- =============================================================================
-- V70: Add LEARNING_AREA permissions
-- =============================================================================

-- Внимание: колонка description удалена в V58.
-- Используем short_description, long_description, domain.
INSERT INTO permissions (id, code, name, category, active, assignable, domain,
                         short_description, long_description)
VALUES
    (1453, 'LEARNING_AREA_MANAGE', 'Manage Learning Areas',
     'CURRICULUM', true, true, 'CURRICULUM',
     'Manage learning areas.',
     'Create, update, and delete learning areas. Does not allow managing subjects or subject types.'),
    (1454, 'LEARNING_AREA_VIEW', 'View Learning Areas',
     'CURRICULUM', true, true, 'CURRICULUM',
     'View learning areas.',
     'View learning areas for selection in forms and ComboBox. Does not allow creating or modifying learning areas.')
ON CONFLICT (id) DO NOTHING;

-- Assign to ADMINISTRATOR and SYSTEM_ADMIN roles
INSERT INTO role_permissions (role_id, permission_id, created_at)
SELECT r.id, p.id, NOW()
FROM roles r CROSS JOIN permissions p
WHERE r.code IN ('ADMINISTRATOR', 'SYSTEM_ADMIN')
  AND p.code IN ('LEARNING_AREA_MANAGE', 'LEARNING_AREA_VIEW')
ON CONFLICT DO NOTHING;

-- i18n keys
INSERT INTO i18n_translations (translation_key, language, value, created_at, updated_at)
VALUES
    ('permission.learning_area_manage.name',        'EN', 'Manage Learning Areas',       NOW(), NOW()),
    ('permission.learning_area_manage.description',  'EN', 'Manage learning areas',       NOW(), NOW()),
    ('permission.learning_area_view.name',           'EN', 'View Learning Areas',          NOW(), NOW()),
    ('permission.learning_area_view.description',    'EN', 'View learning areas for selection in forms and ComboBox', NOW(), NOW())
ON CONFLICT (translation_key, language) DO NOTHING;
```

### 4.4 Порядок миграций

```
V68__create_learning_area.sql           ← таблица + FK
V69__seed_default_learning_areas.sql    ← seed data (idempotent)
V70__add_learning_area_permissions.sql  ← permissions + i18n
```

---

## 5. OpenAPI (springdoc)

Аннотации в контроллере:

```java
@Tag(name = "Learning Areas", description = "API for managing learning areas")
@RestController
@RequestMapping("/api/v1/learning-areas")
@Validated
public class LearningAreaController {

    @Operation(summary = "Get all active learning areas")
    @ApiResponse(responseCode = "200", description = "Successful retrieval",
        content = @Content(schema = @Schema(implementation = LearningAreaResponse.class)))
    @GetMapping
    @PreAuthorize("hasAuthority(T(...PermissionCode).LEARNING_AREA_VIEW)")
    public List<LearningAreaResponse> getAll() { ... }

    @Operation(summary = "Get learning area by ID")
    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority(T(...PermissionCode).LEARNING_AREA_VIEW)")
    public LearningAreaResponse getById(@PathVariable @Positive Long id) { ... }

    @Operation(summary = "Create a new learning area")
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority(T(...PermissionCode).LEARNING_AREA_MANAGE)")
    public LearningAreaResponse create(@RequestBody @Valid LearningAreaCreateRequest req) { ... }

    @Operation(summary = "Update an existing learning area")
    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority(T(...PermissionCode).LEARNING_AREA_MANAGE)")
    public LearningAreaResponse update(@PathVariable @Positive Long id,
                                       @RequestBody @Valid LearningAreaUpdateRequest req) { ... }

    @Operation(summary = "Partially update a learning area")
    @PatchMapping("/{id}")
    @PreAuthorize("hasAuthority(T(...PermissionCode).LEARNING_AREA_MANAGE)")
    public LearningAreaResponse partialUpdate(@PathVariable @Positive Long id,
                                              @RequestBody @Valid PatchLearningAreaRequest req) { ... }

    @Operation(summary = "Delete a learning area")
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority(T(...PermissionCode).LEARNING_AREA_MANAGE)")
    public void delete(@PathVariable @Positive Long id) { ... }
}
```

---

## 6. Seed data

### 6.1 Состав

Конкретный набор Learning Areas и порядок определяются отдельной спецификацией (не в ADR, не в этом документе). Ожидаемый состав:

| code | Пример name (EN) | icon | color | sortOrder |
|------|-------------------|------|-------|-----------|
| `stem` | STEM | `science` | `#4CAF50` | 10 |
| `humanities` | Humanities | `menu-book` | `#FF9800` | 20 |
| `languages` | Languages | `language` | `#2196F3` | 30 |
| `arts` | Arts | `palette` | `#E91E63` | 40 |
| `sports` | Sports | `sports` | `#009688` | 50 |
| `business` | Business | `business` | `#607D8B` | 60 |
| `technology` | Technology | `computer` | `#3F51B5` | 70 |

### 6.2 I18n ключи

```
learning.area.{code}.name            → "STEM", "Humanities", ...
learning.area.{code}.description     → опционально
```

Шаблон соответствует существующему паттерну (V22: `subject.type.{code}.name`).

### 6.3 Subject → LearningArea mapping

Начальные маппинги Subject → LearningArea в seed data **не включаются**. Таблицы `subject_type` и `subject` пусты — пользователь наполняет их через UI. Маппинг будет создаваться вместе с Subject.

---

## 7. Frontend

### 7.1 Новая страница: Learning Areas

- **Путь:** `/dictionaries/learning-areas`
- **Permission:** `LEARNING_AREA_MANAGE` (sidebar), `LEARNING_AREA_VIEW` (просмотр)
- **Компоненты:**
  - DataTable: code, name, icon, color (chip), sortOrder, isActive (toggle)
  - Create/Edit dialog: code (readonly после создания), name, icon picker, color picker, sortOrder
  - Delete с подтверждением (проверка на использование в Subject)
- **Действия:** Create, Edit, Delete, Activate/Deactivate, soft-delete (archive)

### 7.2 Изменения на странице Subjects

- **Subject DataTable:**
  - Добавить колонку "Learning Area" (code + name, отображается как chip с цветом)
  - Добавить фильтр "Learning Area" (multiselect/dropdown)
- **Subject Create/Edit form:**
  - Добавить поле "Learning Area" — Autocomplete/Select (загружается из `/api/v1/learning-areas`)
  - Поле необязательное (nullable)

### 7.3 Навигация

- Добавить пункт "Learning Areas" в группу "Curriculum" / "Dictionaries"
- Sidebar: `LEARNING_AREA_MANAGE`

### 7.4 Screen permission

Добавить screen `reference_learning_areas` в `screens` + `screen_permissions` (аналогично `reference_subjects`).

```sql
INSERT INTO screens (code, name_key, workspace)
VALUES ('reference_learning_areas', 'screen.reference_learning_areas', 'ADMIN');

INSERT INTO screen_permissions (screen_code, permission_id)
SELECT 'reference_learning_areas', id FROM permissions WHERE code = 'LEARNING_AREA_MANAGE';
```

---

## 8. План внедрения

### Фаза 1: Backend (4-5 дней)

| День | Задача | Файлы |
|------|--------|-------|
| 1 | Entity + Repository + Migration V68 | `LearningAreaEntity.java`, `LearningAreaRepository.java`, `V68__create_learning_area.sql` |
| 2 | DTO + Mapper + Service + Controller | `LearningArea*.java` (dto, mapper, service, controller) + Migrations V69-V70 |
| 3 | Subject changes (entity, DTO, mapper, service) | `SubjectEntity.java` (оба), `SubjectResponse.java` (оба), `SubjectCreateRequest.java` и т.д. |
| 4 | Validation + Error handling + Tests | SubjectService.update (resolve LearningArea), Unit tests |
| 5 | Permission catalog + PermissionCode + i18n | `permission-catalog.yaml`, `PermissionCode.java`, i18n_translations |

### Фаза 2: Frontend (3-4 дня)

| День | Задача |
|------|--------|
| 1 | Страница Learning Areas (DataTable + Create/Edit dialog) |
| 2 | Страница Learning Areas (Delete + Activate/Deactivate) |
| 3 | Subject page: колонка + фильтр Learning Area |
| 4 | Subject form: поле выбора Learning Area |

### Фаза 3: Интеграция и тестирование (2 дня)

- Интеграционные тесты (Security — Dictionary CRUD)
- E2E тесты (create subject → assign Learning Area → verify filter)
- Регрессионное тестирование Subject CRUD без Learning Area

---

## 9. Ограничения и допущения

1. **LearningArea — плоский справочник.** parent_id не добавляется. При необходимости иерархии — отдельный ADR и миграция.
2. **Subject → ровно одна LearningArea.** При необходимости ManyToMany — отдельный ADR.
3. **LearningArea не влияет на бизнес-логику.** Оценки, расписание, учебные планы, достижения не изменяются.
4. **SubjectType не изменяется.** SubjectType (core/elective) и LearningArea (domain) остаются ортогональными.
5. **Две SubjectEntity.** FK добавляется в обе таблицы. Консолидация `subject_dictionary` в `subject` — отдельный проект.

---

## 10. Путь миграции к EducationStandard (справочно)

При появлении поддержки нескольких образовательных стандартов:

1. Создать таблицу `education_standard`
2. Добавить `education_standard_id BIGINT` в `learning_area` (nullable, потом NOT NULL)
3. Создать стандарт "по умолчанию" для существующих LearningArea
4. Обновить `learning_area.education_standard_id`
5. Сделать `education_standard_id` NOT NULL
6. API LearningArea — добавить фильтр по `education_standard_id` (если null — legacy mode)

Все существующие Subject продолжают работать без изменений.
