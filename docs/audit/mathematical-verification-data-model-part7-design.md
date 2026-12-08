# Stage 7 — Part 7: Data Model / Persistence

| Атрибут | Значение |
|---|---|
| Документ | `docs/audit/mathematical-verification-data-model-part7-design.md` |
| Тип | Проектный документ модели данных и персистентности |
| Статус | Проект Part 7, передан на ревью |
| Прогресс Stage 7 на входе | 6/10 (60 %); Parts 1–6 ACCEPTED |
| Граница | Концептуальная модель данных, жизненный цикл и миграционные последствия; Part 8 (лимиты/тарифы/sync-async) не проектируется |

**Легенда маркировки:**

- `[FACT]` — подтверждённый факт кода, миграций или принятых документов.
- `[STAGE 6.4]` — закрытое продуктовое решение.
- `[PART 1–6]` — принятое решение Stage 7.
- `[TECH PROPOSAL]` — техническое предложение Part 7.
- `[OPEN TECH QUESTION]` — открытый технический вопрос.
- `[OPEN PO QUESTION]` — открытый вопрос Product Owner.

---

## 1. Цель и границы Part 7

- `[TECH PROPOSAL]` Цель Part 7 —определить концептуальную модель данных для пошаговой проверки математических решений, обеспечивающую воспроизводимость результата без повторного вычисления, сохранение неизменности snapshot и совместимость с существующими попытками.
- `[PART 1–6]` Основа: Stage 6.4, Parts 1–6 (`docs/audit/target-architecture-mathematical-solution-verification.md`, `step-by-step-verification-algorithm.md`, `rule-registry-part5-design.md`, `mathematical-verification-api-contracts-part6-design.md`).
- `[TECH PROPOSAL]` Part 7 отвечает на четыре вопроса: где хранить step-результат; откуда брать SPE; как ведут себя идемпотентность и `N/A`; как сохранить историческую совместимость V1/V2 и старых попыток.
- `[TECH PROPOSAL]` Документ не содержит DDL, JPA-классов, миграций и кода; конкретные таблицы/колонки/JSON-структуры остаются на этапе реализации после выбора открытых вопросов.
- `[TECH PROPOSAL]` Не проектируются HTTP-маршруты и версии DTO (Part 6), числовые лимиты, тарифы `ResourceGuard`, sync/async и retry/fallback (Part 8).

---

## 2. Фактический аудит текущей модели данных

### 2.1. Попытки учащихся

- `[FACT]` `backend/src/main/java/ru/ildar/schoolpoint/question/entity/StudentQuestionAttemptEntity.java:23-37`: сущность `student_question_attempts`, inherits `BaseEntity`, индексы по `student_profile_id`, `question_id`, `answered_at`, `attempt_type`, `interaction_id`.
- `[FACT]` Там же: `:39-45` — `ManyToOne` на `StudentProfileEntity` (`student_profile_id`, nullable=false) и опциональная связь с `QuestionEntity`; `:47-49` — `attemptSource` (`AttemptSource`); `:51-55` — `exerciseReferenceId` и `questionSnapshotId`; `:57-61` — `answer` (VARCHAR 255) и `answerPayload` (TEXT); `:63-64` — `correct: boolean` NOT NULL; `:66-70` — баллы; `:72-73` — `answeredAt`; `:79-83` — `interactionId` и `idempotencyKey`; `:85-101` — XP-поля.
- `[FACT]` `backend/src/main/java/ru/ildar/schoolpoint/question/repository/StudentQuestionAttemptRepository.java`: `findByIdempotencyKeyAndStudentProfileId`, `existsBy...CorrectTrue` для XP-дедупликации, `findByStudentProfileIdAndExerciseReferenceIdAndQuestionSnapshotIdAndAttemptSource`.
- `[FACT]` `backend/src/main/resources/db/migration/V220__add_snapshot_attempt_support.sql`: `attempt_source`, `exercise_reference_id`, `question_snapshot_id`, `answer_payload`; CHECK `chk_attempt_source_consistency` требует для `SNAPSHOT`: `question_id IS NULL`, `exercise_reference_id`/`question_snapshot_id` NOT NULL, `answer IS NULL`, `answer_payload IS NOT NULL`; partial index `idx_sqa_snapshot_correct`.
- `[FACT]` `backend/src/main/resources/db/migration/V221__add_idempotency_key_to_student_question_attempts.sql`: `idempotency_key`, `max_points`, XP-поля; уникальный partial index `uq_sqa_idempotency_key_per_student` на `(student_profile_id, idempotency_key)` WHERE `attempt_source='SNAPSHOT' AND idempotency_key IS NOT NULL`.
- `[FACT]` `SnapshotQuestionAttemptService.java:928-962`: вставка через `INSERT ... ON CONFLICT ... DO NOTHING RETURNING id` с начальными `correct=FALSE, earned_points=0`; `:1045-1053` — сравнение payload через `objectMapper.readTree(...).equals(...)` (независимо от порядка ключей); `:1018-1039` — восстановление `SnapshotAttemptResult` из strings; `:1087-1107` — сериализация карты ответов в JSON (пустая карта → `{}`).
- `[FACT]` `SnapshotQuestionAttemptService.java:852-919`: блокировка `StudentProfile` через `findByUserIdForUpdate`, атомарная вставка, проверка `alreadySolved`, начисление XP и обновление попытки в одной транзакции.

