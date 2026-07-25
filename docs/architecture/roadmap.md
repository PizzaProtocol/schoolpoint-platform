# Архитектурная дорожная карта SchoolPoint

> **Автор:** Principal Software Architect  
> **Контекст:** Результаты архитектурного аудита, GAP-анализа, DDD-анализа, анализа зависимостей, производительности и транзакций  
> **Горизонт планирования:** 5–10 лет  
> **Текущая стадия:** Modular Monolith с реализованным Education Core, CMF, RBAC, Audit

---

## Раздел 1. Принципы и ограничения

### 1.1. Архитектурные принципы

| Принцип | Описание |
|---------|----------|
| **Incremental Value** | Каждый этап должен доставлять ценность пользователям, не требуя завершения последующих этапов |
| **Foundation First** | Критические дефекты и технический долг, блокирующий развитие, устраняется до начала новых модулей |
| **Monolith First** | Modular monolith сохраняется до появления доказанной необходимости в микросервисах (нагрузка, независимый деплой, team scaling) |
| **API as Contract** | Все межмодульное взаимодействие — через API, не через прямые JPA-зависимости |
| **Evolution over Perfection** | Допустимы временные архитектурные компромиссы с documented technical debt |

### 1.2. Ограничения, которые мы принимаем

- **SchoolPoint — монолит.** Выделение bounded contexts в отдельные сервисы не планируется, пока не возникнет один из триггеров: разный темп релизов, разные требования к масштабированию, разные команды
- **JPA-связи между модулями — технический долг.** Мы знаем об этом. Исправлять все сразу — преждевременно. Исправляем только там, где это блокирует развитие
- **PostgreSQL — единственная БД.** Polyglot persistence не рассматривается
- **React — единственный frontend-фреймворк.** SSR, micro-frontends и native mobile — вне текущего горизонта

---

## Раздел 2. Этапы развития (Roadmap)

Фаза 1: Stabilize — 2-3 спринта
Фаза 2: Teacher Enablement — 4-6 спринтов
Фаза 3: Content Lifecycle (авторство и управление контентом) — 6-8 спринтов
Фаза 4: Learner Journey — 8-10 спринтов
Фаза 5: Platform Scale — 8-12 спринтов

---

### 2.1. Stage 1 — Foundation Repair

**Цель:** Устранить критические дефекты, блокирующие дальнейшее развитие

**Почему сейчас:** Production-баг (soft-delete + UNIQUE) проявится при первом же редактировании программы. N+1 сделает Teacher Workspace неприемлемо медленным.

| Задача | Приоритет | Описание | Риск |
|--------|-----------|----------|------|
| 1.1. Soft-delete + UNIQUE fix | Critical | Partial unique indexes WHERE is_deleted = false | Изменение БД (миграция) |
| 1.2. N+1 на GradeSubject.list | Critical | Добавить curricula в EntityGraph для list-запросов | Низкий |
| 1.3. N+1 на Lesson.list | Critical | Добавить activities в EntityGraph | Низкий |
| 1.4. Curriculum.restore() | High | Реализовать API (permission уже существует) | Низкий |
| 1.5. Program.archive() / Program.restore() | High | Добавить недостающие domain API | Низкий |
| 1.6. Индекс на isDeleted | High | Составные индексы (parent_id + isDeleted) для всех soft-delete таблиц | Изменение БД (миграция) |
| 1.7. ActivityService audit | Medium | Добавить audit.commit() | Низкий |
| 1.8. Safe legacy cleanup | Medium | Удалить: пустой пакет curriculum/, таблицы chapter/grade/subject (дубли), deprecated permissions |
| 1.9. Curriculum.duplicate() | Medium | Копирование curriculum | Средний (новая логика) |

**Зависимости:** Нет

**Что НЕ делаем на этом этапе:**
- ❌ Не решаем Topic aggregate status (текущая модель работает, не блокирует развитие)
- ❌ Не переносим CourseEntity в course module (структурный рефакторинг — deferred)
- ❌ Не удаляем subject/ пакет (требует верификации всех кросс-ссылок)
- ❌ Не рефакторим @ManyToOne → ID
- ❌ Не выделяем bounded contexts

**Safe legacy cleanup vs Structural refactoring:**

| Тип | Что входит | Когда |
|-----|-----------|-------|
| **Safe cleanup** (Stage 1) | Удаление заведомо мёртвого кода: пустые пакеты, таблицы-дубли, deprecated permissions | Сейчас — низкий риск |
| **Structural refactoring** (Stage 6) | CourseEntity → course, GradeCourseRepository → удаление, subject/ пакет → удаление, цикл grade↔course | Deferred — требуется верификация и миграция данных |

**Ожидаемый результат:** Education Core production-ready: нет критических багов, нет performance-degrading N+1, убран заведомо мёртвый код

---

### 2.2. Stage 2 — Teacher Workspace (MVP)

**Цель:** Создать рабочее пространство для учителей — основной интерфейс взаимодействия с учебными программами

**Почему сейчас:** После исправления фундамента — это наибольшая ценность для пользователей. Без Teacher Workspace Education Core — это API без потребителя.

| Задача | Приоритет | Описание |
|--------|-----------|----------|
| 2.1. Teacher dashboard | High | Главная страница: мои программы, недавние, избранное |
| 2.2. Program Tree 2.0 | High | Drag-and-drop reorder, inline edit, bulk select |
| 2.3. Curriculum Builder UI | High | Визуальный редактор: Program → Topic → Lesson → Activity |
| 2.4. Search & filter | High | Полнотекстовый поиск с фильтрацией по предмету, классу, статусу |
| 2.5. Publishing workflow UI | Medium | Интерфейс publish/archive с подтверждением |
| 2.6. Activity editor | Medium | Создание Activity разных типов (QUIZ, MEDIA, TASK, ASSIGNMENT) |
| 2.7. Permission-aware UI | Medium | Скрытие/блокировка элементов без прав |

**Зависимости:** Stage 1 (критические баги исправлены, API завершены)

**Технические требования:**
- React Query для кэширования и optimistic updates
- Permission hooks (уже есть на фронтенде)
- Поддержка drag-and-drop (react-beautiful-dnd или dnd-kit)

