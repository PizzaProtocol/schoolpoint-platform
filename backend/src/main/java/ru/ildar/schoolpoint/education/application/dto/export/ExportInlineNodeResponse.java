package ru.ildar.schoolpoint.education.application.dto.export;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import java.util.List;

@JsonInclude(JsonInclude.Include.NON_NULL)
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type", visible = true)
@JsonSubTypes({
        @JsonSubTypes.Type(value = ExportInlineNodeResponse.ExportTextInline.class, name = "text"),
        @JsonSubTypes.Type(value = ExportInlineNodeResponse.ExportLinkInline.class, name = "link"),
        @JsonSubTypes.Type(value = ExportInlineNodeResponse.ExportMathInline.class, name = "math"),
        @JsonSubTypes.Type(value = ExportInlineNodeResponse.ExportHighlightInline.class, name = "highlight"),
        @JsonSubTypes.Type(value = ExportInlineNodeResponse.ExportInputInline.class, name = "input"),
        @JsonSubTypes.Type(value = ExportInlineNodeResponse.ExportYoutubeInline.class, name = "youtube")
})
public sealed interface ExportInlineNodeResponse {

    record ExportTextInline(
            String type,
            String text,
            List<ExportInlineMark> marks
    ) implements ExportInlineNodeResponse {
        public ExportTextInline(String text, List<ExportInlineMark> marks) {
            this("text", text, marks);
        }
    }

    record ExportLinkInline(
            String type,
            String url,
            List<ExportInlineNodeResponse.ExportTextInline> children
    ) implements ExportInlineNodeResponse {
        public ExportLinkInline(String url, List<ExportInlineNodeResponse.ExportTextInline> children) {
            this("link", url, children);
        }
    }

    record ExportMathInline(
            String type,
            String latex
    ) implements ExportInlineNodeResponse {
        public ExportMathInline(String latex) {
            this("math", latex);
        }
    }

    record ExportHighlightInline(
            String type,
            String label,
            List<ExportInlineNodeResponse> children
    ) implements ExportInlineNodeResponse {
        public ExportHighlightInline(String label, List<ExportInlineNodeResponse> children) {
            this("highlight", label, children);
        }
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    @JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type", visible = true)
    @JsonSubTypes({
            @JsonSubTypes.Type(value = ExportInlineMark.SimpleMark.class, name = "simple"),
            @JsonSubTypes.Type(value = ExportInlineMark.TextColorMark.class, name = "textColor"),
            @JsonSubTypes.Type(value = ExportInlineMark.FontSizeMark.class, name = "fontSize")
    })
    sealed interface ExportInlineMark {

        record SimpleMark(String value) implements ExportInlineMark {}

        record TextColorMark(String type, String color) implements ExportInlineMark {
            public TextColorMark(String color) {
                this("textColor", color);
            }
        }

        record FontSizeMark(String type, int value) implements ExportInlineMark {
            public FontSizeMark(int value) {
                this("fontSize", value);
            }
        }
    }

    record ExportInputInline(
            String type,
            String inputId,
            String expectedType,
            @JsonInclude(JsonInclude.Include.NON_NULL) String correctAnswer
    ) implements ExportInlineNodeResponse {
        public ExportInputInline(String inputId, String expectedType, String correctAnswer) {
            this("input", inputId, expectedType, correctAnswer);
        }
    }

    /**
     * Safe print placeholder for a YouTube block in a question (no iframe;
     * the HTML/PDF renderer prints title + link/cover placeholder).
     */
    record ExportYoutubeInline(
            String type,
            @JsonInclude(JsonInclude.Include.NON_NULL) String url,
            @JsonInclude(JsonInclude.Include.NON_NULL) String videoId,
            @JsonInclude(JsonInclude.Include.NON_NULL) String title
    ) implements ExportInlineNodeResponse {
        public ExportYoutubeInline(String url, String videoId, String title) {
            this("youtube", url, videoId, title);
        }
    }

    static ExportInlineNodeResponse youtube(String url, String videoId, String title) {
        return new ExportYoutubeInline(url, videoId, title);
    }

    static ExportInlineNodeResponse text(String text) {
        return new ExportTextInline(text, null);
    }

    static ExportInlineNodeResponse text(String text, List<ExportInlineMark> marks) {
        return new ExportTextInline(text, marks);
    }

    static ExportInlineNodeResponse math(String latex) {
        return new ExportMathInline(latex);
    }

    static ExportInlineNodeResponse input(String inputId, String expectedType, String correctAnswer) {
        return new ExportInputInline(inputId, expectedType, correctAnswer);
    }
}