### 2.2. Snapshot и вопросы

- `[FACT]` `ExerciseReference.java:11-22, 51-64, 95-97`: immutable snapshot; `snapshot` JSONB `updatable=false`; `snapshotSchemaVersion`; partial unique index на активный `activity_id`; нет mutation-методов.
- `[FACT]` `V174__create_exercise_references_table.sql`: `exercise_references` с `snapshot JSONB NOT NULL`, `snapshot_schema_version`, `captured_at`, `original_exercise_id` без FK; `V210__...sql` заменяет полный UNIQUE на partial `uq_exercise_reference_activity_active WHERE is_deleted=false`.
- `[FACT]` `ExerciseSnapshotV1.java:20-97`: V1 хранит denormalized `QuestionSnapshot(id, title, questionText, explanation, questionType, points, options, contentJson)`; `OptionSnapshot.isCorrect` — булевый признак правильного варианта, а `OptionSnapshot.text` — его содержимое.
- `[FACT]` / `[OPEN TECH QUESTION]` Признак `isCorrect` сам по себе не является SPE; связь содержимого `OptionSnapshot.text` с исходным выражением задачи (SPE), относительно которого проверяются преобразования ученика, не подтверждена семантикой Snapshot V1/V2.
- `[FACT]` `ExerciseSnapshotV2.java:25-140`: V2 хранит `QuestionSnapshotV2.tasks`, `TaskSnapshot(id, position, taskType, content, contentJson, generalExplanation, stepByStepSolution, options)`; обратная совместимость через плоский `options`. В `TaskSnapshot.options` также различаются булевый `isCorrect` и текстовое содержимое.
- `[FACT]` `ExerciseSnapshotFactory.java:53,117`: `buildSnapshotV1` / `buildSnapshotV2` создают immutable snapshot; `:199-205, 287-294` выбирают published version, fallback на current version.
- `[FACT]` `StudentExerciseSnapshotService.java:194-224`: `getRawSnapshot` десериализует по `snapshotSchemaVersion` (1 или 2) и проверяет согласованность версии внутри snapshot; `:226-257` — дополнительная проверка совпадения `schemaVersion`.
- `[FACT]` `QuestionVersionEntity.java:34-116`: `question_version` с `versionNumber`, `status`, `contentJson` (JSONB), связями с `QuestionEntity` и `TaskEntity`; published version выбирается через `question.getPublishedVersion()`.
- `[FACT]` `V220` добавляет FK `exercise_reference_id → exercise_references(id) ON DELETE RESTRICT`, защищая snapshot от удаления.

### 2.3. Связь с принятыми контрактами