**Что НЕ делаем на этом этапе:**
- ❌ Не строим Versioning UI (только publish/archive)
- ❌ Не делаем Import/Export
- ❌ Не трогаем Student Workspace
- ❌ Не реализуем co-authoring (несколько учителей над одной программой)

**Ожидаемый результат:** Учителя могут создавать, редактировать, публиковать и архивировать учебные программы через удобный UI

---

### 2.3. Stage 3 — Versioning & Content Management

**Цель:** Построить полноценную систему управления версиями контента, интегрировав CMF с Education Core

**Почему сейчас:** Без версионирования:
- Нельзя откатить изменения
- Нельзя работать над черновиком, пока опубликована стабильная версия
- Нельзя организовать review/approval workflow
- Это блокирует Curriculum Authoring (несколько учителей над одной программой)

| Задача | Приоритет | Описание |
|--------|-----------|----------|
| 3.1. Version API | High | GET /programs/:id/versions, POST rollback, GET diff |
| 3.2. Draft branching | High | Создание черновика на основе published version |
| 3.3. CMF workflow integration | High | Использование Draft → Submitted → Approved → Published для education |
| 3.4. Version diff UI | Medium | Визуальное сравнение версий |
| 3.5. Schedule publish | Medium | Отложенная публикация |
| 3.6. Content lock | Medium | Блокировка редактирования при review |
| 3.7. Curriculum status review | Low | Добавить Review/Rejected в CurriculumStatus |

**Зависимости:** Stage 2 (Teacher Workspace — учитель должен видеть контекст: зачем нужны версии)

**Риски:**
- Изменение API: все версионные методы — новые endpoints
- Изменение БД: новые таблицы для version metadata
- Миграция: перенос существующих черновиков в CMF

**Что НЕ делаем на этом этапе:**
- ❌ Не делаем co-authoring (real-time collaboration — следующий этап)
- ❌ Не делаем полный CMF workflow для всех операций (только publish/archive)
- ❌ Не рефакторим CMF (используем как есть)

**Ожидаемый результат:** Полный lifecycle контента: Draft → Review → Publish → Archive, с возможностью отката и сравнения версий

---

### 2.4. Stage 4 — Curriculum Authoring

**Цель:** Превратить Teacher Workspace из редактора отдельных программ в среду коллективной разработки учебного контента с поддержкой шаблонов, повторного использования и контроля качества

**Почему сейчас:** Teacher Workspace (Stage 2) дал учителям возможность создавать программы. Но каждая программа существует изолированно. Чтобы SchoolPoint стала платформой, а не набором редакторов, нужна инфраструктура авторства:
- Учителя должны переиспользовать Topic/Lesson между программами, а не копировать вручную
- Несколько учителей должны работать над одной программой (co-authoring)
- Должны быть шаблоны и библиотеки контента, чтобы не начинать с нуля
- Процесс создания должен включать рецензирование и утверждение

**Ключевое отличие от Stage 2:** Stage 2 — это CRUD для одной программы. Stage 4 — это экосистема контента, где программы создаются из переиспользуемых блоков, несколькими авторами, с контролем качества.

| Задача | Приоритет | Описание | Зависимость |
|--------|-----------|----------|-------------|
| 4.1. Content templates | High | Система шаблонов: «Program Template» → создание Program с предзаполненной структурой | Stage 3 |
| 4.2. Content library / reuse | High | Библиотека Topics и Lessons, переиспользуемых между GradeSubject. Механизм «link to existing» вместо копирования | Stage 1 |
| 4.3. Cross-program Topic sharing | High | Topic может быть привязан к нескольким GradeSubject (снять уникальное ограничение `(grade_subject_id, code)`) | Stage 1 |
| 4.4. Co-authoring | High | Несколько учителей могут редактировать одну программу (content lock + version branches) | Stage 3 |
| 4.5. Review & approval workflows | Medium | Встроенный workflow рецензирования: Teacher A создаёт → Teacher B рецензирует → Teacher A исправляет → публикация | Stage 3 |
| 4.6. Content quality checks | Medium | Валидация перед публикацией: completeness check, broken links, duplicate detection | Stage 3 |
| 4.7. Activity type extensibility | Low | Плагинная система для новых типов Activity | — |

**Зависимости:**
- Stage 2 (Teacher Workspace — UI для авторства)
- Stage 3 (Versioning — co-authoring без версионирования невозможен)

**Риски:**
- Изменение БД: снятие уникального constraints (миграция данных)
- Изменение API: новые endpoints для content library
- Co-authoring: conflict resolution strategy (last-write-wins vs merge)
- Изменение UI: принципиально новый UX для content library

**Что НЕ делаем на этом этапе:**
- ❌ Не делаем Marketplace (публикация программ для других школ — Stage 9)
- ❌ Не делаем Import/Export (портативный формат — Stage 5)
- ❌ Не делаем AI-генерацию контента (Stage 10)
- ❌ Не делаем real-time collaboration (WebSocket + CRDT — преждевременно, достаточно content lock)

**Ожидаемый результат:** Учителя работают в среде коллективного авторства: используют шаблоны, переиспользуют контент между программами, рецензируют друг друга, публикуют только после проверки качества

---

### 2.5. Stage 5 — Content Interoperability

**Цель:** Обеспечить импорт/экспорт и портативность учебных программ

**Почему сейчас:** Import/Export — это:
- Способ переноса программ между инсталляциями
- Основа для Marketplace в будущем
- Инструмент миграции с других платформ
- Backup для учителей

| Задача | Приоритет | Описание |
|--------|-----------|----------|
| 5.1. Portable format definition | High | JSON Schema для Program (Program → GradeSubject → Topic → Lesson → Activity) |
| 5.2. Export API | High | GET /programs/:id/export → JSON |
| 5.3. Import API | High | POST /programs/import → create Program with all tree |
| 5.4. Bulk import (CSV/Excel) | Medium | Импорт списка тем/уроков |
| 5.5. Validation on import | Medium | Проверка целостности, дубликатов, ссылок |
| 5.6. Template library API | Medium | Система шаблонов программ (для Stage 4) |
| 5.7. Cross-version import | Low | Импорт в конкретную версию |

**Зависимости:**
- Stage 3 (версионирование — импорт должен создавать версию)
- Stage 4 (Curriculum Authoring — шаблоны и content library)

**Риски:**
- Размер payload (Program с 1000+ Activity может быть > 10MB)
- Валидация импорта (нужна схема)
- Транзакционность (импорт — составная операция)

