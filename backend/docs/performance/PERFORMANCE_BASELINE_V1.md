# Performance Baseline v1

## Описание

Первый официальный Performance Baseline проекта SchoolPoint.

Фиксирует текущие показатели производительности для **GradeSubject** образовательного модуля. Все будущие изменения производительности должны сравниваться с этой точкой отсчёта.

---

## Baseline Record

| Field | Value |
|---|---|
| **Baseline Version** | **V1** |
| **Date** | 2026-07-25 |
| **Iteration** | 2 |
| **Module** | Education Content |
| **Entity** | `GradeSubject` |
| **Scenario** | List (findByProgram) |
| **Page Size** | 20 |
| **SQL Count** | **2** (1 main query + 1 batch curricula query) |
| **HQL/JPQL Queries** | 1 |
| **Native SQL Statements** | 2 |
| **Collection Fetches** | 1 (batch) |
| **Hibernate Batch Fetch** | 32 |
| **Entity Loads** | 10 GradeSubject + N curricula |
| **Status** | **Accepted** |
| **Decision** | No code changes required |

### Detail Scenario

| Endpoint | SQL Count | Collection Fetches | EntityGraph |
|---|---|---|---|
| `GET /api/v1/grade-subjects` (search) | 2 | 1 (batch) | `{program, subject, grade}` |
| `GET /api/v1/grade-subjects/by-program/{id}` | 2 | 1 (batch) | `{program, subject, grade}` |
| `GET /api/v1/grade-subjects/{id}` | 1 | 0 | `{program, subject, grade, curricula}` |

---

## Конфигурация Hibernate на момент Baseline

```yaml
# config/database.yml
spring.jpa.properties.hibernate:
  default_batch_fetch_size: 32
  batch_versioned_data: true
  order_inserts: true
  order_updates: true
  jdbc.batch_size: 50

spring.jpa:
  open-in-view: false
  show-sql: false
  hibernate.ddl-auto: none
```

---

## Сценарий воспроизведения

1. Убедиться, что БД PostgreSQL запущена
2. Выполнить:
   ```bash
   mvn test -Dtest="GradeSubjectPerformanceMeasurementTest"
   ```
3. Сравнить результаты с таблицей в разделе Detail Scenario

---

## Критерий ухудшения

Следующие изменения считаются ухудшением производительности относительно Baseline V1:

- **Увеличение SQL Count** для list-запросов с 2 до >2
- **Появление N+1** (collectionFetchCount > 1 для одного типа коллекции)
- **Увеличение времени выполнения** более чем на 50% от baseline
- **Увеличение entityLoadCount** без изменения бизнес-логики

---

## История

| Версия | Дата | Изменение | Причина |
|---|---|---|---|
| V1 | 2026-07-25 | Создан | Iteration 2 — GradeSubject Performance Investigation |

---

## Ссылки

- [GradeSubject Performance Report](./grade-subject-performance.md)
- [Performance Investigation Template](./PERFORMANCE_INVESTIGATION_TEMPLATE.md)
- [Iteration 1B Report](../iteration-1b-report.md)