- `[PART 1]` `correctAnswer` — одно значение; шаги в API отсутствуют; step-типы Frontend (`CalculationStep`, `StepRepresentation`) — authoring/UI.
- `[PART 6]` `SnapshotAttemptResult` — legacy-контракт с `correct`; `StepVerificationResult` — отдельный контракт без `correct`, с `verdict` и составом результата по 2.7.
- `[PART 5]` `Rule Registry` отдаёт определения выбранного набора; версия фиксируется в результате, но источник выбора версии открыт.
- `[PART 4]` SPE абстрактен; источник и хранение отнесены к Part 7.

---

## 3. Ограничения текущего persistence

- `[FACT]` `StudentQuestionAttemptEntity.correct` — обязательный `boolean` (`:63-64`); в нём нет представления `PARTIAL_CORRECT`, `NOT_VERIFIED` как отдельного вердикта и `N/A` без штрафа.
- `[FACT]` `answerPayload` хранит только сериализованную карту `answers`; последовательность шагов, результаты шагов, первую ошибку, объяснение, assessment и флаги дефектов в текущей строке попытки отсутствуют.
- `[FACT]` CHECK `chk_attempt_source_consistency` из `V220` требует для `SNAPSHOT`: `question_id IS NULL` и `answer_payload IS NOT NULL`. Условие запрещает `NULL`, но не проверяет непустоту строки или JSON-структуру.
- `[FACT]` Текущая реализация (`SnapshotQuestionAttemptService.java:1097-1107`) сериализует в `answer_payload` карту `answers` (`Map<String,String>`; `null`/пустая карта → `{}`), а не последовательность `steps`. Несовместимость step-формы связана с семантикой DTO, сериализации и обработки payload, а не только с CHECK-ограничением.
- `[FACT]` Нет полей `verdict`, `ruleSetId`, `ruleSetVersion`, `problemDefect`, `infrastructureFailure`, `firstError`, `steps`.
- `[FACT]` Нет отдельного поля SPE; для legacy single-answer проверки `checkExpressionV1/V2ForTask` находит `OptionSnapshot` с `isCorrect = true` и использует его `text`. Это не подтверждает, что данное содержимое является SPE/исходным выражением задачи для пошаговой проверки.
- `[FACT]` Идемпотентность привязана к паре `(student_profile_id, idempotency_key)` в SNAPSHOT-попытках; повтор с тем же payload возвращает сохранённый результат, с другим — 409.
- `[FACT]` XP-дедупликация использует `correct = TRUE`; `N/A` не должен приводить к `correct = TRUE`.
- `[TECH PROPOSAL]` Текущей сущности недостаточно для полной воспроизводимости пошаговой проверки: требуется либо расширение модель попытки, либо отдельная структура данных, связанная с попыткой; выбор физического воплощения — после проработки открытых вопросов.

---

## 4. Целевая концептуальная модель данных

- `[TECH PROPOSAL]` Модель строится вокруг уже существующей попытки как агрегата операции и сохраняет её роль для идемпотентности, XP и истории.
- `[TECH PROPOSAL]` Концептуальные элементы:

| Элемент | Назначение | Связь с существующим | Маркер |
|---|---|---|---|
| `StudentQuestionAttempt` (расширяемый агрегат) | Идентификация операции, студент, snapshot, вопрос, время, баллы, XP, идемпотентность | Текущая сущность `student_question_attempts` | `[FACT]` + `[TECH PROPOSAL]` |
| `StepSubmission` | Зафиксированная последовательность выражений шагов в порядке отправки | Связь с попыткой; заменяет/дополняет `answerPayload` для step-формы | `[PART 1–6]` + `[TECH PROPOSAL]` |
| `StepCheck` | Результат проверки одного шага: оценка, категория, NO-OP/FORM_CHANGE, вычисленное состояние на границе контракта | Связь с `StepSubmission` по позиции | `[PART 4–5]` + `[TECH PROPOSAL]` |
| `VerificationOutcome` | `verdict`, первая ошибка (позиция/категория), assessment, объяснение, `infrastructureFailure?: {code, reason}`, `problemDefect?: {code, reason}` | Связь 1:1 с агрегатом проверки | `[STAGE 6.4]` + `[PART 6]` + `[TECH REQUIREMENT]` |
| `RuleSetBinding` | `ruleSetId` + использованная `ruleSetVersion` для воспроизводимости | Ссылка на результат проверки; источник выбора версии открыт | `[PART 5]` + `[OPEN TECH QUESTION]` |
| `SpeBinding` | Ссылка на эталонное семантическое выражение или способ его получения для конкретного вопроса/задачи | Связь с `exercise_reference_id` + `question_snapshotId`; физическое воплощение открыто | `[PART 4–6]` + `[OPEN TECH QUESTION]` |