**Что НЕ делаем на этом этапе:**
- ❌ Не делаем Marketplace (только файловый импорт/экспорт)
- ❌ Не делаем синхронизацию (только однократный импорт)
- ❌ Не поддерживаем сторонние форматы (только собственный)

**Ожидаемый результат:** Программы можно экспортировать в JSON и импортировать обратно, включая всю иерархию

---

### 2.6. Stage 6 — Assessment Deep Integration

**Цель:** Связать Assessment модуль с Education Core, реализовать полноценное создание тестов и оценивание

**Почему сейчас:** Assessment — единственный модуль, который напрямую связан с Education (QuestionEntity → Activity). Без глубокой интеграции:
- Activity.quizId — внешняя ссылка без валидации
- Нет единого workflow создания теста из Activity
- Результаты оценивания не привязаны к учебной программе

Также на этом этапе выполняется structural refactoring: CourseEntity, GradeCourseRepository, цикл grade↔course.

| Задача | Приоритет | Описание |
|--------|-----------|----------|
| 6.1. Activity → Quiz integration | High | Создание Quiz из Activity, синхронизация метаданных |
| 6.2. Question bank | High | Библиотека вопросов с тегами, поиском, импортом |
| 6.3. Grading engine integration | High | Связь QuizAttempt → Grade (grade module) |
| 6.4. Structural refactoring | Medium | CourseEntity → course module, удалить GradeCourseRepository, разорвать цикл grade↔course, удалить legacy subject/ package |
| 6.5. Activity-grade mapping | Medium | Результаты Activity → GradeSubject grade |
| 6.6. Remove cross-context @ManyToOne | Medium | QuestionEntity.activity → заменить на activityId |
| 6.7. Question versioning | Low | Versioning для вопросов (QuestionVersionEntity существует) |

**Зависимости:**
- Stage 2 (Teacher Workspace — учитель должен видеть тесты в контексте программы)
- Stage 3 (версионирование — тесты должны быть версионированы вместе с программой)

**Риски:**
- Существующий код assessment/grade не покрыт аудитом
- QuestionEntity → Activity связь через ID — может быть рассинхронизация
- Grading — сложная доменная логика
- Structural refactoring: миграция CourseEntity (данные в БД, внешние ключи)

**Что НЕ делаем на этом этапе:**
- ❌ Не делаем adaptive testing (алгоритмы подбора вопросов)
- ❌ Не делаем AI grading (оценка эссе)
- ❌ Не рефакторим весь assessment module (только интеграцию)

**Ожидаемый результат:** Assessment — полноценная часть Education: тесты создаются в контексте программы, результаты привязаны к учебному плану. CourseEntity — в правильном модуле. Циклы устранены.

---

### 2.7. Stage 7 — Student Workspace & Learning Path

**Цель:** Создать рабочее пространство для учеников с персонализированным учебным планом

**Почему сейчас:** 
- Школа — это процесс: учитель создаёт → ученик потребляет
- Без Student Workspace нет полного цикла
- Learning Path — ключевая ценность платформы: не просто хранить программы, а вести ученика по ним

| Задача | Приоритет | Описание |
|--------|-----------|----------|
| 7.1. Student → Program assignment | High | Привязка ученика/класса к программе |
| 7.2. Student dashboard | High | Мои программы, прогресс, задания |
| 7.3. Activity completion tracking | High | Отметка выполнения Activity |
| 7.4. Grade book view | Medium | Просмотр оценок в контексте программы |
| 7.5. Basic Learning Path | Medium | Линейное прохождение: Topic → Topic → Topic |
| 7.6. Assignment calendar | Medium | Календарь с дедлайнами |
| 7.7. Program enrollment | Low | Self-enrollment (для elective programs) |

**Зависимости:**
- Stage 2 (Teacher Workspace — учитель должен назначить программу до того, как ученик её увидит)
- Stage 4 (Curriculum Authoring — контент должен быть качественным и структурированным)
- Stage 6 (Assessment — оценки должны быть видны в Student Workspace)

**Риски:**
- Student — новый модуль, нет существующей модели ученика
- Безопасность: ученики не должны видеть чужие данные
- Производительность: 1000+ учеников в одной программе

**Что НЕ делаем на этом этапе:**
- ❌ Не делаем adaptive learning (dynamic path adjustment)
- ❌ Не делаем gamification (badges, levels)
- ❌ Не делаем mobile app

**Ожидаемый результат:** Ученики видят свои программы, проходят уроки, выполняют задания, отслеживают прогресс

---

### 2.8. Stage 8 — Analytics & Data Platform

**Цель:** Построить аналитику использования учебных программ и успеваемости

**Почему сейчас:** Без аналитики невозможно:
- Оценить эффективность программ
- Принимать data-driven решения
- Определить, какие темы вызывают трудности

| Задача | Приоритет | Описание |
|--------|-----------|----------|
| 8.1. Curriculum usage analytics | High | Сколько программ создано, опубликовано, используется |
| 8.2. Student performance analytics | High | Средние оценки по темам, предметам, классам |
| 8.3. Dashboard for admin | Medium | Сводка по школе |
| 8.4. Teacher effectiveness | Medium | Какие программы дают лучшие результаты |
| 8.5. Export analytics reports | Low | PDF/Excel отчеты |
| 8.6. Predictive analytics | Low | Прогноз успеваемости |

**Зависимости:**
- Stage 6 (Assessment — данные об оценках)
- Stage 7 (Student Workspace — данные о прохождении)

**Риски:**
- Performance: аналитические запросы могут быть тяжелыми
- Data volume: нужна стратегия (материализованные view, отдельная аналитическая БД?)
- Privacy: данные учеников — защищенная информация

**Что НЕ делаем на этом этапе:**
- ❌ Не делаем real-time analytics
- ❌ Не делаем ML-модели
- ❌ Не внедряем отдельную аналитическую БД (используем PostgreSQL с материализованными view)

**Ожидаемый результат:** Администраторы и учителя видят данные об использовании программ и успеваемости

---

### 2.9. Stage 9 — Content Sharing & Marketplace

**Цель:** Создать экосистему обмена учебными программами между школами

**Почему сейчас:** После того, как учителя научились создавать качественный контент (Stage 2-4), появилась возможность обмениваться им между школами.

