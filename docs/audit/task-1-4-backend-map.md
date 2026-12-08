# Задача 1.4 — Карта Backend Java

## 1. Сводка

- Вычислительное ядро Backend расположено в `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/`: `Rational`, AST, `Lexer`, `Parser`, `Evaluator`, `EvaluationException`, `ResourceGuard`-зависимые лимиты. Отдельного Spring-конфига для этого ядра не найдено.
- Прикладной слой проверки EXPRESSION расположен в `assessment/application/validation/expression/`: `ExpressionValidatorImpl`, `InputContractValidator`, `ExpressionValidationRequest/Result` и коды ошибок.
- Verification-слой расположен в `assessment/application/verification/`: `StepNormalizer`, `EquivalenceEngine`, `TransitionMatcher`, `TransitionValidator` и модели `ParsedStep`/`StepTransition`.
- Реальный production-путь проверки выражения по вопросу: `QuestionAnswerController` → `ExpressionQuestionAnswerService` → `ExpressionValidator` → `StepNormalizer`/`Evaluator` + `EquivalenceEngine`.
- Snapshot-поток использует тот же `ExpressionValidator`, но его DTO `SnapshotAttemptRequest` содержит неактивное поле `steps`, которое отклоняется валидацией.
- `TransitionMatcher` и `TransitionValidator` объявлены Spring-компонентами, но производственных вызовов вне тестов не найдено; `StepTransition` также не отдаётся ни одним контроллером.
- Второго expression-Evaluator, второго expression-Parser, второго Step Engine или второй полной Rational-реализации в `src/main/java` не найдено. Есть private shadow `TransitionMatcher.Rational` и отдельные числовые/строковые проверки вне math-engine.
- Backend не отдаёт Frontend структурированные шаги решения: в DTO и контроллерах нет `CalculationStep`, `before/after`, `ruleId` или `stepType`; `SnapshotAttemptRequest.steps` — только входной `List<String>`, и он отклоняется.
- Guard-механизмы: `StepNormalizer` создаёт отдельный `ResourceGuard` на нормализацию, `ExpressionValidatorImpl` создаёт отдельный guard для сравнения; `TransitionMatcher` и legacy/numeric пути работают без guard. Математические feature-флаги и профили не найдены.

## 2. Карта пакетов

Пакеты перечислены по фактическому участию в математическом или проверочном пути; пакеты, существующие только для UI/домена и не вызывающие math-ядро, отмечены отдельно.

