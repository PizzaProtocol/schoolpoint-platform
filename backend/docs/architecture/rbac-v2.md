# RBAC Architecture v2 — SchoolPoint Permission Standard

> **Status:** ACTIVE
> **Supersedes:** v1 (legacy CRUD-only model)
> **Since:** catalogVersion 5

## Overview

SchoolPoint RBAC defines **three permission models** that cover every resource in the system. Every new entity must conform to exactly one model.

**Key principle:** A Business Entity combines CRUD (`VIEW`, `CREATE`, `EDIT`, `DELETE`) with **optional** lifecycle permissions. This is not a choice between two mutually exclusive sets — lifecycle permissions are additive on top of CRUD.

---

## 1. Three Permission Models

### 1.1 Dictionary (Справочник)

Reference data administratively maintained. Users _read_ dictionaries via UI components; only authorized users _manage_ them.

| Permission | Scope | Sidebar |
|---|---|---|
| `*_VIEW` | GET, Search, ComboBox, Autocomplete | ❌ No |
| `*_MANAGE` | CREATE, EDIT, DELETE | ✅ Yes (`*_MANAGE`) |

**Rules:**
- `*_VIEW` and `*_MANAGE` are **independent** — MANAGE does NOT imply VIEW
- If a user is expected to manage a dictionary through the UI, the role **MUST** include both `*_VIEW` and `*_MANAGE`. Granting only `*_MANAGE` is reserved for exceptional scenarios (e.g., backend-only integrations)
- Sidebar checks exactly **one** permission (`*_MANAGE`), never `*_VIEW`

**Examples:**
```
SUBJECT_VIEW / SUBJECT_MANAGE
SCHOOL_VIEW / SCHOOL_MANAGE
GRADE_SCALE_VIEW / GRADE_SCALE_MANAGE
TAG_VIEW / TAG_MANAGE
```

---

### 1.2 Admin Entity (Административная сущность)

Platform-level administrative entities with CRUD + specialized actions.

| Permission | Scope | Sidebar |
|---|---|---|
| `*_VIEW` | Open section, view list/details | ✅ Yes (`*_VIEW`) |
| `*_CREATE` | Create new entity | — |
| `*_EDIT` | Modify existing entity | — |
| `*_DELETE` | Delete entity | — |
| `*_SPECIAL` | Domain-specific actions (BLOCK, RESET, ASSIGN, GRANT) | — |

**Architectural exception:** Only USER, ROLE, PERMISSION use this model.

**Examples:**
```
USER_VIEW / USER_CREATE / USER_EDIT / USER_DELETE / USER_ACTIVATE / USER_DEACTIVATE
ROLE_VIEW / ROLE_CREATE / ROLE_EDIT / ROLE_DELETE / ROLE_ASSIGN
PERMISSION_VIEW / PERMISSION_CREATE / PERMISSION_EDIT / PERMISSION_DELETE / PERMISSION_GRANT
```

---

### 1.3 Business Entity (Бизнес-сущность)

Domain entities with a lifecycle. CRUD for basic operations + dedicated lifecycle permissions.

| Permission | Scope | Sidebar |
|---|---|---|
| `*_VIEW` | Open section, view list/details | ✅ Yes (`*_VIEW`) |
| `*_CREATE` | Create new entity | — |
| `*_EDIT` | Modify existing entity | — |
| `*_DELETE` | Delete entity | — |
| `*_LIFECYCLE` | State transitions (PUBLISH, ARCHIVE, APPROVE, ACTIVATE, etc.) | — |

**Rules:**
- Lifecycle permissions are **separate** from CRUD — `*_MANAGE` does NOT include them
- Each state transition gets its own permission

**Examples:**
```
TOPIC_VIEW / TOPIC_CREATE / TOPIC_EDIT / TOPIC_DELETE
  + TOPIC_PUBLISH / TOPIC_ARCHIVE / TOPIC_RESTORE

STUDENT_GRADE_VIEW / STUDENT_GRADE_CREATE / STUDENT_GRADE_EDIT
  + STUDENT_GRADE_APPROVE / STUDENT_GRADE_REJECT
```