| Задача | Приоритет | Описание |
|--------|-----------|----------|
| 9.1. Program catalog | High | Каталог опубликованных программ с поиском |
| 9.2. Cross-school sharing | High | Публикация программы для других школ |
| 9.3. Import from catalog | High | Импорт чужой программы в свою систему |
| 9.4. Version catalog | Medium | Обновление импортированных программ (new version available) |
| 9.5. Rating & review | Medium | Оценка и отзывы |
| 9.6. Program metadata enrichment | Medium | Теги, категории, README, screenshots |
| 9.7. Publisher profile | Low | Профиль автора/школы |

**Зависимости:**
- Stage 3 (Versioning — каталог версий)
- Stage 4 (Curriculum Authoring — качественный, структурированный контент)
- Stage 5 (Import/Export — портативный формат)
- Stage 8 (Analytics — данные об использовании для рейтинга)

**Риски:**
- Content licensing (кто владеет программой?)
- Data privacy (программы могут содержать персональные данные)
- Version drift (импортированная программа расходится с оригиналом)

**Что НЕ делаем на этом этапе:**
- ❌ Не делаем payment system (если не нужен revenue)
- ❌ Не делаем AI recommendations for programs
- ❌ Не делаем marketplace для каждой школы отдельно

**Ожидаемый результат:** Школы могут публиковать свои программы и импортировать программы других школ

---

### 2.10. Stage 10 — AI & Adaptive Learning

**Цель:** Использовать AI для автоматизации создания контента и персонализации обучения

**Почему сейчас:** AI — это следующий уровень ценности. Но без фундамента (качественные данные, структурированный контент, student data) AI будет поверхностным.

| Задача | Приоритет | Описание |
|--------|-----------|----------|
| 10.1. AI content generation | High | Генерация Topic, Lesson, Activity по спецификации GradeSubject |
| 10.2. AI assistant for teachers | Medium | Помощь в создании: "предложи план урока по теме X" |
| 10.3. Adaptive Learning Path | Medium | Dynamic path: изменяет порядок тем на основе успеваемости |
| 10.4. Difficulty adaptation | Medium | Подбор Activity по уровню ученика |
| 10.5. AI grading | Low | Автоматическая проверка эссе/открытых вопросов |
| 10.6. Content recommendations | Low | "Ученикам, которые прошли эту тему, также рекомендуем..." |

**Зависимости:**
- Stage 4 (Curriculum Authoring — структура контента для AI-генерации)
- Stage 5 (Import/Export — экспорт данных для AI обучения)
- Stage 7 (Student Workspace — данные ученика)
- Stage 8 (Analytics — данные для ML)

**Риски:**
- Качество AI контента (нужна верификация учителем)
- Privacy: данные учеников не должны уходить в внешние AI сервисы
- Cost: AI API могут быть дорогими
- Hallucination: AI может генерировать некорректный учебный контент

**Что НЕ делаем на этом этапе:**
- ❌ Не заменяем учителя AI (AI — помощник, не замена)
- ❌ Не делаем fully autonomous curriculum generation
- ❌ Не внедряем AI без human-in-the-loop

**Ожидаемый результат:** Учителя получают AI-помощника для создания контента, ученики — адаптивное обучение

---

### 2.11. Stage 11 — Platform Evolution (Future)

**Цель:** Масштабирование платформы за пределы текущей архитектуры

| Направление | Когда | Условие |
|-------------|-------|---------|
| Microservices extraction | После Stage 7+ | Доказанная нагрузка или разные темпы релизов |
| Native mobile apps | После Stage 7 | Student Workspace стабилен |
| Real-time collaboration (CRDT) | После Stage 5 | Текущий content lock недостаточен |
| LMS integration (LTI) | После Stage 7 | Стандарт LTI 1.3 |
| SIS integration (1C, ЭлЖур) | Stage 7+ | Стандартный импорт |
| Multi-tenant SaaS | Stage 9+ | Бизнес-модель |

---

## Раздел 3. Dependency Map

```
Stage 1: Foundation Repair
   │
   ▼
Stage 2: Teacher Workspace MVP
   │
   ▼
Stage 3: Versioning & CMF
   │
   ├──────────────────────────┐
   ▼                          ▼
Stage 4: Curriculum          Stage 6: Assessment
         Authoring            Integration
   │      (+ Stage 3)         (+ Stage 3)
   │                          │
   ├──────────┐               │
   ▼          ▼               ▼
Stage 5:     Stage 7: Student Workspace
Import/Export      │
   │               ▼
   └───────┬── Stage 8: Analytics
           │
           ▼
     Stage 9: Marketplace
           │
           ▼
     Stage 10: AI & Adaptive
           │
           ▼
     Stage 11: Platform Evolution
```

### Почему нельзя менять порядок:

1. **Stage 1 → Stage 2:** Невозможно строить Teacher Workspace на нестабильном фундаменте. Production-баг soft-delete проявится при первом же редактировании.
2. **Stage 2 → Stage 3:** Teacher Workspace дает контекст для версионирования — учитель понимает, зачем нужны черновики и версии.
3. **Stage 3 → Stage 4:** Co-authoring и content library без версионирования — коллизии при одновременном редактировании.
4. **Stage 3 → Stage 5:** Импорт/экспорт без версионирования — импорт не знает, в какую версию сохранять.
5. **Stage 3 → Stage 6:** Assessment без версионирования — тесты не привязаны к версии программы.
6. **Stage 4 + Stage 6 → Stage 7:** Student Workspace нуждается в качественном структурированном контенте (Stage 4) и оценках (Stage 6).
7. **Stage 5 + Stage 7 → Stage 8:** Аналитика бессмысленна без данных об учениках и их успеваемости.
8. **Stage 4 + Stage 5 + Stage 8 → Stage 9:** Marketplace требует качественного контента (Stage 4), портативного формата (Stage 5) и данных для рейтинга (Stage 8).
9. **Stage 4 + Stage 7 + Stage 8 → Stage 10:** AI базируется на структуре контента (Stage 4), данных учеников (Stage 7) и аналитике (Stage 8).

**Ключевое правило:** Каждый этап либо использует результат предыдущего, либо решает проблему, которая блокирует следующий.

---

## Раздел 4. Архитектурная готовность будущих направлений