| Пакет | Назначение | Ключевые классы | Зависимости |
|---|---|---|---|
| `ru.ildar.schoolpoint.assessment.application.validation.expression.math` | Точная математика: AST, лексер, парсер, evaluator, Rational, коды/исключения вычисления | `Rational`, `AstNode`, `NumberNode`, `UnaryNode`, `BinaryNode`, `ChainNode`, `ParenthesesNode`, `FracNode`, `PowerNode`, `RootNode`, `PercentNode`, `AbsNode`, `NodeType`, `BinaryOperator`, `ChainOperator`, `UnaryOperator`, `Token`, `ParseResult`, `Lexer`, `Parser`, `Evaluator`, `EvaluationException`, `EvaluationErrorCode` | Зависит от `ExpressionStudentErrorCode` и `ResourceGuard` из родительского expression-пакета; `java.math.BigInteger`; Spring-аннотаций в math-классах не найдено |
| `ru.ildar.schoolpoint.assessment.application.validation.expression` | Внутренний контракт EXPRESSION v1 и прикладная реализация проверки | `ExpressionValidationRequest`, `ExpressionValidationResult`, `ExpressionValidationStatus`, `ExpressionStudentErrorCode`, `ExpressionContractErrorCode`, `ExpressionPublicErrorCode`, `ExpressionValidator`, `ExpressionValidatorImpl`, `InputContractValidator`, `ResourceGuard` | `ExpressionValidatorImpl` зависит от `verification.StepNormalizer`, `verification.EquivalenceEngine`, `verification.model.ParsedStep`, math-ядра и application-exception; `InputContractValidator` зависит от `BigInteger`; Jackson только на DTO |
| `ru.ildar.schoolpoint.assessment.application.verification` | Нормализация одного выражения, проверка эквивалентности и структурная проверка педагогических переходов | `StepNormalizer`, `EquivalenceEngine`, `TransitionMatcher`, `TransitionValidator` | Math-ядро, `ResourceGuard`, `verification.model`, `verification.rule`; `TransitionMatcher` использует локальный nested `Rational`; Spring `@Component` |
| `ru.ildar.schoolpoint.assessment.application.verification.model` | Модели ParsedStep и результата перехода, диагностика, каталог правил | `ParsedStep`, `StepTransition`, `TransitionResult`, `TransitionRule`, `TransitionDiagnostic`, `TransitionDiagnosticCode`, `VerificationInputErrorCode`, `VerificationInputRole` | Math-типы (`AstNode`, `Rational`, `Lexer`, `EvaluationErrorCode`), expression error codes, `EquivalenceEngine.EquivalenceResult`; внешних сервисных зависимостей нет |
| `ru.ildar.schoolpoint.assessment.application.verification.rule` | Реестр метаданных и статусов правил | `TransformationRuleRegistry`, `RuleMetadata`, `RuleSupportStatus` | `TransitionRule`; используется `TransitionMatcher` и `TransitionValidator`; Spring `@Component` только у registry |
| `ru.ildar.schoolpoint.assessment.application.service` | Прикладные сценарии ответа на вопрос; здесь находится EXPRESSION-оркестрация | `ExpressionQuestionAnswerService`, `SimpleValueQuestionAnswerService`, `InputQuestionAnswerService`, `AnswerFeedbackModePolicy`, `StudentAssignmentCompletionService` | `ExpressionValidator`, expression DTO/коды, domain/repositories, `XpService`/`CurrentUserProvider`; сервисы numeric/input используют `validation.input` |
| `ru.ildar.schoolpoint.assessment.controller` | REST-контроллеры студенческих ответов и authoring вопросов | `QuestionAnswerController`, `QuestionBankController` | `ExpressionQuestionAnswerService`, другие answer services, `QuestionBankService`, DTO, repositories, security `QUESTION_ANSWER` |
| `ru.ildar.schoolpoint.assessment.application.dto`; `.dto.input` | REST/application DTO для вопросов и ответов | `SubmitInputAnswerRequest`, `InputAnswerResult`, `StudentSimpleValueQuestionResponse`, `CreateQuestionRequest`, `UpdateQuestionRequest`, `QuestionVersionResponse`, `QuestionOptionResponse`, `InputDefinition`, `InputQuestionContent` | Доменные enum/типы и Jackson; сам DTO математику не выполняет |
| `ru.ildar.schoolpoint.assessment.application.exception` | Исключения прикладного слоя EXPRESSION | `ExpressionContractException`, `ExpressionRequestException`, `ExpressionTechnicalFailureException` | `ExpressionContractErrorCode`, `BaseException`/`BusinessException`; обрабатываются `GlobalExceptionHandler` |
| `ru.ildar.schoolpoint.assessment.application.validation` | Authoring-валидация состава вопроса | `QuestionContentValidator`, `InputContentValidator`, `FillGapsDocumentValidator`, `SentenceBuilderContentValidator` | DTO, доменные сущности, `BusinessException`; для EXPRESSION проверяет наличие `correctAnswer`, но математический parser/evaluator не вызывает |
| `ru.ildar.schoolpoint.assessment.application.validation.input` | Проверка текстовых/числовых INPUT-ответов вне expression-engine | `InputAnswerValidator`, `TextAnswerValidator`, `NumberAnswerValidator`, `DecimalAnswerValidator` | `InputDefinition`, `InputType`, `BigDecimal`, строковая нормализация; `Rational`/`Evaluator` не использует |
| `ru.ildar.schoolpoint.education.application.service.snapshot` | Snapshot Submit Flow и проверка вопросов из immutable snapshot | `SnapshotAttemptRequest`, `SnapshotAttemptResult`, `SnapshotQuestionAttemptService` | `ExpressionValidator`, snapshot reader `StudentExerciseSnapshotService`, repositories, `XpService`, `InputAnswerValidator`, Jackson |
| `ru.ildar.schoolpoint.education.controller` | REST endpoint Snapshot-попытки | `SnapshotQuestionAttemptController` | `SnapshotQuestionAttemptService`, `SnapshotAttemptRequest/Result`, security `QUESTION_ANSWER` |
| `ru.ildar.schoolpoint.education.application.service` и `education.domain.model` | Чтение snapshot и модели снимков | `StudentExerciseSnapshotService`, `ExerciseSnapshotV1`, `ExerciseSnapshotV2` | Репозиторий ExerciseReference, JSON snapshots; math-вычисления не выполняют, поставляют `correctAnswer`-тексты в сервис проверки |
| `ru.ildar.schoolpoint.question.controller`, `.service`, `.flow`, `.dto` | Legacy-поток случайных/learning-вопросов | `QuestionController`, `QuestionService`, `ExactQuestionAnswerChecker`, `AbstractQuestionFlowProcessor`, `LearningQuestionFlowProcessor`, `SubmitAnswerRequest/Response` | Строковое сравнение, flow-процессоры, repositories; math-ядро не вызывает |
| `ru.ildar.schoolpoint.common.exception` | Единый HTTP-маппинг ошибок | `GlobalExceptionHandler` | `ExpressionContractException`, `ExpressionRequestException`, `BaseException`, `BusinessException`; также validation exceptions |
| `ru.ildar.schoolpoint.config`, `ru.ildar.schoolpoint.authorization.security` | Security/wiring уровня приложения | `SecurityConfig`, `ApiEndpoints`, security-модели | `@PreAuthorize` `QUESTION_ANSWER`; math-specific bean/config не найдено |
| `ru.ildar.schoolpoint.feature` и `config/features.yml` | Платформенные feature-флаги и navigation features | `FeatureCode`, `FeatureRegistry`, `PlatformFeatureAdminService`; файл `features.yml` | В math/verification коде флаги не используются; `features.yml` оставлен зарезервированным |

## 3. Карта классов

Сохранены формулировки задачи: **«Входящие зависимости»** — классы, которые использует данный класс; **«Исходящие зависимости»** — кто использует данный класс.

