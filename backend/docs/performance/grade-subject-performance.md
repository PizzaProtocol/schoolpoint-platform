# GradeSubject N+1 Performance Investigation

## Цель исследования

Проверка гипотезы: **GradeSubject содержит проблему N+1 queries** при загрузке коллекции `curricula` в list-запросах.

## Гипотеза

Маппер `GradeSubjectMapper.toResponse()` всегда преобразует `curricula` в `GradeSubjectResponse.curricula`. List-запросы (`search`, `findByProgram`, `findBySubjectId`, `findByGradeId`) используют `@EntityGraph` без `curricula`. При вызове `getCurricula()` для каждого GradeSubject ожидался классический N+1:

```
1 (main query) + N (curricula queries)
```

## Архитектура

### Сущности и связи

```
GradeSubject
  ├── @ManyToOne(fetch=LAZY) → Program
  │     └── @ManyToOne(fetch=LAZY) → EducationSystemEntity
  ├── @ManyToOne(fetch=LAZY) → SubjectEntity
  │     ├── @ManyToOne(fetch=LAZY) → SubjectTypeEntity
  │     └── @ManyToOne(fetch=LAZY) → LearningAreaEntity
  ├── @ManyToOne(fetch=LAZY) → GradeLevelEntity (leaf)
  └── @OneToMany(mappedBy="gradeSubject", LAZY) → List<Curriculum>
      └── (Curriculum → GradeSubject — @ManyToOne LAZY, обратная связь)
```

### EntityGraph coverage

| Repository method | EntityGraph | Curricula? |
|---|---|---|
| `findByIdAndIsDeletedFalse` | `{program, subject, grade, curricula}` | ✅ Eager |
| `search` | `{program, subject, grade}` | ❌ LAZY |
| `findByProgramId*` (Page) | `{program, subject, grade}` | ❌ LAZY |
| `findByProgramIdAndIsDeletedFalseOrderBySortOrderAsc` | `{program, subject, grade}` | ❌ LAZY |
| `findBySubjectId*` | `{program, subject, grade}` | ❌ LAZY |
| `findByGradeId*` | `{program, subject, grade}` | ❌ LAZY |

### Mapper

`GradeSubjectMapper.toResponse()` (строка 22):
```java
@Mapping(source = "curricula", target = "curricula")
GradeSubjectResponse toResponse(GradeSubject gradeSubject);
```

Маппинг `curricula` триггерит обращение к LAZY-коллекции при вызове маппера.

## Методика измерений

### Инструментарий

- Hibernate Statistics (`hibernate.generate_statistics=true`)
- `org.hibernate.stat.Statistics` API:
  - `getQueryExecutionCount()` — количество выполненных HQL/JPQL-запросов
  - `getPrepareStatementCount()` — количество подготовленных SQL-выражений
  - `getCollectionFetchCount()` — количество загрузок коллекций
  - `getEntityLoadCount()` — количество загруженных сущностей

### Конфигурация Hibernate

```yaml
spring.jpa.properties.hibernate:
  default_batch_fetch_size: 32
  batch_versioned_data: true
  order_inserts: true
  order_updates: true
  jdbc.batch_size: 50
```

### Класс измерений

`src/test/java/ru/ildar/schoolpoint/performance/GradeSubjectPerformanceMeasurementTest.java`

Запуск:
```bash
mvn test -Dtest="GradeSubjectPerformanceMeasurementTest"
```

> **Важно:** Тест не является регрессионным. Он требует работающей БД и не должен запускаться в CI/CD пайплайне. Назначение — ручные и повторные измерения.

## Результаты

### Test 1: List endpoint (`findByProgramOrdered`, 10 GradeSubject × 2 curricula)

| Метрика | До map | После map | Δ |
|---|---|---|---|
| Query executions (HQL/JPQL) | 1 | 1 | **0** |
| Prepare statements (SQL) | 1 | 2 | **+1** |
| Collection fetches | 0 | 1 | **+1** |
| Entity loads | 31 | 51 | +20 |
| Время запроса | 11 ms | — | — |
| Время маппинга | — | 10 ms | — |

**Verdict: NO N+1**

### Test 2: Detail endpoint (`findById`, 1 GradeSubject × 2 curricula)

| Метрика | Значение |
|---|---|
| Query executions | 1 |
| Prepare statements | 1 |
| Collection fetches | 0 |
| Время запроса | 7 ms |
| Время маппинга | 0 ms |

**Verdict: NO N+1**

### Test 3: Paged search (`findByProgramId`, Page 0/20, 10 GradeSubject × 2 curricula)