> **READY** — всё необходимое реализовано  
> **PARTIAL** — требуется доработка (указано, чего не хватает)  
> **NOT READY** — критический компонент отсутствует

| Направление | Готовность | Чего не хватает |
|------------|------------|-----------------|
| **Curriculum Builder** | PARTIAL | Drag-and-drop, bulk operations, tree reorder |
| **Teacher Workspace** | NOT READY | Нет teacher dashboard, нет персонализации |
| **Curriculum Authoring** | NOT READY | Нет content library, co-authoring, templates |
| **Student Workspace** | NOT READY | Нет Student entity, нет enrollment, нет прогресса |
| **Assessment Engine** | PARTIAL | Questions/Quiz есть, нет глубокой интеграции с Education и Grade |
| **Versioning** | PARTIAL | Базовое есть (currentVersion, publishedVersion, snapshotId), нет API и UI |
| **Publishing Workflow** | PARTIAL | publish/archive есть, нет Draft→Review→Approve pipeline |
| **Import/Export** | NOT READY | Полностью отсутствует |
| **Content Marketplace** | NOT READY | Нет catalog, нет sharing, нет portable format |
| **Learning Path** | NOT READY | Нет Student→Program, нет path engine |
| **Adaptive Learning** | NOT READY | Нет student data, нет branching, нет difficulty mapping |
| **AI Assistant** | NOT READY | Нет API для AI, нет structured export |
| **AI Curriculum Generation** | NOT READY | Нет AI integration point |
| **Analytics** | NOT READY | Нет data warehouse, нет dashboards |
| **Internationalization (i18n)** | PARTIAL | UI i18n есть, content i18n нет |
| **Notifications** | NOT READY | Нет notification system |
| **Mobile API** | NOT READY | API есть, но не оптимизирован для mobile (нет push, нет offline) |
| **Offline Mode** | NOT READY | Нет PWA, нет offline-first data |
| **Collaboration (multi-teacher)** | NOT READY | Нет co-authoring, нет content lock |
| **LTI Integration** | NOT READY | Нет LTI 1.3 provider |

---

## Раздел 5. Следующий большой модуль

### Решение: **Teacher Workspace**

| Аспект | Обоснование |
|--------|-------------|
| **Ценность** | Учителя — primary content creators. Без их workspace платформа — это API, а не продукт |
| **Зависимости** | Stage 1 (Foundation Repair) завершен — фундамент стабилен |
| **Риск** | Средний: Teacher Workspace — UI-heavy, backend уже готов |
| **Готовность backend** | 80%: все CRUD + search API есть, publish/archive есть, permission system есть |
| **Готовность frontend** | 40%: ProgramTree есть, но нет dashboard, нет drag-and-drop, нет publishing UI |
| **Время до ценности** | 2-3 спринта до MVP |

### Почему не Student Workspace и не Assessment:

| Вариант | Почему не сейчас |
|---------|-----------------|
| **Student Workspace** | Нет Student domain model, нет enrollment, нет учителей, которые назначат программу. Student без Teacher — это контент без контекста |
| **Assessment Expansion** | Assessment уже есть как отдельный модуль. Его расширение без Teacher Workspace — улучшение изолированной подсистемы, а не платформы |
| **Curriculum Authoring** | Требует Teacher Workspace и Versioning как фундамент. Слишком сложен для первого шага |
| **Marketplace** | Нет контента для продажи (учителя еще не создали программы) |
| **Analytics** | Нет данных для анализа |
| **AI** | Преждевременно |

---

## Раздел 6. Анализ преждевременных решений (из аудита)

### 6.1. «Перевести все @ManyToOne на ID вместо JPA»

| Аспект | Оценка |
|--------|--------|
| **Решение** | **ОТЛОЖИТЬ** |
| **Обоснование** | SchoolPoint — монолит. JPA-связи внутри монолита — это норма. Перевод на ID решит проблему, которой пока нет: расцепление модулей для микросервисов |
| **Когда делать** | Stage 11 (Platform Evolution), если будет принято решение о выделении bounded contexts в отдельные сервисы |
| **Исключение** | Cross-context связи (QuestionEntity → Activity) стоит исправить в Stage 6 (Assessment), так как это два разных модуля |

### 6.2. «Выделить bounded contexts»

| Аспект | Оценка |
|--------|--------|
| **Решение** | **ОТЛОЖИТЬ** |
| **Обоснование** | Modular monolith — правильная архитектура для текущего масштаба. Выделение bounded contexts без доказанной необходимости — преждевременная оптимизация |
| **Когда делать** | Stage 11, при возникновении триггеров: разные темпы релизов, разные команды, разный SLA |
| **Исключение** | CMF — кандидат для выделения, но не сейчас |

### 6.3. «Микросервисы»

| Аспект | Оценка |
|--------|--------|
| **Решение** | **НЕ СТОИТ ДЕЛАТЬ ВООБЩЕ (пока)** |
| **Обоснование** | Микросервисы — это организационное решение, а не техническое. Пока одна команда — монолит быстрее, проще, дешевле. Триггеры: команда > 10 человек, разные SLA, разный lifecycle |
| **Когда делать** | Не раньше Stage 11 |

### 6.4. «Полный DDD-рефакторинг»

| Аспект | Оценка |
|--------|--------|
| **Решение** | **ОТЛОЖИТЬ** |
| **Обоснование** | DDD — это подход, а не цель. Текущая модель работает. Topic имеет свой репозиторий — это violation, но не блокирует развитие. Activity имеет репозиторий — исправится при Assessment интеграции |
| **Когда делать** | Точечные исправления: Activity repository → Stage 6. Topic — оставить как есть (работает) |

### 6.5. «Domain Events вместо прямых зависимостей»

| Аспект | Оценка |
|--------|--------|
| **Решение** | **ОТЛОЖИТЬ** |
| **Обоснование** | Domain Events добавляют сложность (event bus, async, eventual consistency). В монолите прямой вызов сервиса — проще и надежнее |
| **Когда делать** | Stage 11 (Platform Evolution), при выделении bounded contexts |
| **Исключение** | Audit уже использует Domain Events (ApplicationEventPublisher + TransactionalEventListener) — это правильное использование |

### 6.6. «PostgreSQL ENUM»