| Путь | Роль | Входящие зависимости | Исходящие зависимости | Тип (API / internal / shadow) |
|---|---|---|---|---|
| `backend/src/main/java/ru/ildar/schoolpoint/assessment/application/validation/expression/math/Rational.java` | rational / exact arithmetic | `java.math.BigInteger`, `ResourceGuard`, `ResourceGuard.BoundCheck` | `Evaluator`, `EquivalenceEngine`, `ParsedStep`, `StepNormalizer` (тип значения), `TransitionMatcher` (через преобразование), тесты `RationalTest`/`RationalVariantBTest` | internal core |
| `.../math/Evaluator.java` | evaluator | `AstNode`, `NumberNode`, `UnaryNode`, `BinaryNode`, `ChainNode`, `ParenthesesNode`, `FracNode`, `PowerNode`, `RootNode`, `PercentNode`, `AbsNode`, `Rational`, `ResourceGuard`, `EvaluationException`, `EvaluationErrorCode` | `StepNormalizer`, прямые тесты `EvaluatorTest`/`ParserExtendedTest`/`RationalVariantBTest` | internal core |
| `.../math/Lexer.java` | parser/tokenizer | `Token`, `Rational`, `ExpressionStudentErrorCode`, `Lexer.Mode` | `StepNormalizer`; тесты `LexerTest`/`ParserTest` | internal core |
| `.../math/Parser.java` | parser | `Token`, AST-классы, `ExpressionStudentErrorCode`, `Lexer.Mode` | `StepNormalizer`; тесты `ParserTest`/`ParserExtendedTest` | internal core |
| `.../math/AstNode.java` | AST contract | `NodeType` (метод `getType`) | Все AST-классы, `Parser`, `Evaluator`, `StepNormalizer`, `TransitionMatcher` | internal core |
| `.../math/NumberNode.java` | AST leaf | `AstNode`, `BigInteger` | `Parser`, `Evaluator`, `TransitionMatcher`, tests | internal core |
| `.../math/UnaryNode.java` | AST leaf | `AstNode`, `UnaryOperator` | `Parser`, `Evaluator`, `TransitionMatcher` | internal core |
| `.../math/BinaryNode.java` | AST leaf | `AstNode`, `BinaryOperator` | `Parser`, `Evaluator`, `TransitionMatcher` | internal core |
| `.../math/ChainNode.java` | AST leaf/chain | `AstNode`, `ChainOperator`, `java.util.List` | `Parser`, `Evaluator`, `TransitionMatcher` | internal core |
| `.../math/ParenthesesNode.java` | AST leaf | `AstNode` | `Parser`, `Evaluator`, `TransitionMatcher` | internal core |
| `.../math/FracNode.java` | AST leaf | `AstNode` | `Parser`, `Evaluator`, `TransitionMatcher` | internal core |
| `.../math/PowerNode.java` | AST leaf | `AstNode` | `Parser`, `Evaluator` | internal core |
| `.../math/RootNode.java` | AST leaf | `AstNode`, `BigInteger` | `Parser`, `Evaluator` | internal core |
| `.../math/PercentNode.java` | AST leaf | `AstNode` | `Parser`, `Evaluator` | internal core |
| `.../math/AbsNode.java` | AST leaf | `AstNode` | `Parser`, `Evaluator` | internal core |
| `.../math/NodeType.java` | AST discriminator | нет | `AstNode.getType()`, `Evaluator`, parser, AST-классы | internal core |
| `.../math/BinaryOperator.java`, `.../math/ChainOperator.java`, `.../math/UnaryOperator.java` | AST operators | `BinaryOperator` и `UnaryOperator` — enum; `ChainOperator` — record | `BinaryNode`, `UnaryNode`, `ChainNode`, `Parser`, `Evaluator`, `TransitionMatcher` | internal core |
| `.../math/Token.java` | lexer token | `Token.Type` | `Lexer`, `Parser`, `StepNormalizer` (через lexer/parser) | internal core |
| `.../math/ParseResult.java` | parse-result helper | `AstNode`, `Parser.ParserException` | Прямых production-вызовов не найдено; класс-обёртка, использования только в собственном файле | internal core |
| `.../math/EvaluationException.java` | evaluator error | `EvaluationErrorCode` | `Evaluator`, `StepNormalizer`, `ParserExtendedTest`, `EvaluatorTest` | internal core |
| `.../math/EvaluationErrorCode.java` | evaluation enum | нет | `Evaluator`, `StepNormalizer`, `ParsedStep`, `EquivalenceEngine`, `TransitionDiagnostic`, `ExpressionValidatorImpl` | internal core |
| `.../expression/ResourceGuard.java` | guard / cost limits | `BigInteger` | `Rational`, `Evaluator`, `StepNormalizer`, `EquivalenceEngine`, `TransitionValidator`, `ExpressionValidatorImpl`; тесты `ResourceGuardCostTest` | internal |
| `.../expression/ExpressionStudentErrorCode.java` | public error-code enum | нет | `Lexer`, `Parser`, `StepNormalizer`, `ParsedStep`, `ExpressionValidatorImpl`, `TransitionDiagnostic`, `ExpressionQuestionAnswerService` | internal module API |
| `.../expression/ExpressionContractErrorCode.java` | contract error-code enum | нет | `InputContractValidator`, `ExpressionValidatorImpl`, EXPRESSION services, `ExpressionContractException`, `ExpressionRequestException` | internal module API |
| `.../expression/ExpressionPublicErrorCode.java` | mapping to public API code | `ExpressionStudentErrorCode` (по смыслу) | `ExpressionQuestionAnswerService`, frontend-facing `InputAnswerResult.publicErrorCode` | API-adjacent/internal |
| `.../expression/ExpressionValidationStatus.java` | status enum | нет | `ExpressionValidationResult`, `ExpressionValidatorImpl`, `ExpressionQuestionAnswerService`, `SnapshotQuestionAttemptService` | internal module API |
| `.../expression/ExpressionValidationRequest.java` | internal request DTO | Jackson `@JsonInclude`; `String correctAnswer`, `String studentAnswer` | `InputContractValidator`, `ExpressionValidator`, `ExpressionValidatorImpl`, `ExpressionQuestionAnswerService`, `SnapshotQuestionAttemptService` | internal API |
| `.../expression/ExpressionValidationResult.java` | internal response DTO | `ExpressionValidationStatus`, error enums, Jackson, `Objects`, `Optional` | `ExpressionValidator`, `ExpressionValidatorImpl`, EXPRESSION services | internal API |
| `.../expression/ExpressionValidator.java` | validator interface | `ExpressionValidationRequest`, `ExpressionValidationResult` | `ExpressionValidatorImpl`, `ExpressionQuestionAnswerService`, `SnapshotQuestionAttemptService` | internal module API |
| `.../expression/ExpressionValidatorImpl.java` | application validator/orchestrator | `InputContractValidator`, `StepNormalizer`, `EquivalenceEngine`, `ParsedStep`, `ResourceGuard`, expression request/result/status/error codes, `ExpressionTechnicalFailureException` | Spring injection into `ExpressionQuestionAnswerService` и `SnapshotQuestionAttemptService`; тест `ExpressionValidatorImplTest` | internal |
| `.../expression/InputContractValidator.java` | input contract/normalization validator | `ExpressionValidationRequest`, `ExpressionValidationResult`, `ExpressionContractErrorCode`, `ExpressionStudentErrorCode`, `BigInteger`, `Set` | `ExpressionValidatorImpl`; тест `InputContractValidatorTest` | internal |
| `.../verification/StepNormalizer.java` | normalizer (student — `Lexer.Mode.L_EXT`; correct/problem — `L_V1`) | `Lexer`, `Parser`, `Evaluator`, `ParsedStep`, `ResourceGuard`, `ExpressionStudentErrorCode`, math AST/errors/`Rational`, `VerificationInputErrorCode`, `VerificationInputRole` | `ExpressionValidatorImpl`; тесты verification/validation | internal |
| `.../verification/EquivalenceEngine.java` | equivalence checker | `ParsedStep`, `Rational`, `ResourceGuard`, `EvaluationErrorCode`, `BigInteger` | `ExpressionValidatorImpl`, `TransitionValidator`; тесты | internal |
| `.../verification/TransitionMatcher.java` | structural transition matcher | `ParsedStep`, `TransitionRule`, `RuleMetadata`, `RuleSupportStatus`, `TransformationRuleRegistry`, AST classes (`AstNode`, `BinaryNode`, `ChainNode`, `FracNode`, `NumberNode`, `ParenthesesNode`, `UnaryNode`, operators), `BigInteger` | `TransitionValidator`; тест `TransitionMatcherTest`; production-вызовов вне тестов/TransitionValidator не найдено | internal |
| `TransitionMatcher.Rational` (nested, `TransitionMatcher.java:201`) | shadow rational for matching | `BigInteger` | Только `TransitionMatcher` (private nested) | shadow |
| `.../verification/TransitionValidator.java` | transition validation coordinator | `ResourceGuard`, `ParsedStep`, `StepTransition`, `TransitionRule`, `RuleMetadata`, `RuleSupportStatus`, `TransformationRuleRegistry`, `TransitionMatcher`, `EquivalenceEngine` | Только тесты `TransitionValidatorTest`; production-вызовов не найдено | internal |
| `.../verification/model/ParsedStep.java` | normalized expression model | `AstNode`, `Rational`, `Lexer.Mode`, `ExpressionStudentErrorCode`, `VerificationInputErrorCode`, `VerificationInputRole`, `EvaluationErrorCode` | `StepNormalizer`, `EquivalenceEngine`, `TransitionMatcher`, `TransitionValidator`, `TransitionDiagnostic`, `StepTransition` | internal model |
| `.../verification/model/StepTransition.java` | transition result model | `ParsedStep`, `TransitionResult`, `TransitionRule`, `TransitionDiagnostic`, `EquivalenceEngine.EquivalenceResult` | `TransitionValidator`; тесты; REST-контроллеров/response DTO с этим типом не найдено | internal model |
| `.../verification/model/TransitionRule.java` | rule catalog enum | нет | `TransformationRuleRegistry`, `TransitionMatcher`, `TransitionValidator`, `TransitionDiagnostic`, `StepTransition`, `RuleMetadata` | internal model API |
| `.../verification/model/TransitionResult.java` | transition status enum | `EquivalenceEngine` (Javadoc/семантика) | `StepTransition`, `TransitionDiagnosticCode`, tests | internal model |
| `.../verification/model/TransitionDiagnostic.java` | diagnostic model | `TransitionDiagnosticCode`, `TransitionRule`, `EvaluationErrorCode`, `ExpressionStudentErrorCode`, `VerificationInputErrorCode`, `RuleSupportStatus` | `StepTransition`, `TransitionValidator`; tests | internal model |
| `.../verification/model/TransitionDiagnosticCode.java` | diagnostic-code enum | `TransitionResult`, `Set` | `TransitionDiagnostic`, `TransitionValidator`, tests | internal model |
| `.../verification/model/VerificationInputErrorCode.java` | input error enum | нет | `ParsedStep`, `StepNormalizer`, `TransitionDiagnostic` | internal model |
| `.../verification/model/VerificationInputRole.java` | input role/mode enum | `Lexer.Mode` (compatibility) | `ParsedStep`, `StepNormalizer` | internal model |
| `.../verification/rule/RuleMetadata.java` | rule metadata | `TransitionRule`, `RuleSupportStatus` (по смыслу), collections | `TransformationRuleRegistry`, `TransitionMatcher`, `TransitionValidator` | internal |
| `.../verification/rule/RuleSupportStatus.java` | rule status enum | нет | `RuleMetadata`, `TransformationRuleRegistry`, `TransitionMatcher`, `TransitionValidator` | internal |
| `.../verification/rule/TransformationRuleRegistry.java` | rule registry | `TransitionRule`, `RuleMetadata`, `RuleSupportStatus`, collections | `TransitionMatcher`, `TransitionValidator`; Spring bean | internal |
| `.../assessment/application/service/ExpressionQuestionAnswerService.java` | application service for EXPRESSION answers | `ExpressionValidator`, `ExpressionValidationRequest/Result/Status`, `ExpressionContractErrorCode`, expression exceptions, domain `Question*`/`TaskEntity`, repositories, `AnswerFeedbackModePolicy`, `StudentAssignmentCompletionService` | `QuestionAnswerController`; тест `ExpressionQuestionAnswerServiceTest` | internal service |
| `.../assessment/controller/QuestionAnswerController.java` | REST API for student question/answer | `ExpressionQuestionAnswerService`, `InputQuestionAnswerService`, `SimpleValueQuestionAnswerService`, `QuestionAuthorizationService`, repositories, DTO | Frontend `studentQuestionsApi`; тест `QuestionAnswerControllerTest` | API |
| `.../assessment/controller/QuestionBankController.java` | REST authoring API for questions | `QuestionBankService`, `CreateQuestionRequest`, `UpdateQuestionRequest`, `QuestionResponse` | Frontend/authoring clients | API |
| `.../assessment/application/dto/SubmitInputAnswerRequest.java` | REST request DTO | `UUID`, `Map<String,String>` | `QuestionAnswerController`, `ExpressionQuestionAnswerService` (answers), other answer services | API |
| `.../assessment/application/dto/InputAnswerResult.java` | REST response DTO | status enums, `UUID`, `Map` | `QuestionAnswerController` response, `StudentAnswerResult` frontend mapping | API |
| `.../assessment/application/dto/StudentSimpleValueQuestionResponse.java` | safe student question DTO | `QuestionType`, `AnswerFeedbackMode` | `QuestionAnswerController.getStudentQuestion`; explicitly no correct answer | API |
| `.../assessment/application/dto/CreateQuestionRequest.java`; `UpdateQuestionRequest.java` | authoring request DTOs | `QuestionType`, domain/DTO, `String correctAnswer` | `QuestionBankController`, `ActivityController` (create route), `QuestionCommandService` | API |
| `.../assessment/application/dto/QuestionVersionResponse.java`; `QuestionOptionResponse.java` | authoring/view DTOs | domain types; `QuestionOptionResponse` содержит `text` и `correct` boolean; отдельного поля `correctAnswer` в `QuestionVersionResponse` нет | `QuestionBankService`/authoring response; `QuestionVersionResponse` содержит `List<QuestionOptionResponse>` | API |
| `.../question/dto/QuestionAdminResponse.java`; `.../question/dto/SubmitAnswerResponse.java` | legacy authoring/answer DTOs | `correctAnswer` as `String` | `AdminQuestionController`, legacy `QuestionController` | API |
| `.../education/application/service/snapshot/SnapshotAttemptRequest.java` | REST request DTO | `exerciseReferenceId`, `questionSnapshotId`, `Map<String,String> answers`, `List<String> steps`, `idempotencyKey`; `@AssertTrue` requires `steps == null` | `SnapshotQuestionAttemptController`, `SnapshotQuestionAttemptService`; contract test | API |
| `.../education/application/service/snapshot/SnapshotAttemptResult.java` | REST response DTO | IDs, correctness/points/XP/time; steps отсутствуют | `SnapshotQuestionAttemptController`; frontend `SnapshotAttemptResult` | API |
| `.../education/application/service/snapshot/SnapshotQuestionAttemptService.java` | application service for snapshot attempts | `ExpressionValidator`, `ExpressionValidationRequest/Result/Status`, snapshot reader, repositories, `XpService`, `InputAnswerValidator`, Jackson | `SnapshotQuestionAttemptController`; tests | internal service |
| `.../education/controller/SnapshotQuestionAttemptController.java` | REST API for snapshot attempts | `SnapshotQuestionAttemptService`, request/result DTO | Frontend `studentSnapshotAnswerApi` | API |
| `.../assessment/application/exception/ExpressionContractException.java` | contract exception | `ExpressionContractErrorCode`, `BaseException`, `Set` | `ExpressionValidatorImpl`/services, `GlobalExceptionHandler` | internal |
| `.../assessment/application/exception/ExpressionRequestException.java` | request exception | `ExpressionContractErrorCode`, `BaseException` | `ExpressionQuestionAnswerService` (missing student answer), `GlobalExceptionHandler` | internal |
| `.../assessment/application/exception/ExpressionTechnicalFailureException.java` | technical failure exception | `BusinessException` | `ExpressionValidatorImpl`/services, `GlobalExceptionHandler`/service handling | internal |
| `.../assessment/application/validation/QuestionContentValidator.java` | authoring content validation | `InputContentValidator`, `SentenceBuilderContentValidator`, request/domain types, `BusinessException` | `QuestionCommandService` (assessment authoring), tests | internal |
| `.../assessment/application/validation/input/InputAnswerValidator.java`; `TextAnswerValidator`, `NumberAnswerValidator`, `DecimalAnswerValidator` | text/number answer validators | `InputDefinition`, `InputType`, `BigDecimal`, string normalization | `InputQuestionAnswerService`, `SimpleValueQuestionAnswerService`, `SnapshotQuestionAttemptService` (non-EXPRESSION branches) | internal |
| `.../assessment/application/validation/InputContentValidator.java` | authoring INPUT content/numeric format validation | DTO input types, `BigDecimal`, patterns, `BusinessException` | `QuestionContentValidator`, tests | internal |
| `.../question/service/ExactQuestionAnswerChecker.java` | legacy exact string answer checker | `String` only | `QuestionService`, `AbstractQuestionFlowProcessor`, `LearningQuestionFlowProcessor`, onboarding flow | internal legacy |
| `.../question/service/QuestionService.java` | legacy question answer service | `ExactQuestionAnswerChecker`, flow processors, repos, gamification | `QuestionController` legacy `/answer` | internal legacy |
| `.../question/controller/QuestionController.java` | legacy REST API | `QuestionService`, `SubmitAnswerRequest/Response`, security | Frontend/legacy clients | API |
| `.../common/exception/GlobalExceptionHandler.java` | HTTP exception mapping | expression exceptions, base/business exceptions, validation exceptions | Spring MVC error path for controllers | API-adjacent/internal |

