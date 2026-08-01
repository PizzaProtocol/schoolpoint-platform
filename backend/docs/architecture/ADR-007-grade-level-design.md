# ADR-007: Grade Level Design

**Статус:** Approved
**Дата:** 2026-07-29
**Автор:** Architecture Board

---

## Контекст

SchoolPoint требует глобального справочника классов (Grade Levels) на уровне платформы. Записи этого справочника создаются один раз и используются во всех образовательных программах через связь `ProgramGrade`.

Модуль должен поддерживать все образовательные системы, присутствующие на платформе (Россия, Казахстан, Румыния, International, IB, Cambridge).

---

## Решения

### 1. GradeScheme отложен

На текущем этапе `GradeLevel` принадлежит напрямую `EducationSystem`:

```
EducationSystem
        │
        ▼
   GradeLevel
        │
        ▼
   ProgramGrade
```

После появления первой образовательной системы, содержащей несколько независимых схем уровней обучения (Cambridge Primary/Lower Secondary/IGCSE или IB MYP/DP), вводится сущность `GradeScheme` без изменения бизнес-смысла `ProgramGrade`:

```
EducationSystem
        │
        ▼
   GradeScheme  ← добавляется отдельной миграцией
        │
        ▼
   GradeLevel
        │
        ▼
   ProgramGrade
```

### 2. Название GradeLevel сохранено

`GradeLevel` (не `AcademicLevel`) — термин соответствует ubiquitous language проекта и уже используется во всей кодовой базе: таблица `grade_level`, API `/grade-levels`, сущности `GradeLevelEntity`, `ProgramGrade`.

### 3. displayName не добавлен

Текущая модель (`name` + `nameKey` для i18n) достаточна. `displayName` создаёт второй источник истины и риск расхождения данных. При появлении реального требования к краткой/полной форме отображения добавить `displayNameKey` через существующую i18n-систему.

### 4. `level` сохранён в БД

Колонка `level` в таблице `grade_level` сохранена для обратной совместимости. Новый код использует `sort_order`. Удаление `level` выполняется отдельной миграцией после полного перехода всех потребителей на `sort_order`.

### 5. Soft delete

Используется `isDeleted` + `deletedAt` (стандартный механизм `ContentBaseEntity`). Физическое удаление не применяется.

### 6. Partial unique index

Уникальность `(code, education_system_id)` обеспечивается частичным уникальным индексом:

```sql
CREATE UNIQUE INDEX uq_grade_level_code_system
    ON grade_level(code, education_system_id)
    WHERE is_deleted = FALSE;
```

Это позволяет создать новый класс с тем же кодом после soft delete предыдущего.

### 7. Archive заменён на activate/deactivate

`archive()` и `restore()` отсутствуют. Вместо них:
- `activate()` → `isActive = true`
- `deactivate()` → `isActive = false`

Это явно разделяет семантику (деактивация vs удаление) и исключает путаницу.

---

## Последствия

### Позитивные

- ✅ Чёткое DDD-разделение: `EducationSystem` → `GradeLevel` → `ProgramGrade`
- ✅ Масштабируемость: при появлении `GradeScheme` модель эволюционирует без изменения API
- ✅ Обратная совместимость: `level` сохранён, старый API не ломается
- ✅ Soft delete позволяет безопасно восстанавливать записи
- ✅ Partial unique index предотвращает дубликаты без блокировки восстановления

### Future-proofing

- `GradeScheme` добавляется в модель без изменения `ProgramGrade`
- `displayName` добавляется через i18n-систему без новой колонки
- `level` удаляется отдельной миграцией после полного перехода на `sort_order`

---

## Критерии пересмотра ADR

1. **Появление образовательной системы с несколькими схемами уровней** (Cambridge, IB) — необходимо ввести `GradeScheme`
2. **Требование краткой и полной формы отображения** — добавить `displayNameKey` через i18n
3. **Миграция всех потребителей с `level` на `sort_order`** — удалить колонку `level`
4. **Расширение платформы за пределы K–12** (университеты, колледжи) — пересмотреть терминологию

---

## Статус

**Approved** — 2026-07-29