---

## 2. Sidebar Rule

The sidebar navigation performs a **single-permission check** — never `ALL_OF`, never `OR` combinations.

Screen permissions are mapped exclusively through the `screen_permissions` table. Business logic permissions must never be hardcoded in frontend navigation components.

| Entity Type | Sidebar Permission |
|---|---|
| Dictionary | `*_MANAGE` |
| Admin Entity | `*_VIEW` |
| Business Entity | `*_VIEW` |

**Examples:**
```
REFERENCE_SUBJECTS  →  SUBJECT_MANAGE
USERS               →  USER_VIEW
TOPICS              →  TOPIC_VIEW
```

---

## 3. Complete Entity Classification

### Dictionaries (VIEW + MANAGE)

| Resource | Code Pattern |
|---|---|
| SUBJECT | `SUBJECT_VIEW` / `SUBJECT_MANAGE` |
| SUBJECT_TYPE | `SUBJECT_TYPE_VIEW` / `SUBJECT_TYPE_MANAGE` |
| TAG | `TAG_VIEW` / `TAG_MANAGE` |
| GRADE_LEVEL | `GRADE_LEVEL_VIEW` / `GRADE_LEVEL_MANAGE` |
| GRADE_SCALE | `GRADE_SCALE_VIEW` / `GRADE_SCALE_MANAGE` |
| GRADE_VALUE | `GRADE_VALUE_VIEW` / `GRADE_VALUE_MANAGE` |
| GRADE_RULE | `GRADE_RULE_VIEW` / `GRADE_RULE_MANAGE` |
| CLASS_TEMPLATE | `CLASS_TEMPLATE_VIEW` / `CLASS_TEMPLATE_MANAGE` |
| CLASS_LETTER | `CLASS_LETTER_VIEW` / `CLASS_LETTER_MANAGE` |
| SCHOOL | `SCHOOL_VIEW` / `SCHOOL_MANAGE` |
| SCHOOL_CLASS | `SCHOOL_CLASS_VIEW` / `SCHOOL_CLASS_MANAGE` |
| ACHIEVEMENT | `ACHIEVEMENT_VIEW` / `ACHIEVEMENT_MANAGE` |
| REWARD | `REWARD_VIEW` / `REWARD_MANAGE` |
| TITLE | `TITLE_VIEW` / `TITLE_MANAGE` |
| GAMIFICATION_RULE | `GAMIFICATION_RULE_VIEW` / `GAMIFICATION_RULE_MANAGE` |

### Admin Entities (Architectural Exception)

| Resource | Permissions |
|---|---|
| USER | VIEW, CREATE, EDIT, DELETE, ACTIVATE, DEACTIVATE, RESET_PASSWORD, FORCE_LOGOUT, EMAIL_VERIFY |
| ROLE | VIEW, CREATE, EDIT, DELETE, ASSIGN, ASSIGN_PERMISSION |
| PERMISSION | VIEW, CREATE, EDIT, DELETE, GRANT, REVOKE |

### Business Entities

| Resource | CRUD | Lifecycle |
|---|---|---|
| STUDENT_GRADE | VIEW, CREATE, EDIT | APPROVE, REJECT |
| COURSE | VIEW, CREATE, EDIT, DELETE | _(reserved: PUBLISH, ARCHIVE)_ |
| TOPIC | VIEW, CREATE, EDIT, DELETE | PUBLISH, ARCHIVE, RESTORE |
| CHAPTER | VIEW, CREATE, EDIT, DELETE | PUBLISH, ARCHIVE, RESTORE |
| ACTIVITY | VIEW, CREATE, EDIT, DELETE | PUBLISH, ARCHIVE, RESTORE |
| LESSON | VIEW, CREATE, EDIT, DELETE | PUBLISH, ARCHIVE, RESTORE |
| QUIZ | VIEW, CREATE, EDIT, DELETE | PUBLISH, ARCHIVE, REVIEW, ASSIGN, ATTEMPT |
| PROGRAM | VIEW, CREATE, EDIT, DELETE | ACTIVATE, DEACTIVATE |
| CURRICULUM | VIEW, CREATE, EDIT, DELETE | PUBLISH, ARCHIVE, RESTORE |
| PROGRAM_CURRICULUM | VIEW, CREATE, EDIT, DELETE | ACTIVATE, DEACTIVATE, ARCHIVE, RESTORE |
| CURRICULUM_GRADE_SUBJECT | VIEW, CREATE, EDIT, DELETE | ACTIVATE, DEACTIVATE |