## 4. Точки интеграции Backend ↔ Frontend

### 4.1. REST-контроллеры, принимающие математические выражения / ответы

| Контроллер и endpoint | Что принимает | DTO запроса | Ответ | Роль в математическом пути |
|---|---|---|---|---|
| `assessment/controller/QuestionAnswerController`, `POST /api/v1/questions/{questionVersionId}/answer` | `answers` с ключом `answer` для EXPRESSION | `SubmitInputAnswerRequest` (`questionVersionId`, `answers: Map<String,String>`) | `InputAnswerResult` (`evaluationStatus`, `inputStatuses`, `correct`, `earnedPoints`, `explanation`, `publicErrorCode`; шагов нет) | Основной production-путь EXPRESSION: контроллер выбирает `ExpressionQuestionAnswerService` по `QuestionType.EXPRESSION`; сервис создаёт `ExpressionValidationRequest(correctAnswer, studentAnswer)` и вызывает `ExpressionValidator` |
| `assessment/controller/QuestionAnswerController`, `GET /api/v1/questions/{questionId}/student` | Нет выражения на входе; выдаёт student-safe вопрос | — | `StudentSimpleValueQuestionResponse` (без `correctAnswer`) | Получение версии вопроса для последующего ответа; math-вычисление здесь не выполняется |
| `education/controller/SnapshotQuestionAttemptController`, `POST /api/v1/student/exercise-references/{exerciseReferenceId}/questions/{questionSnapshotId}/attempts` | `answers` и опциональный `steps` | `SnapshotAttemptRequest` (`exerciseReferenceId`, `questionSnapshotId`, `answers`, `steps: List<String>`, `idempotencyKey`) | `SnapshotAttemptResult` (correct/points/XP/time; шагов нет) | Snapshot-путь: `SnapshotQuestionAttemptService` для EXPRESSION создаёт `ExpressionValidationRequest` и вызывает `ExpressionValidator`; `steps` не должен быть передан (`@AssertTrue isStepSequenceAbsent()`; пустой список тоже отклоняется) |
| `question/controller/QuestionController`, `POST /api/v1/questions/answer` | `answer` как строка | `SubmitAnswerRequest` (`questionId`, `answer`) | `SubmitAnswerResponse` (`correct`, `earnedPoints`, `totalXp`, `correctAnswer`) | Legacy/альтернативный путь проверки ответа: `QuestionService` → `ExactQuestionAnswerChecker` (trim + lowercase + string equality), не вызывает `Evaluator`/`TransitionMatcher`. Не является expression-вычислителем, но является вторым answer-checking путём |
| `assessment/controller/QuestionBankController`, `POST /api/v1/questions` и `PUT /api/v1/questions/{questionId}/versions/{versionId}` | Authoring `correctAnswer` | `CreateQuestionRequest` / `UpdateQuestionRequest` (`String correctAnswer`, `@Size(max=500)`) | `QuestionResponse`/`QuestionVersionResponse`; `QuestionVersionResponse` содержит `QuestionOptionResponse` с `correct` boolean | Authoring-путь: `QuestionCommandService`/`QuestionContentValidator` проверяют только наличие/структурную сочетаемость `correctAnswer`; вызова математического Parser/Evaluator при создании не найдено |
| `education/controller/ActivityController`, `POST /api/v1/lessons/{lessonId}/activities/{id}/questions` | Authoring `correctAnswer` в `CreateQuestionRequest` | `CreateQuestionRequest` | `QuestionResponse` | Тот же authoring DTO; математическая проверка не найдена |
| `question/controller/AdminQuestionController`, `POST /api/admin/questions`, `PUT /api/admin/questions/{id}` | Legacy authoring `correctAnswer` | `question.dto.CreateQuestionRequest`/`UpdateQuestionRequest` | `QuestionAdminResponse` с `String correctAnswer` | Legacy authoring/API; math-engine не вызывает |