| Аспект | Оценка |
|--------|--------|
| **Решение** | **МОЖНО ДЕЛАТЬ СЕЙЧАС** |
| **Обоснование** | PG ENUM безопаснее String. ActivityType как String — Technical Debt, но низкий приоритет |
| **Приоритет** | Low (Stage 1 или когда будет migration в этой области) |

### 6.7. «Перенос всех Entity в правильные пакеты» (Structural Refactoring)

| Аспект | Оценка |
|--------|--------|
| **Решение** | **ДЕЛАТЬ, НО НЕ ВСЁ СРАЗУ** |
| **Обоснование** | CourseEntity в grade вместо course — циклическая зависимость. Но это структурный рефакторинг: нужно проверить все ссылки, мигрировать данные, обновить внешние ключи |
| **Когда делать** | Stage 6 (Assessment) — вместе с работой над grade/course модулями |
| **Safe cleanup** | Пустые пакеты, мёртвые таблицы — Stage 1. Это безопасно |
| **Structural** | CourseEntity, GradeCourseRepository, subject/ package — Stage 6 |

### 6.8. «Переработка Aggregate Roots»

| Аспект | Оценка |
|--------|--------|
| **Решение** | **ОТЛОЖИТЬ** |
| **Обоснование** | Topic — имеет репозиторий, не является child entity GradeSubject. Это нарушает «чистый DDD», но система работает. Изменение cascade mapping — риск regression без бизнес-ценности |
| **Когда делать** | Не трогать. Если Topic понадобится переиспользовать между GradeSubject — тогда потребуется редизайн. Это произойдёт естественным образом в Stage 4 (Curriculum Authoring) |

### 6.9. Итоговая таблица

| Рекомендация из аудита | Решение | Когда |
|------------------------|---------|-------|
| @ManyToOne → ID | ОТЛОЖИТЬ | Stage 11 |
| Выделить bounded contexts | ОТЛОЖИТЬ | Stage 11 |
| Микросервисы | НЕ ДЕЛАТЬ | — |
| Полный DDD-рефакторинг | ОТЛОЖИТЬ | Точечно в Stage 6 |
| Domain Events | ОТЛОЖИТЬ | Stage 11 |
| PostgreSQL ENUM | МОЖНО СЕЙЧАС | Low |
| Перенос Entity | Safe: Stage 1, Structural: Stage 6 | Stage 1 + Stage 6 |
| Переработка AR | ОТЛОЖИТЬ | Stage 4 (если потребуется reuse) |
| CourseEntity migration | STRUCTURAL — Stage 6 | Stage 6 |
| Legacy subject removal | Safe: Stage 1 (dead refs), Full: Stage 6 | Stage 1 + Stage 6 |

---

## Раздел 7. Stage 1 — Implementation Plan

Stage 1 разбит на независимые итерации с полным циклом (analysis → implementation → test → review → merge). Каждая итерация завершается отдельным PR.

### Dependency Map

```
Iteration 0: Safe Cleanup (code only)
    │
    ▼
Iteration 1: Soft-Delete Analysis & Fix
    │
    ▼
Iteration 2: GradeSubject N+1
    │
    ▼
Iteration 3: Lesson N+1
    │
    ├────────────────────┬────────────────────┐
    ▼                    ▼                    ▼
Iteration 4:          Iteration 5:        Iteration 6:
Curriculum Restore    Program Archive      ADR: Lifecycle
                      Guard                Semantics
```

### Iteration 0 — Safe Cleanup

**Scope:** Удаление заведомо мёртвого кода. Без изменений БД.

| Артефакт | Действие |
|-----------|---------|
| `curriculum/` package (4 пустых подпакета) | `git rm -r` |
| `SubjectAssignmentService.java` (содержит `// Deleted`) | `git rm` |
| Deprecated permissions since 2-5 | Удалить константы из PermissionCode.java |

**Что НЕ входит:** subject/ package, GradeCourseRepository, CourseEntity, QuestionVersionEntity legacy fields, DB tables.

### Iteration 1 — Soft-Delete Analysis & Fix

**Шаг 1 — Аудит (без миграций):** Для каждой таблицы с soft-delete + unique constraints определить категорию (Business Reusable / Technical Immutable / System Identifier / Natural Key).

**Шаг 2 — ADR:** Зафиксировать решение по каждому constraint.

**Шаг 3 — Migration:** Partial unique indexes `WHERE is_deleted = false` только для Business Reusable.

**Шаг 4 — Drop constraints:** После верификации на staging.

### Iteration 2 — GradeSubject N+1

1. Profile: замерить SQL count и latency для `GET /api/v1/grade-subjects`
2. Выбрать стратегию (EntityGraph / BatchSize / JOIN FETCH / Projection)
3. Implement + verify (SQL count ≤ 2)

### Iteration 3 — Lesson N+1

Аналогично Iteration 2, для `GET /api/v1/lessons`.

### Iteration 4 — Curriculum Restore

Добавить `POST /api/v1/curriculums/{id}/restore`: entity method → service → controller + audit + RBAC.

### Iteration 5 — Program Archive Guard

Добавить validation в `ProgramService.archive()`: no-op guard, если уже archived.

### ADR: Lifecycle Semantics

Определить состояния: DRAFT → PUBLISHED → ARCHIVED → DELETED (soft-delete).

### Definition of Done

| Критерий | Описание |
|----------|---------|
| Functional | Soft-delete re-create работает. N+1 устранён. Curriculum restore работает. Program archive guard работает |
| Migration Safety | Миграции идемпотентны. Работают на существующих данных. Rollback проверен |
| Performance | SQL count ≤ 2 на list-запросах. Нет деградации latency |
| Security | Restore проверяет CURRICULUM_RESTORE. Audit логируются |
| No Architecture Regression | Нет новых зависимостей между модулями. Нет новых циклов. Нет новых legacy |
| Testing | Unit + integration для каждого изменения. Build green |
| Code Review | Каждый PR — одно логическое изменение. Минимум 2 approval |

---

## Раздел 8. Финальное заключение

### 8.1. Готова ли текущая архитектура к дальнейшему развитию?

**Да, с оговорками.** Архитектура готова на 75%. Сильные стороны:
- Доменная модель полная и согласованная (Program → GradeSubject → Topic → Lesson → Activity)
- CMF, RBAC, Audit — уже есть
- Модульная структура позволяет добавлять новые модули без рефакторинга существующих

