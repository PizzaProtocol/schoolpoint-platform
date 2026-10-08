package ru.ildar.schoolpoint.question.enums;

/**
 * Legacy enum для пакета {@code ru.ildar.schoolpoint.question}.
 *
 * <p><b>DEPRECATED:</b> Единственный источник истины (SSOT) — {@link ru.ildar.schoolpoint.assessment.domain.QuestionType}.
 * Этот enum сохранён только для обратной совместимости и будет удалён.
 * Все новые типы ({@code INPUT}, {@code FILL_GAPS}) существуют только в assessment-домене.
 * Мигрируйте на {@code ru.ildar.schoolpoint.assessment.domain.QuestionType}.
 *
 * <p>Категории хранения (актуальная классификация — см. SSOT):
 * <ul>
 *   <li><b>Вариантивные (Choice-based):</b> SINGLE_CHOICE, MULTIPLE_CHOICE, TRUE_FALSE
 *       — {@code QuestionOptionEntity} ({@code options} с флагом {@code isCorrect}); {@code correctAnswer} и {@code contentJson} = null.</li>
 *   <li><b>Простые значения (Simple Value):</b> SHORT_TEXT, NUMBER, EXPRESSION, FILL_IN_BLANKS
 *       — поле {@code correctAnswer}; {@code options} и {@code contentJson} = null.</li>
 *   <li><b>Структурированный контент (Structured Content):</b> INPUT, FILL_GAPS, SENTENCE_BUILDER
 *       — JSON-колонка {@code content_json} (InputQuestionContent / SentenceBuilderContent);
 *       {@code options} пуст, {@code correctAnswer} = null; ответ инкапсулирован внутри контента.</li>
 * </ul>
 *
 * @deprecated Используйте {@link ru.ildar.schoolpoint.assessment.domain.QuestionType}
 */
@Deprecated(forRemoval = true, since = "2026-09")
public enum QuestionType {
    SINGLE_CHOICE,
    MULTIPLE_CHOICE,
    TRUE_FALSE,
    SHORT_TEXT,
    NUMBER,
    MATCHING,
    ORDERING,
    EXPRESSION,
    FILL_IN_BLANKS,
    INTERACTIVE_PDF,
    INTERACTIVE_IMAGE,
    SENTENCE_BUILDER
}