### 4.2. DTO, в которых фигурируют выражения, ответы, шаги, `correctAnswer`

- `ExpressionValidationRequest` — внутренний DTO прикладного слоя: `correctAnswer: String`, `studentAnswer: String`; не принимается напрямую REST-контроллером, создаётся в EXPRESSION-сервисах.
- `ExpressionValidationResult` — внутренний DTO: `ExpressionValidationStatus`, `ExpressionStudentErrorCode`, `ExpressionContractErrorCode`, `diagnosticInfo`; контроллерам не отдаётся напрямую.
- `SubmitInputAnswerRequest` — REST-запрос: `Map<String,String> answers`; отдельного поля `correctAnswer` нет; `correctAnswer` берётся сервисом из `TaskEntity`/`QuestionOptionEntity`.
- `InputAnswerResult` — REST-ответ: статусы, `correct`, `earnedPoints`, `explanation`, `publicErrorCode`; полей `before`/`after`/`rule`/`steps` нет.
- `SnapshotAttemptRequest` — REST-запрос: `Map<String,String> answers`, `List<String> steps`, `idempotencyKey`; `steps` описаны как упорядоченная последовательность строковых выражений, но фактически отклоняются.
- `SnapshotAttemptResult` — REST-ответ: `correct`, `earnedPoints`, `maxPoints`, `xpAwarded`, `xpGainResult`, `answeredAt`; шагов нет.
- `CreateQuestionRequest`/`UpdateQuestionRequest` (assessment и legacy) — authoring: `String correctAnswer`; `StudentSimpleValueQuestionResponse` специально не содержит correct answer; `QuestionAdminResponse` и `SubmitAnswerResponse` содержат `String correctAnswer`.
- `QuestionVersionResponse`/`QuestionOptionResponse` — authoring/view: варианты содержат `text` и boolean `correct`; для EXPRESSION правильный ответ хранится как текст опции, отдельного математического DTO нет.
- `ExerciseSnapshotV1.OptionSnapshot`/`ExerciseSnapshotV2.OptionSnapshot` — snapshot-модели: EXPRESSION-сервис берёт `text()` единственной опции с `isCorrect = true` как `correctAnswer`; это источник строки для `ExpressionValidationRequest`, а не отдельный expression DTO.