- `[TECH PROPOSAL]` Альтернативы, рассмотренные до выбора физической модели:
  1. хранить весь состав результата в расширенной строке попытки — минимальное изменение, но смешивает legacy и step-семантику;
  2. выделить отдельную step-попытку и связанные шаги — ясная граница и историческая совместимость, но требует решения о связи с идемпотентностью и XP;
  3. хранить step-результат как версионированный payload внутри существующего агрегата — компактно, но требует строгой/schema-version disciplines.
- `[TECH PROPOSAL]` Part 7 не выбирает между ними окончательно: выбор зависит от PO-решений по `N/A` и историческим snapshot и от технического решения о representation шага.
- `[OPEN TECH QUESTION]` Уровень привязки пошаговой попытки: одна последовательность шагов относится ко всему вопросу (`questionSnapshotId`) или к конкретному `TaskSnapshot` внутри вопроса. Snapshot V2 допускает несколько tasks, `SpeBinding` уже допускает `taskId`, а `StepSubmission` сейчас не содержит привязки к задаче.
- `[TECH PROPOSAL]` При question-level привязке `StepSubmission` и `VerificationOutcome` связываются с вопросом, а `SpeBinding` должен однозначно выбирать SPE вопроса. При task-level привязке каждый `StepSubmission` обязан нести `taskId`, а `SpeBinding` и `VerificationOutcome` должны ссылаться на тот же task; иначе результат проверки нельзя однозначно отнести к задаче. Вариант не выбирается в Part 7.
- `[PART 6]` `correct` остаётся только в legacy `SnapshotAttemptResult`; в новых структурах используется `verdict`, а не `correct`.
- `[TECH REQUIREMENT]` Поле `correct` остаётся ТОЛЬКО в legacy `StudentQuestionAttemptEntity` для обратной совместимости V1/V2. В новых структурах (`VerificationOutcome`, `StepVerificationResult`) используется `verdict` + флаги `infrastructureFailure`/`problemDefect`. `correct=false` **не используется** для представления технического сбоя или дефекта задания (OQ-17).
- `[TECH REQUIREMENT]` Чёткое разделение трёх слоёв:
  1. **Persistence entity** (`StudentQuestionAttemptEntity`): legacy поле `correct: boolean NOT NULL` для V1/V2 обратной совместимости; новые поля `verdict`, `infrastructureFailure`, `problemDefect` опциональны.
  2. **Service-internal result** (внутренний результат `SnapshotQuestionAttemptService` / ): `verdict` + флаги, без `correct`.
  3. **Public DTO** (`SnapshotAttemptResult` legacy / `StepVerificationResult` step): step-контракт содержит `verdict`, `infrastructureFailure`, `problemDefect`; legacy DTO содержит `correct`. При техническом сбое/дефекте задания в step-контракте `verdict=null` + флаги; legacy `correct` не маскирует технический сбой.

---

## 5. Хранение последовательности и воспроизводимость

