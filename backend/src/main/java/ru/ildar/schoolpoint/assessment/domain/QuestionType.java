package ru.ildar.schoolpoint.assessment.domain;

/**
 * Типы вопросов — единственный источник истины (SSOT) для всей платформы SchoolPoint.
 *
 * <p>Классификация по способу хранения правильного ответа и контента (инвариант домена,
 * проверяется в {@link QuestionVersionEntity#validateBeforePublish()} и
 * {@link ru.ildar.schoolpoint.assessment.application.validation.QuestionContentValidator}):
 *
 * <ol>
 *   <li><b>Вариантивные типы (Choice-based):</b> {@code SINGLE_CHOICE}, {@code MULTIPLE_CHOICE}, {@code TRUE_FALSE}
 *       <ul>
 *         <li>Используют: {@code QuestionOptionEntity} — список {@code options} с флагом {@code isCorrect}.</li>
 *         <li>Инвариант: поля {@code correctAnswer} и {@code contentJson} должны быть {@code null} / пустыми.</li>
 *         <li>Валидация: SINGLE_CHOICE — ≥2 опции, ровно 1 correct; MULTIPLE_CHOICE — ≥2 опции, ≥1 correct;
 *             TRUE_FALSE — ровно 2 опции, ровно 1 correct.</li>
 *       </ul>
 *   </li>
 *   <li><b>Простые текстовые/числовые типы (Simple Value):</b> {@code SHORT_TEXT}, {@code NUMBER},
 *       {@code EXPRESSION}, {@code FILL_IN_BLANKS}
 *       <ul>
 *         <li>Используют: поле {@code correctAnswer} (скалярное строковое значение, для NUMBER — числовая строка).</li>
 *         <li>Инвариант: поля {@code options} (список пуст) и {@code contentJson} должны быть {@code null}.</li>
 *       </ul>
 *   </li>
 *   <li><b>Типы со структурированным контентом (Structured Content):</b> {@code INPUT}, {@code FILL_GAPS},
 *       {@code SENTENCE_BUILDER}
 *       <ul>
 *         <li>Используют: JSON-колонку {@code content_json} — сериализованный
 *             {@code InputQuestionContent} (INPUT/FILL_GAPS) или {@code SentenceBuilderContent} (SENTENCE_BUILDER).</li>
 *         <li>Инвариант: список {@code options} должен быть пуст, поле {@code correctAnswer} — {@code null}.</li>
 *         <li>Эталонный ответ и структура вопроса инкапсулированы внутри самого структурированного контента
 *             (evaluation contract). Валидация структуры — в {@code InputContentValidator} /
 *             {@code SentenceBuilderContentValidator} / {@code FillGapsDocumentValidator}.</li>
 *       </ul>
 *   </li>
 * </ol>
 *
 * <p>Специальные и зарезервированные типы:
 * <ul>
 *   <li>{@code INTERACTIVE_PDF} — контент хранится в {@code pdf_exercise_documents} / {@code pdf_exercise_fields},
 *       не использует ни {@code options}, ни {@code correctAnswer}, ни {@code contentJson}.</li>
 *   <li>{@code INTERACTIVE_IMAGE} — Phase 9: контент хранится в тех же таблицах
 *       ({@code source_type = 'IMAGE'}, размеры в {@code image_width}/{@code image_height}),
 *       не использует ни {@code options}, ни {@code correctAnswer}, ни {@code contentJson}.</li>
 *   <li>{@code MATCHING}, {@code ORDERING} — зарезервированы, публикация запрещена
 *       (бросается {@code IllegalStateException} / {@code BusinessException}).</li>
 * </ul>
 *
 * <p>Legacy enum {@code ru.ildar.schoolpoint.question.enums.QuestionType} помечен как
 * {@code @Deprecated(forRemoval=true)} — используйте только этот enum.
 *
 * @see QuestionVersionEntity
 * @see ru.ildar.schoolpoint.assessment.application.validation.QuestionContentValidator
 */
public enum QuestionType {
    SINGLE_CHOICE,
    MULTIPLE_CHOICE,
    TRUE_FALSE,
    SHORT_TEXT,
    NUMBER,
    INPUT,
    MATCHING,
    ORDERING,
    EXPRESSION,
    FILL_IN_BLANKS,
    FILL_GAPS,
    INTERACTIVE_PDF,
    INTERACTIVE_IMAGE,
    SENTENCE_BUILDER
}