### 4.3. Места, где Backend отдаёт структурированные шаги

- Не найдено. В `backend/src/main/java` нет DTO с `CalculationStep`, `before`, `after`, `ruleId`, `stepType`, `isIntermediate`; `ParsedStep`, `StepTransition`, `TransitionMatcher.MatchResult` не встречаются в контроллерах или response-DTO.
- `SnapshotAttemptRequest.steps` — это только входной `List<String>` и только в request; в `SnapshotAttemptResult` его нет. Значит, Backend не отдаёт и не принимает обработанную структурированную последовательность шагов.
- `TransitionValidator`/`StepTransition` не имеют production-вызова, поэтому verification-модель шагов сейчас не подключена к публичному API.
- Со стороны Frontend:
  - `frontend/src/shared/api/endpoints.ts` содержит `assessment.submitAnswer` (`/api/v1/questions/{questionVersionId}/answer`) и `assessment.studentSnapshotAttempt` (`/api/v1/student/exercise-references/.../attempts`).
  - `frontend/src/features/student/api/student-questions.api.ts` отправляет `{ questionVersionId, answers }` и ожидает `StudentAnswerResult` без шагов.
  - `frontend/src/features/student/api/student-snapshot-answer.api.ts` отправляет `{ exerciseReferenceId, questionSnapshotId, answers, idempotencyKey }`; в frontend-типе `SnapshotAttemptRequest` поле `steps` отсутствует, хотя backend-DTO его содержит.
  - Структурированные `CalculationStep` Frontend math-engine не передаются на Backend; JSON-контракта для них не найдено.

## 5. Проверка дублей

