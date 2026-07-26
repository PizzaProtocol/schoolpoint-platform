# Performance Investigation Tests

## Назначение

Тесты в данном пакете (`ru.ildar.schoolpoint.performance`) предназначены для **измерения производительности** и **расследования проблем N+1** в SchoolPoint.

Они **не являются** регрессионными тестами.

## Чем они отличаются от обычных тестов

| Характеристика | Обычные тесты | Performance Investigation |
|---|---|---|
| Запуск в CI/CD | ✅ Да | ❌ Нет |
| Фиксированные assert'ы | ✅ Да | ⚠️ Ограниченно (только базовые) |
| Зависимость от данных | Минимальная | Требует реальных данных |
| Измерения | Нет | Hibernate Statistics |
| Стабильность | Высокая | Средняя (зависит от БД) |
| Цель | Проверка логики | Измерение SQL/времени |

## Когда запускать

1. **При подозрении на N+1** — новое расследование
2. **После изменений** в Entity, Repository, Mapper, DTO
3. **После обновления** Hibernate / Spring Boot
4. **Для валидации** оптимизаций
5. **Для сравнения** с Performance Baseline

## Как запускать

```bash
# Один тест
mvn test -Dtest="GradeSubjectPerformanceMeasurementTest"

# Все performance тесты
mvn test -Dtest="*PerformanceMeasurementTest"
```

> Тесты требуют работающей PostgreSQL БД. Используют `@SpringBootTest` с реальным подключением.

## Как интерпретировать результаты

### Ключевые метрики

| Метрика | Что означает | Допустимое значение |
|---|---|---|
| `Query executions` | Количество HQL/JPQL запросов | Зависит от сценария |
| `Prepare statements` | Количество SQL выражений | Должно быть < N+1 |
| `Collection fetches` | Количество загрузок LAZY коллекций | ≤ 1 для одного типа |
| `Entity loads` | Количество загруженных сущностей | Пропорционально данным |

### Признаки N+1

- `Collection fetches` > 1 для одного типа коллекции
- `Query executions` необъяснимо растёт при маппинге
- `Prepare statements` >> ожидаемого количества

### Признаки ухудшения относительно Baseline

См. `docs/performance/PERFORMANCE_BASELINE_V1.md` — раздел "Критерий ухудшения".

## Добавление нового performance теста

1. Создать класс в этом пакете: `*PerformanceMeasurementTest.java`
2. Использовать `@SpringBootTest` + `@Transactional`
3. Включить `hibernate.generate_statistics=true`
4. Использовать `org.hibernate.stat.Statistics` для измерений
5. Выводить метрики через `System.out.println`
6. Создать отчёт в `docs/performance/`
7. Обновить `docs/performance/PERFORMANCE_BASELINE_V*.md`

## Ссылки

- [GradeSubject Performance Report](../../../../docs/performance/grade-subject-performance.md)
- [Performance Investigation Template](../../../../docs/performance/PERFORMANCE_INVESTIGATION_TEMPLATE.md)
- [Performance Baseline V1](../../../../docs/performance/PERFORMANCE_BASELINE_V1.md)