- `[STAGE 6.4]` Состав результата включает восемь элементов; `[PART 6]` добавляет баллы, XP и время ответа.
- `[TECH PROPOSAL]` Для воспроизводимости результат проверки обязан хранить: отправленную последовательность выражений, порядок шагов, результаты шагов, позицию/категорию первой ошибки, `verdict`, детализацию оценки, объяснение, флаги дефекта задания и сбоя, `ruleSetId`/`ruleSetVersion`, идентификаторы snapshot/вопроса и время.
- `[FACT]` Текущий `answerPayload` хранит только JSON карты ответов; порядок шагов в нём отсутствует.
- `[OPEN TECH QUESTION]` Уровень привязки шагов (вопрос vs `TaskSnapshot`) влияет на набор идентификаторов, которые должны храниться вместе с последовательностью и результатом; `StepSubmission` пока не имеет `taskId`, поэтому task-level проверка потребует явной идентификации задачи.
- `[TECH PROPOSAL]` Порядок шагов должен быть частью сохраняемых данных, а не выводиться из порядка объектов: иначе Terminal Rule и позиция первой ошибки не воспроизводятся.
- `[PART 4]` Игнорируемые после терминального состояния шаги не влияют на результат; Part 7 не хранит их как ошибки, а представление суффикса открыто PO-вопросом.
- `[PART 5]` В результате фиксируется именно использованная версия набора правил; исторические попытки без версии должны оставаться читаемыми как legacy.
- `[TECH PROPOSAL]` Каноническая форма рационального значения хранится на границе контракта; внутренние несокращённые representation не требуются для воспроизведения результата.
- `[OPEN TECH QUESTION]` Representation шага и формат сохранения step-результата зависят от Part 6/5 открытых вопросов; Part 7 не фиксирует JSONB vs отдельные сущности как итоговый выбор.

---

## 6. SPE и связь с Snapshot V1/V2

- `[PART 4–6]` SPE — абстрактная архитектурная потребность; его источник, жизненный цикл и способ предоставления не определены.
- `[FACT]` Сейчас legacy-проверка EXPRESSION использует из raw snapshot (`ExerciseSnapshotV1/V2`) `OptionSnapshot` с `isCorrect = true` и его `text`; student-safe DTO убирает и признак, и содержимое эталона.
- `[FACT]` / `[OPEN TECH QUESTION]` Утверждение «SPE уже восстанавливается из существующего snapshot» не подтверждено: `isCorrect` — только признак, авозможна ли `OptionSnapshot.text` исходным выражением задачи для преобразований, требует проверки семантики Snapshot V1/V2 и `TaskSnapshot`.
- `[FACT]` `ExerciseReference.snapshot` immutable (`updatable=false`); `ExerciseReference` не имеет mutation-методов; активный reference один на actividad через partial unique index V210.
- `[TECH PROPOSAL]` Возможные источники SPE (без выбора):
  1. деривация из `OptionSnapshot` с `isCorrect = true` в Snapshot V1/V2 — гипотетический вариант: требуется отдельно проверить, что содержимое `option` действительно является SPE (исходным выражением задачи), а не только ожидаемым конечным ответом;
  2. новое поле в будущей версии snapshot (CoW-путь) — сохраняет неизменность опубликованных snapshot, но требует миграции/новой версии и не покрывает старые V1/V2;
  3. отдельная связанная структура `(exerciseReferenceId, questionSnapshotId[, taskId]) → SPE` — не мутирует snapshot, но требует решения о версионировании и согласованности с CoW.
- `[TECH PROPOSAL]` Независимо от выбора, SPE не должен попадать в student-safe DTO; чтение должно быть внутренним (server-side), как CURRENT `getRawSnapshot`.
- `[OPEN TECH QUESTION]` Какая из трёх моделей источника SPE принимается; если выбирается деривация из `OptionSnapshot`, как проверяется, что его содержимое — SPE, а не только конечный ответ; как обеспечивается согласованность SPE с условием задачи для `REFERENCE_MISMATCH`.
- `[OPEN PO QUESTION]` Что делать с историческими Snapshot V1/V2, у которых нет отдельного SPE: рассмотреть деривацию после проверки семантики `OptionSnapshot`, считать задание непригодным для пошаговой проверки или разрешить только одношаговый путь.

---

## 7. Идемпотентность и `N/A`