| Роль/вопрос | Факт | Оценка |
|---|---|---|
| Второй expression-Evaluator | В `src/main/java` найден только `assessment/.../math/Evaluator.java`; `SentenceBuilderAnswerEvaluator` работает со sentence tokens, `LessonReadinessEvaluator` — с readiness booleans | Полного второго математического Evaluator не найдено |
| Второй expression-Parser | Найден только `assessment/.../math/Parser.java`; `EmailIdentifierParser`/`UsernameIdentifierParser` — identity-парсеры, к математике отношения не имеют | Второго математического Parser не найдено |
| Вторая Rational-реализация | Основной `math.Rational`; private nested `TransitionMatcher.Rational`; в `InputContractValidator` используется `BigInteger.gcd` для проверки canonical whitelist; `NumberAnswerValidator`/`DecimalAnswerValidator`/`InputContentValidator` используют `BigDecimal` для NUMBER/DECIMAL полей | `TransitionMatcher.Rational` — shadow-реализация; `BigInteger.gcd`/`BigDecimal` — параллельные числовые проверки, но не полная Rational-реализация |
| Второй Step Engine | Backend `StepNormalizer` только нормализует один вход; `TransitionMatcher`/`TransitionValidator` только проверяют пару; builder последовательности не найден. `SnapshotQuestionAttemptService` не обрабатывает `steps` | Второго Step Engine/последовательности не найдено |
| Альтернативный путь вычисления выражений | Legacy `QuestionController /api/v1/questions/answer` использует `ExactQuestionAnswerChecker` (trim + lowercase + string equality), не `Evaluator`. `SimpleValueQuestionAnswerService`/`InputQuestionAnswerService` используют `TextAnswerValidator`/`NumberAnswerValidator`/`DecimalAnswerValidator`, а не math-engine | Это альтернативные answer-checking пути, но не второй expression-вычислитель |
| Authoring-проверка `correctAnswer` | `QuestionContentValidator` для EXPRESSION проверяет только наличие непустого `String correctAnswer`; вызова `Parser`/`Evaluator`/`InputContractValidator` при создании вопроса не найдено | Математическая валидация authoring-ответа отсутствует; окончательная проверка формата происходит на answer-пути |
| Неиспользуемые/резервные файлы | `backend/Evaluator.before-zero-order.java` и `.../SnapshotQuestionAttemptService.java.backup` находятся вне `src/main/java`, не компилируются в runtime | Это backup/артефакты, не вторая runtime-реализация; требуется отдельное решение об их судьбе |

Дополнительно: `ParseResult` в math-пакете не имеет production-вызовов по grep; это вспомогательная обёртка, не второй Parser. `TransitionMatcher` содержит локальные `multiply/divide/negate/reduce/valueEquals`, поэтому его нельзя считать только «чистым структурным» матчером без оговорки о локальной арифметике.

## 6. Guard и лимиты по модулям

### 6.1. Кто создаёт и передаёт guard

| Модуль/класс | Создаёт guard | Передаёт guard | Работает без guard |
|---|---:|---:|---:|
| `StepNormalizer` | Да: `new ResourceGuard()` на каждый `normalize` | Да, в `Evaluator.evaluate(ast, guard)` | Нет в production-методах нормализации |
| `ExpressionValidatorImpl` | Да: отдельный `comparisonGuard` | Да, в `EquivalenceEngine.check(referenceStep, studentStep, comparisonGuard)` | Нет для сравнения; нормализация имеет свои guard внутри `StepNormalizer` |
| `Evaluator` | Нет | Принимает guard в основном overload | Есть backward-compatible `evaluate(AstNode)` с `null`; production-путь `StepNormalizer` использует guarded overload |
| `Rational` | Нет | Принимает optional `ResourceGuard` в арифметических методах | Да: `null` guard означает отсутствие budget enforcement |
| `EquivalenceEngine` | Нет | Требует non-null guard от caller; использует его для cross-multiplication cost | Нет: `Objects.requireNonNull(guard)` |
| `TransitionValidator` | Нет | Принимает guard от caller и передаёт в `EquivalenceEngine` | Нет по контракту; однако production-вызовов не найдено, только тесты передают `new ResourceGuard()` |
| `TransitionMatcher` | Нет | Guard не принимает и не передаёт | Да: локальная арифметика/сравнение без guard; upstream-лимиты `StepNormalizer` действуют только если matcher вызван после нормализации |
| `InputContractValidator` | Нет | Guard не использует | Да; ограничения только длина строк 500/1000 и canonical whitelist через строки/`BigInteger.gcd` |
| `Lexer` / `Parser` | Нет | Guard не принимает | Да; собственные лимиты: длина входа 1000, глубина AST 64 |
| `ExpressionQuestionAnswerService` / `SnapshotQuestionAttemptService` | Нет | Делегируют в `ExpressionValidator`; guard не создают | Да на своём уровне; math-бюджет создаётся ниже |
| `ExactQuestionAnswerChecker`, `TextAnswerValidator`, `NumberAnswerValidator`, `DecimalAnswerValidator`, `InputContentValidator` | Нет | Guard не передают | Да; это не math-engine-путь |
| `QuestionContentValidator` (authoring) | Нет | Guard не передаёт | Да; математический evaluator не вызывается |

### 6.2. Фактические лимиты

- `ResourceGuard.MAX_AST_BUDGET = 5_250_000_000L` cost units.
- `ResourceGuard.MAX_RESULT_BITS = 4096`.
- `ResourceGuard.MAX_TEMP_BITS = 8193`.
- `ResourceGuard.MAX_EXPONENT = 4096`.
- `ResourceGuard.MIN_ROOT_INDEX = 2`, `MAX_ROOT_INDEX = 100`.
- `Lexer.MAX_INPUT_LENGTH = 1000`.
- `Parser.MAX_AST_DEPTH = 64`.
- `InputContractValidator`: `MAX_CORRECT_ANSWER_LENGTH = 500`, `MAX_STUDENT_ANSWER_LENGTH = 1000`.
- `ExpressionValidatorImpl` использует три независимых бюджета: два guard внутри двух вызовов `StepNormalizer` и один `comparisonGuard` для `EquivalenceEngine`; единого общего бюджета на весь pipeline не найдено.
- `TransitionMatcher` не создаёт собственный budget guard; `TransitionValidator` требует guard, но вне тестов не вызывается. Это означает, что фактический production-бюджет проверки перехода через `TransitionValidator` сейчас не наблюдается.
- `Evaluator.evaluate(AstNode)` без guard оставлен для обратной совместимости; production-вызов идёт только через `StepNormalizer` с guard. Прямой вызов `Rational` без guard технически возможен, но в production-пути math-engine не найден.

## 7. Конфигурация и wiring

### 7.1. Spring-компоненты

