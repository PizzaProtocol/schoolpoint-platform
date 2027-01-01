package ru.ildar.schoolpoint.education.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionVersionResponse;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputContentElement;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputDefinition;
import ru.ildar.schoolpoint.assessment.application.dto.input.InputQuestionContent;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceBuilderContent;
import ru.ildar.schoolpoint.assessment.application.dto.sentence.SentenceToken;
import ru.ildar.schoolpoint.education.application.dto.export.ExportAudience;
import ru.ildar.schoolpoint.education.application.dto.export.ExportBlockChildResponse;
import ru.ildar.schoolpoint.education.application.dto.export.ExportInlineNodeResponse;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * Shared mapping of question content into the canonical export model.
 * <p>
 * One mechanism for both export entry points:
 * <ul>
 *   <li>{@link ExerciseExportService} — questions of an exported exercise;</li>
 *   <li>{@link LessonExportService} — the task text of a {@code QUESTION_REFERENCE}
 *       block embedded in a lesson.</li>
 * </ul>
 * The structured {@code content} document (TEXT / MATH / INPUT / YOUTUBE sequence) is the
 * source of truth for the placeholder question types: the INPUT elements become
 * {@code input} inline nodes, which the renderer prints as answer lines
 * ({@code .answer-blank}). YOUTUBE becomes a safe print placeholder node (no iframe).
 * For the TEACHER audience the inline node also carries the correct answer — it is
 * never present for STUDENT.
 */
public final class ExportContentMapper {

    /** Тип задания «Соберите предложение». */
    public static final String SENTENCE_BUILDER_TYPE = "SENTENCE_BUILDER";

    /** Разделитель слов в наборе слов (печатный «банк слов»). */
    private static final String WORD_SEPARATOR = " · ";

    /** Автосгенерированные названия вопросов («Вопрос 1») — не название задания. */
    private static final String AUTO_TITLE_PREFIX = "Вопрос";

    private ExportContentMapper() {
    }

    /**
     * Plain question text as a single paragraph.
     *
     * @param text the authored question text (may be null / blank)
     * @return the export children (empty list for blank text)
     */
    public static List<ExportBlockChildResponse> mapPlainText(String text) {
        if (text == null || text.isBlank()) {
            return List.of();
        }
        return List.of(ExportBlockChildResponse.paragraph(
                List.of(ExportInlineNodeResponse.text(text))));
    }

    /**
     * Structured question content (TEXT / MATH / INPUT) as export children.
     *
     * @param inputContent the structured content of the question version (may be null)
     * @param audience     the export audience — TEACHER additionally receives the
     *                     correct answers
     * @return the export children (empty list when there is no structured content)
     */
    public static List<ExportBlockChildResponse> mapInputContent(
            InputQuestionContent inputContent, ExportAudience audience) {
        if (inputContent == null || inputContent.content() == null
                || inputContent.content().isEmpty()) {
            return List.of();
        }

        List<ExportInlineNodeResponse> nodes = new ArrayList<>();
        for (InputContentElement el : inputContent.content()) {
            if ("TEXT".equals(el.type()) && el.value() != null) {
                nodes.add(ExportInlineNodeResponse.text(el.value()));
            } else if ("MATH".equals(el.type()) && el.value() != null) {
                nodes.add(ExportInlineNodeResponse.math(el.value()));
            } else if ("INPUT".equals(el.type()) && el.id() != null) {
                String expectedType = "TEXT";
                String correctAnswer = null;
                if (inputContent.inputs() != null) {
                    for (InputDefinition inp : inputContent.inputs()) {
                        if (inp.id().equals(el.id())) {
                            expectedType = inp.inputType().name();
                            if (audience == ExportAudience.TEACHER
                                    && inp.correctAnswers() != null
                                    && !inp.correctAnswers().isEmpty()) {
                                correctAnswer = String.join(", ", inp.correctAnswers());
                            }
                            break;
                        }
                    }
                }
                nodes.add(ExportInlineNodeResponse.input(el.id(), expectedType, correctAnswer));
            } else if ("YOUTUBE".equals(el.type()) && el.data() != null) {
                JsonNode data = el.data();
                String url = data.path("url").isTextual() ? data.path("url").asText() : null;
                String videoId = data.path("videoId").isTextual() ? data.path("videoId").asText() : null;
                String title = data.path("title").isTextual() ? data.path("title").asText() : null;
                nodes.add(ExportInlineNodeResponse.youtube(url, videoId, title));
            }
        }

        if (nodes.isEmpty()) {
            return List.of();
        }
        return List.of(ExportBlockChildResponse.paragraph(nodes));
    }