- `[FACT]` Fast path `findByIdempotencyKeyAndStudentProfileId` выполняется до чтения snapshot; при совпадении ключа, но другом payload — `ConflictException`.
- `[FACT]` Сравнение payload — JSON tree equality без учёта порядка ключей; для step-формы порядок шагов является частью содержимого и должен участвовать в сравнении, иначе разные решения могут быть приняты за одну операцию.
- `[TECH PROPOSAL]` Один `idempotencyKey` продолжает обозначать одну намеренную отправку; повтор с тем же key и тем же step-payload возвращает сохранённый результат без повторной проверки и без повторного XP.
- `[STAGE 6.4]` `N/A` — не ошибка ученика и не штраф; XP не начисляется.
- `[FACT]` Текущая модель хранит `correct: boolean` NOT NULL и не различает `N/A`; простой `correct = false` приравнял бы дефект задания/сбой к отрицательному ответу.
- `[TECH PROPOSAL]` Для `N/A` необходим отдельный признак исхода в модели данных, отличный от student-вердикта; конкретное представление (`verdict = N/A` + флаги, отдельный status) выбирается после PO-решения.
- `[OPEN PO QUESTION]` Сохраняется ли `N/A`-исход как попытка; какие данные доступны после `N/A`; является ли повторная проверка новой операцией с новым ключом или повтором той же операции.
- `[OPEN TECH QUESTION]` Как связать повтор после `N/A` с исходной операцией без нарушения уникальности `(student_profile_id, idempotency_key)`; retry/fallback-политика — Part 8.
- `[PART 6]` Конкретный endpoint/версия для step-контракта остаётся открытым; Part 7 не навязывает маршрутизацию.

---

## 8. Версии и историческая совместимость

- `[FACT]` Snapshot V1 CURRENT_VERSION=1, V2 CURRENT_VERSION=2; `getRawSnapshot` выбирает десериализатор по `snapshotSchemaVersion` и проверяет совпадение версии внутри snapshot.
- `[FACT]` `ExerciseReference` immutable; CoW/soft-delete с partial unique index на активный `activity_id`; опубликованное задание не мутируется.
- `[FACT]` `QuestionVersionEntity` хранит версии вопроса и published status; `ExerciseSnapshotFactory` выбирает published version с fallback на current.
- `[TECH PROPOSAL]` Исторические попытки до внедрения пошаговой проверки продолжают читаться как legacy-одношаговые; для них поля step-результата и `ruleSetVersion` отсутствуют и не должны симулироваться.
- `[FACT]` `V220`/`V221` уже расширили попытку без потери legacy-строк; новый подход должен сохранить этот принцип аддитивности.
- `[PART 5]` Rule Registry версия фиксируется в результате; исторические результаты ссылаются на ту версию, которая была использована, даже если набор правил эволюционировал.
- `[TECH PROPOSAL]` Миграционные последствия: новые поля/структуры должны быть необязательными для существующих строк; исторический backfill запрещён без PO-решения; reading-путь должен различать «нет данных» и «данные отсутствуют по ошибке».
- `[OPEN TECH QUESTION]` Способ версионирования наборов правил и миграции исторических наборов; источник выбора версии для новой проверки.
- `[OPEN PO QUESTION]` Требуется ли backfill исторических snapshot/попыток для пошаговой проверки или достаточно явного наследования legacy-пути.

---

## 9. Миграционные последствия и безопасность данных

- `[TECH PROPOSAL]` Любое расширение модели должно сохранять три инварианта: immutability snapshot, идемпотентность попыток, absence штрафа для `N/A`.
- `[FACT]` FK `exercise_reference_id → exercise_references ON DELETE RESTRICT` защищает связанные попытки от потери snapshot.
- `[TECH PROPOSAL]` Если вводится отдельная step-структура, она должна быть связана с попыткой так, чтобы повторный запрос не создавал вторую логическую попытку с тем же ключом.
- `[TECH PROPOSAL]` Студенческий доступ к сохранённым структуре должен фильтроваться по `student_profile_id`; SPE и техническая диагностика не раскрываются.
- `[OPEN TECH QUESTION]` Политика хранения объяснения и assessment: вместе с результатом или отдельной версионированной записью — не определена.
- `[OPEN PO QUESTION]` Срок жизни и доступность исторических step-результатов для ученика/учителя — не определены.

---

## 10. Открытые вопросы

**[OPEN TECH QUESTION]:**

