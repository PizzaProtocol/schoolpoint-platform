# Performance Investigation Template

## Инструкция

Используйте этот шаблон для проведения Performance Investigation любого модуля/сущности SchoolPoint.

Заполняйте каждый раздел последовательно. Не пропускайте этапы.

---

# Performance Investigation: {Entity Name}

## Metadata

| Field | Value |
|---|---|
| **Date** | {YYYY-MM-DD} |
| **Author** | {Name} |
| **Iteration** | {Number} |
| **Module** | {Module name} |
| **Entity** | {Entity class name} |
| **Status** | `In Progress` / `Completed` / `Deferred` |

---

## 1. Цель исследования

Почему проводится расследование. Какая гипотеза проверяется.

> Пример: Проверка наличия проблемы N+1 при загрузке коллекции {X} в list-запросах {Entity}.

## 2. Архитектура

### 2.1 Сущности и связи

Опишите все `@ManyToOne`, `@OneToMany`, `@OneToOne` связи сущности с указанием fetch-типа.

```
{Entity}
  ├── @ManyToOne(fetch=LAZY/EAGER) → {RelatedEntity1}
  ├── @ManyToOne(fetch=LAZY/EAGER) → {RelatedEntity2}
  └── @OneToMany(mappedBy="...", LAZY/EAGER) → List<{CollectionEntity}>
```

### 2.2 EntityGraph coverage

| Repository method | EntityGraph | Ключевая коллекция? |
|---|---|---|
| `findById*` | `{...}` | ✅/❌ |
| `search` | `{...}` | ✅/❌ |
| `findBy{Field}*` | `{...}` | ✅/❌ |

### 2.3 Mapper

Укажите, какие поля-коллекции маппятся в DTO:

```java
@Mapping(source = "{field}", target = "{field}")
{dtoClass} toResponse({Entity} entity);
```

### 2.4 Контроллер

Перечислите endpoint'ы, которые используют затронутые методы.

---

## 3. Сценарии использования

Какие реальные сценарии выполняются с данной сущностью:

1. **Список** — `GET /api/v1/{entity}`
2. **Детальная карточка** — `GET /api/v1/{entity}/{id}`
3. **Фильтрация по родителю** — `GET /api/v1/{entity}/by-{parent}/{id}`
4. ...

Для каждого сценария укажите:
- Используемый метод репозитория
- EntityGraph
- Ожидаемые LAZY-загрузки

---

## 4. Методика измерений

### 4.1 Инструментарий

- Hibernate Statistics: `hibernate.generate_statistics=true`
- Классы: `org.hibernate.stat.Statistics`

### 4.2 Метрики

- `getQueryExecutionCount()` — HQL/JPQL запросы
- `getPrepareStatementCount()` — SQL выражения
- `getCollectionFetchCount()` — загрузки коллекций
- `getEntityLoadCount()` — загрузки сущностей
- Время выполнения (System.currentTimeMillis)

### 4.3 Профиль Hibernate

```yaml
spring.jpa.properties.hibernate:
  default_batch_fetch_size: 32
  batch_versioned_data: true
  order_inserts: true
  order_updates: true
  jdbc.batch_size: 50
```

### 4.4 Запуск

```bash
mvn test -Dtest="{ClassName}"
```

> Важно: тест не должен запускаться в CI/CD. Только ручной запуск.

---

## 5. Результаты

### Test 1: {Сценарий 1}

| Метрика | До map | После map | Δ |
|---|---|---|---|
| Query executions | | | |
| Prepare statements | | | |
| Collection fetches | | | |
| Entity loads | | | |
| Время запроса | ms | — | — |
| Время маппинга | — | ms | — |

**Verdict: {YES/NO} N+1**

### Test 2: {Сценарий 2}

...

---

## 6. Анализ

### 6.1 Формальная проблема

Опишите, существует ли проблема на уровне кода.

### 6.2 Практическое поведение

Опишите фактическое поведение с учётом конфигурации Hibernate.

### 6.3 Влияние batch_fetch_size

Как `default_batch_fetch_size` влияет на данный сценарий.

---

## 7. Рассмотренные варианты

### Вариант A: {Название}

**Плюсы:**
- ...

**Минусы:**
- ...

### Вариант B: {Название}

**Плюсы:**
- ...

**Минусы:**
- ...

### Вариант C: Оставить как есть

**Плюсы:**
- ...

**Минусы:**
- ...

---

## 8. Принятое решение

**Итог:** {Решение}

**Причина:** {Обоснование}

---

## 9. Когда необходимо повторить исследование

Повторное расследование требуется, если:

- {Условие 1}
- {Условие 2}
- ...

---

## 10. Performance Baseline

| Field | Value |
|---|---|
| **Baseline version** | V{Number} |
| **Entity** | {Entity} |
| **Scenario** | {Scenario} |
| **Page Size** | {Number} |
| **SQL Count** | {Number} |
| **Hibernate Batch Fetch** | {Number} |
| **Status** | {Accepted / Rejected} |
| **Iteration** | {Number} |

---

## 11. Ссылки

- [Performance Baseline V{Number}](./PERFORMANCE_BASELINE_V1.md)
- {Entity}PerformanceMeasurementTest.java: `src/test/java/ru/ildar/schoolpoint/performance/{ClassName}.java`
- {Related reports}