**Чего не хватает:**
- Production-баг (soft-delete + UNIQUE) — блокирует развитие
- N+1 — сделает Teacher Workspace медленным при первом же списке
- Нет OpenAPI спецификации и тестов — замедлит разработку новых модулей

### 8.2. Какие проблемы действительно критичны?

| # | Проблема | Почему критична |
|---|----------|-----------------|
| 1 | Soft-delete + UNIQUE | Production-баг. Проявится при первом же редактировании программы учителем |
| 2 | N+1 на list-запросах | Teacher Workspace будет загружать страницу 5+ секунд при 20 GradeSubject |
| 3 | Отсутствие индекса на isDeleted | Каждый join по soft-delete таблице — full scan |
| 4 | Нет OpenAPI и тестов | Каждый новый endpoint — ручное тестирование |

Все остальные проблемы — среднего и низкого приоритета.

### 8.3. Какие рекомендации аудита являются преждевременными?

| Рекомендация | Статус |
|-------------|--------|
| Перевод @ManyToOne на ID | Преждевременно (монолит — JPA связи нормальны) |
| Выделение bounded contexts | Преждевременно (нет доказанной необходимости) |
| Микросервисы | Категорически преждевременно |
| Domain Events | Преждевременно (кроме audit — уже есть) |
| Полный DDD-рефакторинг | Преждевременно (domain model работает) |
| Переработка Aggregate Roots (Topic) | Преждевременно (Topic работает, не блокирует развитие) |
| Structural refactoring (CourseEntity, subject/) | Не преждевременно, но Stage 6, не Stage 1 |

**Правило:** Если рекомендация решает проблему, которой у нас нет — это преждевременная оптимизация.

### 8.4. Что следует начать разрабатывать уже сейчас?

**Stage 1 — Foundation Repair:**
1. Partial unique indexes для soft-delete (Production bug fix)
2. EntityGraph fix для N+1
3. Индекс на isDeleted
4. Curriculum.restore(), Program.archive()/restore()
5. Activity audit
6. Safe legacy cleanup (пустые пакеты, dead tables, deprecated permissions)

**НЕ входит в Stage 1:** Topic aggregate clarification, CourseEntity migration, subject/ package removal, cycle resolution

**Оценка:** 2-3 спринта

### 8.5. Какой следующий модуль принесет наибольшую ценность?

**Teacher Workspace.**

Обоснование:
- Учителя — primary users и content creators
- Education Core уже реализован на 80% — Teacher Workspace «подключает» пользователей к существующему API
- Student Workspace, Assessment, Curriculum Authoring, Marketplace — все они зависят от того, что учителя создадут контент
- Teacher Workspace — это не «еще один модуль», а **интерфейс к существующему ядру**

Teacher Workspace: 2-3 спринта до MVP → immediate value.

### 8.6. Как будет выглядеть архитектура SchoolPoint через 2–3 крупных этапа?

```
Текущая стадия:
┌─────────────────────────────────────┐
│         Modular Monolith            │
│  ┌─────────┐ ┌──────┐ ┌─────────┐ │
│  │Education│ │Audit │ │   CMF   │ │
│  │  Core   │ │RBAC  │ │         │ │
│  └─────────┘ └──────┘ └─────────┘ │
└─────────────────────────────────────┘

Через 3 этапа (Stage 1 + 2 + 3):
┌─────────────────────────────────────────┐
│           Modular Monolith              │
│  ┌─────────┐ ┌──────────────────┐       │
│  │Education│ │ Teacher Workspace│       │
│  │  Core   │ │ (dashboard, tree, │       │
│  │ (fixed) │ │  publishing UI)  │       │
│  └────┬────┘ └────────┬─────────┘       │
│       │               │                 │
│  ┌────▼───────────────▼──────────┐      │
│  │  Versioning & CMF Integration │      │
│  │  (Draft → Review → Publish)   │      │
│  └───────────────────────────────┘      │
│  ┌────────────────────────────────────┐ │
│  │      CMF + Audit + RBAC           │ │
│  └────────────────────────────────────┘ │
└─────────────────────────────────────────┘

Через 5 этапов (Stage 1-5):
┌─────────────────────────────────────────────┐
│           Modular Monolith                   │
│  ┌─────────┐ ┌──────────────────┐            │
│  │Education│ │ Teacher Workspace│            │
│  │  Core   │ │  (curriculum     │            │
│  │ (mature)│ │   builder UI)    │            │
│  └────┬────┘ └────────┬─────────┘            │
│       │               │                      │
│  ┌────▼────┐   ┌──────▼──────────────┐       │
│  │Version &│   │ Curriculum Authoring │       │
│  │  CMF    │   │ (templates, reuse,   │       │
│  │         │   │  co-authoring)       │       │
│  └────┬────┘   └──────────┬───────────┘       │
│       │                   │                   │
│  ┌────▼───────────────────▼───────┐           │
│  │     Import / Export           │           │
│  │     (Portable JSON format)     │           │
│  └────────────────────────────────┘           │
│  ┌────────────────────────────────────────┐   │
│  │       CMF + Audit + RBAC              │   │
│  └────────────────────────────────────────┘   │
└─────────────────────────────────────────────┘

Через 7 этапов (Stage 1-7):
┌─────────────────────────────────────────────┐
│           Modular Monolith                   │
│  ┌─────────┐ ┌──────────────────┐            │
│  │Education│ │ Teacher Workspace│            │
│  │  Core   │ │  + Authoring     │            │
│  └────┬────┘ └────────┬─────────┘            │
│       │               │                      │
│  ┌────▼────┐   ┌──────▼──────────────┐       │
│  │Version &│   │ Assessment +         │       │
│  │  CMF    │   │ Grading Engine       │       │
│  └────┬────┘   └──────┬───────────────┘       │
│       │               │                       │
│  ┌────▼───────────────▼──────┐                │
│  │   Student Workspace +     │                │
│  │     Learning Path         │                │
│  └───────────┬───────────────┘                │
│              │                                │
│  ┌───────────▼───────────────┐                │
│  │      Analytics            │                │
│  └───────────────────────────┘                │
│  ┌────────────────────────────────────────┐   │
│  │       CMF + Audit + RBAC              │   │
│  └────────────────────────────────────────┘   │
└─────────────────────────────────────────────┘
```