---

## 4. Permission Naming Convention

```
<RESOURCE>_<ACTION>
```

**Actions by model:**

| Model | Allowed Actions |
|---|---|
| Dictionary | `VIEW`, `MANAGE` |
| Admin Entity | `VIEW`, `CREATE`, `EDIT`, `DELETE`, + domain-specific |
| Business Entity | `VIEW`, `CREATE`, `EDIT`, `DELETE`, + lifecycle actions |

**Lifecycle actions:** `PUBLISH`, `ARCHIVE`, `RESTORE`, `APPROVE`, `REJECT`, `ACTIVATE`, `DEACTIVATE`, `REVIEW`, `ASSIGN`, `ATTEMPT`

**Admin-specific actions** (not lifecycle): `GRANT`, `REVOKE`, `BLOCK`, `RESET_PASSWORD`, `FORCE_LOGOUT`

**Forbidden patterns:**
- ❌ `*_MANAGE` on Business entities (use explicit CRUD + lifecycle)
- ❌ `*_CREATE` / `*_EDIT` / `*_DELETE` on Dictionaries (use `*_MANAGE`)
- ❌ Sidebar checks `*_VIEW` on Dictionaries
- ❌ Sidebar checks multiple permissions (OR / ALL_OF)

---

## 5. Permission Lifecycle

```
ACTIVE
    ↓
DEPRECATED (with replacement)
    ↓
REMOVED (after full migration, min 1 version)
```

- Deprecated permissions are **never used in new code**
- Deprecated permissions remain in the database for existing role assignments
- Removal happens only after all roles have been migrated
- **REMOVED** permissions MUST NOT exist in `permission-catalog.yaml` — removal from the catalog is the final step

---

## 6. How to Add a New Permission

1. Classify the entity: **Dictionary**, **Admin Entity**, or **Business Entity**
2. Add the permission(s) to `permission-catalog.yaml`
3. Add constants to `PermissionCode.java`
4. Add i18n keys to `i18n_translations`
5. Create a Flyway migration to insert into `permissions` table
6. Assign to relevant roles via `role_permissions`
7. Create/update the screen permission mapping
8. Update `@PreAuthorize` annotations in controllers
9. Update imperative permission checks in services
10. Update tests

---

## 7. Permission Catalog Structure

```yaml
permissions:
  - id: <unique-integer>
    code: <RESOURCE_ACTION>
    resource: <RESOURCE>
    action: <ACTION>
    kind: DICTIONARY | CRUD | SECURITY | SYSTEM | WORKSPACE | SPECIAL
    model: DICTIONARY | ADMIN | BUSINESS    # ← v2 addition
    category: <UI_GROUP>
    domain: <BOUNDED_CONTEXT>
    displayName: "<Human-readable name>"
    description: "<Human-readable description>"
    status: ACTIVE | DEPRECATED
    sinceVersion: <int>
    deprecatedSinceVersion: <int>    # if DEPRECATED
    replacement: <CODE>              # if DEPRECATED
```

---

## 8. Version History

| Version | Date | Changes | Status |
|---|---|---|---|
| v1 | — | Legacy CRUD-only model | SUPERSEDED |
| v2 | catalogVersion 5 | Three-model architecture: Dictionary, Admin, Business. Sidebar rules. Lifecycle separation. | **ACTIVE** |