- Физическое воплощение step-результата: расширение попытки, отдельная step-попытка или версионированный payload.
- Representation шага и формат сохранения порядка/результатов; согласуется с Part 5/6.
- Уровень привязки пошаговой попытки: `questionSnapshotId` vs конкретный `TaskSnapshot`. Последствия: для task-level нужны `taskId` в `StepSubmission`, однозначный `SpeBinding` на тот же task и `VerificationOutcome` с тем же task; для question-level — единый SPE вопроса и единый результат. Вариант не выбирается.
- Источник SPE и способ связи с `ExerciseReference`/`questionSnapshotId`/`taskId`; проверка `REFERENCE_MISMATCH`, включая проверку того, что `OptionSnapshot.text` является SPE, а не только конечным ответом.
- Способ представления `N/A` в модели данных без смешивания с `correct = false`.
- Связь повтора после `N/A` с idempotency key и уникальным индексом.
- Способ версионирования `Rule Registry` и миграции исторических наборов.
- Хранение объяснения и assessment; представление игнорируемого суффикса шагов.
- Числовые лимиты, тарифы, sync/async и retry/fallback — Part 8.

**[OPEN PO QUESTION]:**

- Сохранять ли `N/A` как попытку и разрешать ли повторную проверку; доступные данные после `N/A`.
- Политика для исторических Snapshot V1/V2 без отдельного SPE.
- Backfill исторических попыток/snapshot для пошаговой проверки или legacy-only чтение.
- Источник выбора версии набора правил для конкретной проверки.
- Срок жизни и видимость step-результатов, OQ-16 и критерий `NO-OP` не закрываются настоящим документом.

---

## 11. Матрица трассируемости

| Требование / факт | Источник | Решение Part 7 | Зависимость |
|---|---|---|---|
| Три вердикта + `N/A` без штрафа | `[STAGE 6.4]` 2.1, 2.4 | Отдельный признак исхода, отличный от `correct` | `[OPEN PO QUESTION]` N/A как попытка |
| Состав результата проверки | `[STAGE 6.4]` 2.7 + `[PART 6]` | `VerificationOutcome` + `StepCheck` + `RuleSetBinding` | `[OPEN TECH QUESTION]` representation |
| `correct` только в legacy | `[PART 6]` | Новые структуры без `correct` | — |
| Идемпотентность и XP | `[FACT]` V221 + сервис | Сохранение key, payload-сравнение с учётом порядка шагов | `[OPEN PO QUESTION]` повтор после N/A |
| SPE абстрактен | `[PART 4–6]` | Три варианта источника без выбора | `[OPEN TECH QUESTION]` / `[OPEN PO QUESTION]` |
| Уровень привязки шагов: вопрос vs Task | `[FACT]` Snapshot V2 + `[TECH PROPOSAL]` | `StepSubmission` / `SpeBinding` / `VerificationOutcome` не фиксируют уровень | `[OPEN TECH QUESTION]` `taskId` в step-контракте |
| Snapshot immutable, CoW V1/V2 | `[FACT]` V174/V210/V220 | Новые данные не мутируют snapshot | — |
| Версия набора правил в результате | `[PART 5]` | `RuleSetBinding` | `[OPEN TECH QUESTION]` источник выбора |
| Исторические попытки | `[FACT]` V220/V221 | Legacy-чтение без backfill по умолчанию | `[OPEN PO QUESTION]` backfill |
| OQ-16 / NO-OP не закрываются | `[STAGE 6.4]` 2.3, 2.6 | Контракт не кодирует критерий | PO |

---

## 12. Итог и STOP GATE

- `[TECH PROPOSAL]` Part 7 зафиксировал ограничения текущей модели и концептуальную целевую структуру, не выбирая физическую схему до решения открытых вопросов.
- `[PART 1–6]` Принятые API-контракты, алгоритм и Rule Registry не изменены; SPE и endpoint-версионирование остаются открытыми.
- `[TECH PROPOSAL]` Документ передан на ревью; переход к Part 8 не выполняется до явного принятия Part 7.

**Конец Part 7.**