    /**
     * Тело задания, встроенного в урок (блок {@code QUESTION_REFERENCE}).
     * <p>
     * Для заданий с пропусками (INPUT / FILL_GAPS / FILL_IN_BLANKS) это
     * структурированный контент: текст задания и места ввода ({@code input}).
     * Для задания «Соберите предложение» (SENTENCE_BUILDER) структурированного
     * контента с пропусками нет: тело — набор слов, из которых ученик
     * составляет предложение.
     * <p>
     * Каноническое предложение задания «Соберите предложение» — это его
     * ОТВЕТ, поэтому оно не попадает в тело: ученику оно не показывается, а
     * учителю возвращается отдельным полем {@code answer}.
     */
    public static List<ExportBlockChildResponse> mapQuestionBody(
            QuestionVersionResponse version, ExportAudience audience) {
        if (SENTENCE_BUILDER_TYPE.equals(version.questionType())) {
            return mapSentenceBuilderBody(version);
        }

        List<ExportBlockChildResponse> body = mapInputContent(version.content(), audience);
        if (body.isEmpty()) {
            // Задание без структурированного содержимого (тип без пропусков или
            // устаревшая строка) — печатается обычный текст задания.
            body = mapPlainText(version.questionText());
        }
        return body;
    }

    /**
     * Тело задания «Соберите предложение» — набор слов.
     * <p>
     * Порядок слов в источнике — это и есть ответ задания, поэтому печатный
     * набор упорядочен по идентификатору слова: он не читается как готовое
     * предложение (так же, как интерактивная карточка перемешивает слова), но
     * остаётся воспроизводимым — повторный экспорт даёт тот же результат.
     * <p>
     * Если набора слов нет (задание опубликовано без слов — публикация не
     * проверяет содержимое задания «Соберите предложение»), тело остаётся
     * пустым: каноническое предложение (`question_text`) для этого типа — это
     * ОТВЕТ, и в тело оно не подставляется никогда (учителю оно возвращается
     * отдельным полем {@code answer}).
     */
    private static List<ExportBlockChildResponse> mapSentenceBuilderBody(QuestionVersionResponse version) {
        SentenceBuilderContent content = version.sentenceBuilderContent();
        if (content == null || content.tokens() == null || content.tokens().isEmpty()) {
            return List.of();
        }

        String wordBank = content.tokens().stream()
                .filter(token -> token != null && token.text() != null && !token.text().isBlank())
                .sorted(Comparator.comparing(SentenceToken::id))
                .map(SentenceToken::text)
                .collect(java.util.stream.Collectors.joining(WORD_SEPARATOR));

        if (wordBank.isBlank()) {
            return List.of();
        }
        return List.of(ExportBlockChildResponse.paragraph(
                List.of(ExportInlineNodeResponse.text(wordBank))));
    }

    /**
     * Осмысленное название задания (для заголовка в печати) или {@code null},
     * если авторское название бессмысленное (пустое или автосгенерированное
     * «Вопрос N») — тогда рендерер подставит название по типу задания.
     */
    public static String meaningfulTitle(QuestionVersionResponse version) {
        String title = version.title() == null ? "" : version.title().trim();
        if (title.isEmpty() || title.startsWith(AUTO_TITLE_PREFIX)) {
            return null;
        }
        String canonical = version.questionText() == null ? "" : version.questionText().trim();
        if (!canonical.isEmpty() && title.equals(canonical)) {
            // Название совпадает с каноническим предложением — это тоже ответ.
            return null;
        }
        return title;
    }
}