**Ключевые изменения:**
1. Education Core → стабильный, без production багов, с полным API
2. Teacher Workspace → основной интерфейс для учителей
3. Versioning → полноценная подсистема Draft→Publish→Archive
4. Curriculum Authoring → среда коллективного авторства с templates, reuse, co-authoring
5. Assessment → интегрирован с Education (Activity→Quiz), структурный рефакторинг завершен
6. Student Workspace → ученики подключены к программам
7. Analytics → data-driven управление

**Архитектурный стиль остается:** Modular Monolith. Никаких микросервисов, пока нет доказанной необходимости.

---

## Раздел 9. Executive Summary

### Roadmap в одном слайде

```
Stage 1 (2-3 sprints): FIX THE FOUNDATION
├── Critical: soft-delete bug, N+1, isDeleted index
├── High: restore APIs, safe legacy cleanup
├── NOT: Topic AR, CourseEntity migration, structural refactoring
└── Outcome: Production-ready Education Core

Stage 2 (3-4 sprints): TEACHER WORKSPACE MVP
├── Dashboard, Program Tree 2.0, Curriculum Builder
├── Publishing UI, Search & Filter
└── Outcome: Teachers can manage curricula

Stage 3 (2-3 sprints): VERSIONING & CMF
├── Version API, Draft branching, CMF integration
├── Version diff UI, Scheduled publishing
└── Outcome: Full content lifecycle

Stage 4 (3-4 sprints): CURRICULUM AUTHORING ← NEW
├── Content templates & library, cross-program reuse
├── Co-authoring, review & approval workflows
├── Content quality checks
└── Outcome: Collective authoring environment

Stage 5 (2-3 sprints): IMPORT/EXPORT
├── Portable format, Import/Export API
├── Bulk operations, Validation
└── Outcome: Content portability

Stage 6 (3-4 sprints): ASSESSMENT + STRUCTURAL REFACTORING
├── Activity → Quiz, Question bank, Grading
├── CourseEntity migration, cycle resolution
├── Cross-context fix, legacy subject removal
└── Outcome: Connected assessment + clean module boundaries

Stage 7 (3-4 sprints): STUDENT WORKSPACE
├── Enrollment, Progress tracking
├── Student dashboard, Basic Learning Path
└── Outcome: Complete learn-teach cycle

Stage 8 (3-4 sprints): ANALYTICS
├── Usage analytics, Performance dashboards
├── Admin reporting
└── Outcome: Data-driven insights

Stage 9 (3-4 sprints): MARKETPLACE
├── Program catalog, Cross-school sharing
├── Version catalog, Ratings
└── Outcome: Content ecosystem

Stage 10 (ongoing): AI & ADAPTIVE
├── AI content generation, Adaptive paths
├── AI assistant, Difficulty adaptation
└── Outcome: Intelligent platform
```

### Сроки

| Этап | Спринты | Релиз (при 2-недельных спринтах) |
|------|---------|----------------------------------|
| Stage 1 | 2-3 | Month 1-2 |
| Stage 2 | 3-4 | Month 3-5 |
| Stage 3 | 2-3 | Month 5-7 |
| Stage 4 | 3-4 | Month 7-10 |
| Stage 5 | 2-3 | Month 10-12 |
| Stage 6 | 3-4 | Month 12-15 |
| Stage 7 | 3-4 | Month 15-18 |
| Stage 8 | 3-4 | Month 18-21 |
| Stage 9 | 3-4 | Month 21-24 |
| Stage 10 | Ongoing | Month 24+ |

### Архитектурные риски (top 3)

| Риск | Вероятность | Влияние | Митигация |
|------|-------------|---------|-----------|
| Stage 1 затянется > 3 спринтов | Medium | High | Scope строго ограничен: только критические баги + safe cleanup |
| Co-authoring (Stage 4) окажется сложнее ожидаемого | Medium | High | Начать с content lock, не делать real-time в первой итерации |
| CourseEntity migration (Stage 6) затронет больше модулей, чем оценено | Medium | Medium | Тщательный impact analysis до начала, feature flag |

### Стратегическая карта: от набора модулей к платформе

```
СЕЙЧАС:                         ЧЕРЕЗ 5 ЭТАПОВ:                   ЧЕРЕЗ 10 ЭТАПОВ:

Набор модулей                   Teacher-Centric Platform           Образовательная экосистема
┌─────────────────┐             ┌─────────────────────┐            ┌──────────────────────────┐
│ Education Core  │             │ Teacher Workspace   │            │ Marketplace + AI         │
│ Assessment      │      →      │ Curriculum Authoring│     →      │ Adaptive Learning         │
│ CMF             │             │ Versioning          │            │ Analytics                │
│ Grade           │             │ Import/Export       │            │ Multi-tenant             │
└─────────────────┘             │ Assessment          │            │ LTI/SIS Integration      │
                                └─────────────────────┘            └──────────────────────────┘
                                
Учителя создают                Учителя управляют                  Платформа управляет
контент через API              контентом в workspace              экосистемой контента
```

### Главный вывод

> **SchoolPoint готова к Teacher Workspace.** Education Core стабилен, API полны, CMF есть. Критические баги Stage 1 устраняются за 2-3 спринта. После этого — Teacher Workspace как следующий большой модуль принесет максимальную ценность при минимальных архитектурных рисках.
>
> **Ключевое отличие этой Roadmap:** Фокус не на исправлении архитектуры, а на **последовательном превращении SchoolPoint из набора модулей в полноценную образовательную платформу**. Каждый этап:
> - Stage 1-2: учитель может работать (fix + workspace)
> - Stage 3-5: учитель может профессионально создавать контент (versioning + authoring + import/export)
> - Stage 6-7: ученик получает контент (assessment + student workspace)
> - Stage 8-10: платформа масштабируется (analytics + marketplace + AI)
>
> Архитектура (Modular Monolith, Spring Data JPA, PostgreSQL) **адекватна текущей стадии** и не требует радикальных изменений. Преждевременные оптимизации (микросервисы, полный DDD, Domain Events) следует отложить.
>
> Горизонт: 5-10 лет. В этом окне SchoolPoint может эволюционировать от модульного монолита до платформы с AI и маркетплейсом, сохраняя текущие архитектурные принципы.

---

*Документ создан на основе архитектурного аудита, GAP-анализа, DDD-анализа, анализа зависимостей, производительности и транзакций.*