- `@Component`: `InputContractValidator`, `ExpressionValidatorImpl`, `StepNormalizer`, `TransitionMatcher`, `TransitionValidator`, `EquivalenceEngine`, `TransformationRuleRegistry`.
- `@Service`: `ExpressionQuestionAnswerService`, `SnapshotQuestionAttemptService`, legacy `QuestionService`, `ExactQuestionAnswerChecker` (`@Service`).
- Math-ядро (`Rational`, `Evaluator`, `Lexer`, `Parser`, AST-классы) — обычные final/static классы без Spring-аннотаций; они создаются/вызываются вручную, не являются beans.
- `ResourceGuard` не Spring-bean; создаётся в `StepNormalizer` и `ExpressionValidatorImpl`.
- `ExpressionValidatorImpl` внедряет `InputContractValidator`, `StepNormalizer`, `EquivalenceEngine` через конструктор.
- `TransitionValidator` внедряет `TransitionMatcher`, `TransformationRuleRegistry`, `EquivalenceEngine`.
- `SnapshotQuestionAttemptService` внедряет `ExpressionValidator`, `List<InputAnswerValidator>`, snapshot reader, repositories, `XpService`, `CurrentUserProvider`, `ObjectMapper`.
- `ExpressionQuestionAnswerService` внедряет `ExpressionValidator` и доменные/прикладные зависимости.

### 7.2. Feature-флаги

- `backend/src/main/resources/config/features.yml` содержит только комментарий «Reserved for future feature toggle / feature flag configuration» и не содержит math/expression/verification-флагов.
- Пакет `ru.ildar.schoolpoint.feature` — общий каталог платформенных feature-кодов и navigation features; в `assessment`/`education` math-код не использует `FeatureCode`/`FeatureRegistry`.
- Ветвлений по feature-флагу в `ExpressionValidatorImpl`, `StepNormalizer`, `TransitionMatcher`, `TransitionValidator`, `Evaluator` не найдено.
- Вывод: feature-флагов, влияющих на математический путь, не найдено.

### 7.3. Профили

- В `assessment` и `education` не найдено `@Profile`; поведение math/verification не зависит от Spring-профиля.
- `application-local.yml`, `application-dev.yml`, `application-stage.yml`, `application-prod.yml`, `application-sql.yml`, `application-debug.yml` не содержат настроек `expression`, `verification`, `math`, `guard`/`budget`.
- `backend/src/test/resources/application-test.properties` меняет только БД/H2 и mail; math-настройки не переопределяет. Отдельного test-профиля Evaluator/verification не найдено.
- Профили не меняют `ResourceGuard`-лимиты, алгоритм Evaluator или набор правил TransitionMatcher.

### 7.4. Security/wiring

- `QuestionAnswerController` и `SnapshotQuestionAttemptController` защищены `@PreAuthorize` с authority `QUESTION_ANSWER`.
- `QuestionBankController` authoring-операции защищены `QUESTION_CREATE`/`QUESTION_EDIT`/`QUESTION_PUBLISH` и т.п.; math-engine здесь не вызывается.
- `QuestionController` legacy `/api/v1/questions/answer` также защищён `QUESTION_ANSWER`, но использует другой answer-checking путь.
- Иных Spring-конфигураций, явно регистрирующих math-модули, не найдено.

## 8. Открытые вопросы / требует решения

1. **Активность verification-слоя.** `TransitionMatcher`/`TransitionValidator`/`StepTransition` являются Spring-компонентами/моделями, но production-вызовов вне тестов не найдено. Требуется решение: считать ли этот слой подготовленным, но ещё не подключённым к публичной проверке, или ожидать его вызов из конкретного сценария.
2. **Статус legacy `/api/v1/questions/answer`.** Этот endpoint использует `ExactQuestionAnswerChecker` (строковое сравнение после trim/lowercase) и возвращает `correctAnswer` в `SubmitAnswerResponse`; он существует параллельно с expression-путём. Требуется решение о его дальнейшем статусе и границах применения.
3. **Authoring-валидация `correctAnswer` для EXPRESSION.** `QuestionContentValidator` проверяет только наличие непустого `String correctAnswer`; математический Parser/Evaluator/`InputContractValidator` в authoring-пути не вызывается. Требуется решение, является ли это осознанным разделением ответственности.
4. **Неактивное поле `SnapshotAttemptRequest.steps`.** Оно описано как последовательность строковых выражений, но отклоняется валидацией; `SnapshotAttemptResult` его не возвращает. Требуется решение о статусе поля и связанного с ним API.
5. **Единый guard/budget на pipeline.** `ExpressionValidatorImpl` использует три независимых `ResourceGuard`: два внутри `StepNormalizer` и один для `EquivalenceEngine`. Требуется решение, является ли такая раздельная бюджетировка целевой.
6. **Guard в `TransitionMatcher`.** Matcher выполняет локальные rational-операции и не принимает `ResourceGuard`; `TransitionValidator` требует guard от caller, но production-вызовов нет. Требуется решение о границах лимитов для structural matching.
7. **Статус `TransitionMatcher.Rational`.** Это private nested shadow-реализация с собственными `gcd/reduce/valueEquals`; требуется решение, остаётся ли она внутренней деталью matcher или её поведение должно быть формально включено в контракт verification.
8. **Параллельные числовые проверки.** `NumberAnswerValidator`, `DecimalAnswerValidator` и `InputContentValidator` используют `BigDecimal` для NUMBER/DECIMAL, а `InputContractValidator` — `BigInteger.gcd`; требуется решение, входят ли эти проверки в будущий общий числовой контракт или остаются отдельными для INPUT/NUMBER.
9. **Публичность `correctAnswer` в legacy DTO.** `SubmitAnswerResponse` и `QuestionAdminResponse` содержат `correctAnswer` строкой; student-safe `StudentSimpleValueQuestionResponse` — нет. Требуется решение о допустимости/условиях выдачи `correctAnswer` через legacy API.
10. **Резервные файлы.** В корне backend найдены `Evaluator.before-zero-order.java` и `SnapshotQuestionAttemptService.java.backup`; они не входят в `src/main/java`. Требуется решение, считать ли их историческими артефактами или они должны быть исключены из репозитория/аудита.
