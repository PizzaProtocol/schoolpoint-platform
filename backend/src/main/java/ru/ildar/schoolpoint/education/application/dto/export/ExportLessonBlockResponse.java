package ru.ildar.schoolpoint.education.application.dto.export;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import java.util.List;

@JsonInclude(JsonInclude.Include.NON_NULL)
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type", visible = true)
@JsonSubTypes({
        @JsonSubTypes.Type(value = ExportLessonBlockResponse.TextBlock.class, name = "text"),
        @JsonSubTypes.Type(value = ExportLessonBlockResponse.HeadingBlock.class, name = "heading"),
        @JsonSubTypes.Type(value = ExportLessonBlockResponse.QuoteBlock.class, name = "quote"),
        @JsonSubTypes.Type(value = ExportLessonBlockResponse.CalloutBlock.class, name = "callout"),
        @JsonSubTypes.Type(value = ExportLessonBlockResponse.DividerBlock.class, name = "divider"),
        @JsonSubTypes.Type(value = ExportLessonBlockResponse.MathBlock.class, name = "math"),
        @JsonSubTypes.Type(value = ExportLessonBlockResponse.YoutubeBlock.class, name = "youtube"),
        @JsonSubTypes.Type(value = ExportLessonBlockResponse.ImageBlock.class, name = "image"),
        @JsonSubTypes.Type(value = ExportLessonBlockResponse.FileBlock.class, name = "file"),
        @JsonSubTypes.Type(value = ExportLessonBlockResponse.QuestionReferenceBlock.class, name = "questionReference")
})
public sealed interface ExportLessonBlockResponse {

    record TextBlock(
            String type,
            String id,
            List<ExportBlockChildResponse> children
    ) implements ExportLessonBlockResponse {
        public TextBlock(String id, List<ExportBlockChildResponse> children) {
            this("text", id, children);
        }
    }

    record HeadingBlock(
            String type,
            String id,
            int level,
            List<ExportInlineNodeResponse> children
    ) implements ExportLessonBlockResponse {
        public HeadingBlock(String id, int level, List<ExportInlineNodeResponse> children) {
            this("heading", id, level, children);
        }
    }

    record QuoteBlock(
            String type,
            String id,
            List<ExportBlockChildResponse> children
    ) implements ExportLessonBlockResponse {
        public QuoteBlock(String id, List<ExportBlockChildResponse> children) {
            this("quote", id, children);
        }
    }

    record CalloutBlock(
            String type,
            String id,
            String variant,
            String label,
            String iconDataUrl,
            List<ExportBlockChildResponse> children
    ) implements ExportLessonBlockResponse {
        public CalloutBlock(String id, String variant, String label, String iconDataUrl,
                            List<ExportBlockChildResponse> children) {
            this("callout", id, variant, label, iconDataUrl, children);
        }
    }

    record DividerBlock(
            String type,
            String id
    ) implements ExportLessonBlockResponse {
        public DividerBlock(String id) {
            this("divider", id);
        }
    }

    record MathBlock(
            String type,
            String id,
            String latex
    ) implements ExportLessonBlockResponse {
        public MathBlock(String id, String latex) {
            this("math", id, latex);
        }
    }

    record YoutubeBlock(
            String type,
            String id,
            String url,
            @JsonInclude(JsonInclude.Include.NON_NULL) String videoId
    ) implements ExportLessonBlockResponse {
        public YoutubeBlock(String id, String url, String videoId) {
            this("youtube", id, url, videoId);
        }
    }

    record ImageBlock(
            String type,
            String id,
            String src,
            @JsonInclude(JsonInclude.Include.NON_NULL) String alt,
            @JsonInclude(JsonInclude.Include.NON_NULL) String caption,
            @JsonInclude(JsonInclude.Include.NON_NULL) Integer width
    ) implements ExportLessonBlockResponse {
        public ImageBlock(String id, String src, String alt, String caption) {
            this("image", id, src, alt, caption, null);
        }

        public ImageBlock(String id, String src, String alt, String caption, Integer width) {
            this("image", id, src, alt, caption, width);
        }
    }

    record FileBlock(
            String type,
            String id,
            String title
    ) implements ExportLessonBlockResponse {
        public FileBlock(String id, String title) {
            this("file", id, title);
        }
    }

    /**
     * Печатное представление блока {@code QUESTION_REFERENCE} — задание из
     * банка вопросов, встроенное в урок.
     * <p>
     * {@code children} несёт тело задания в каноническом формате: обычные
     * текстовые узлы и узлы {@code input} (места для ввода ответа). В PDF
     * места ввода печатаются линиями (механизм {@code .answer-blank}), поэтому
     * интерактивность HTML-полей в печать не переносится, а локальные ответы
     * редактора сюда не попадают.
     * <p>
     * {@code questionType} — тип задания ({@code FILL_GAPS},
     * {@code SENTENCE_BUILDER}, …): по нему рендерер печатает название задания
     * и инструкцию. {@code title} — авторское название (только если оно
     * осмысленное, иначе рендерер использует название по типу).
     * {@code points} — доступные баллы. {@code answer} — эталонный ответ
     * (заполнители и «Соберите предложение»): присутствует ТОЛЬКО у аудитории
     * TEACHER, для STUDENT всегда {@code null}.
     */
    record QuestionReferenceBlock(
            String type,
            String id,
            String questionType,
            @JsonInclude(JsonInclude.Include.NON_NULL) String title,
            @JsonInclude(JsonInclude.Include.NON_NULL) Integer points,
            @JsonInclude(JsonInclude.Include.NON_NULL) String answer,
            List<ExportBlockChildResponse> children
    ) implements ExportLessonBlockResponse {
        public QuestionReferenceBlock(String id, String questionType, String title, Integer points,
                                      String answer, List<ExportBlockChildResponse> children) {
            this("questionReference", id, questionType, title, points, answer, children);
        }
    }
}