| Метрика | До map | После map |
|---|---|---|
| Query executions | 1 | 1 |
| Prepare statements | 2 | 2 |
| Collection fetches | 0 | 1 |
| Время запроса | 8 ms | — |
| Время маппинга | — | 2 ms |

**Verdict: NO N+1**

## Анализ

### Формальная проблема

На уровне кода N+1 существует: `curricula` не включена в EntityGraph list-запросов, маппер её маппит. Без дополнительной защиты это дало бы:

```
1 + 10 = 11 SQL
```

### Практическое отсутствие

Глобальная настройка `hibernate.default_batch_fetch_size=32` изменяет стратегию загрузки LAZY-коллекций. Вместо N индивидуальных SELECT для каждой коллекции Hibernate выполняет **один batch SELECT** с `IN (?, ?, ..., ?)` для всех незагруженных коллекций одного типа.

**Механизм:**
1. Первый вызов `getCurricula()` триггерит загрузку
2. Hibernate определяет, что в сессии есть ещё N-1 незагруженных коллекций `curricula`
3. Вместо N запросов выполняется 1 запрос: `WHERE grade_subject_id IN (id1, id2, ..., idN)`
4. Все коллекции заполняются из одного ResultSet

**Результат для 10 GradeSubject:**
- Без batch: 1 + 10 = 11 SQL
- С batch=32: 1 + 1 = 2 SQL
- С EntityGraph: 1 SQL (LEFT JOIN)

### Ключевой вывод

`batch_fetch_size` полностью устраняет практическое проявление N+1 без изменения кода и без over-fetching, который возник бы при включении `curricula` в EntityGraph.

## Рассмотренные варианты

### Вариант 1: Добавить curricula в EntityGraph list-запросов

**Плюсы:**
- 1 SQL вместо 2
- Простое изменение (добавить `"curricula"` в attributePaths)

**Минусы:**
- LEFT JOIN на curriculum → картезианское произведение при нескольких curricula
- Увеличение объёма данных в каждом ответе (over-fetching)
- Если у GradeSubject 5 curricula, каждая строка grade_subject дублируется 5 раз
- При больших страницах растёт объём данных от БД к приложению

### Вариант 2: DTO Projection без curricula для list-запросов

**Плюсы:**
- Максимальная эффективность: только нужные поля
- Никаких лишних запросов
- Никакого over-fetching

**Минусы:**
- Требует нового DTO, нового маппера, изменения API контракта
- Изменения на фронтенде (TypeScript типы)
- Новая функциональность, а не исправление бага
- Risk regression

### Вариант 3: Оставить как есть (принятое решение)

**Плюсы:**
- Ноль изменений кода
- batch_fetch_size=32 решает проблему
- Нет over-fetching
- Нет регрессий
- Подтверждено измерениями

**Минусы:**
- 2 SQL вместо 1 (разница <1ms на страницу)
- Один дополнительный batch-запрос при первой загрузке

## Принятое решение

**Не менять реализацию. Оставить текущую конфигурацию Hibernate.**

Решение принято на основании:
1. Фактические измерения не выявили N+1
2. `default_batch_fetch_size=32` эффективно устраняет проблему
3. Любая оптимизация даст маргинальный выигрыш (<1ms) ценой усложнения кода или over-fetching
4. Принцип: не оптимизируй то, что уже не является проблемой

## Когда необходимо повторить исследование

Повторное расследование требуется, если хотя бы одно из следующих условий:

- Изменился **GradeSubjectMapper** (добавлены/убраны mappings для коллекций)
- Изменился **EntityGraph** в `EducationGradeSubjectRepository`
- Изменилась **модель GradeSubject** (добавлены/убраны LAZY-связи)
- Увеличился **размер страницы** list-запросов (сейчас max 100)
- Изменились **DTO** (добавлены/убраны поля-коллекции)
- Появились **новые JOIN** в запросах GradeSubject
- Изменилась **стратегия загрузки Hibernate** (batch_fetch_size, fetch_type)
- Изменилась версия **Hibernate** или **Spring Boot**
- Добавлены **новые коллекции** в GradeSubject

## Ссылки

- [Performance Baseline v1](PERFORMANCE_BASELINE_V1.md)
- [Performance Investigation Template](PERFORMANCE_INVESTIGATION_TEMPLATE.md)
- [Iteration 1B Report](../iteration-1b-report.md)
- GradeSubjectPerformanceMeasurementTest: `src/test/java/ru/ildar/schoolpoint/performance/GradeSubjectPerformanceMeasurementTest.java`
