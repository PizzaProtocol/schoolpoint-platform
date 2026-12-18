package ru.ildar.schoolpoint.education.application.dto.export;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import java.util.List;

@JsonInclude(JsonInclude.Include.NON_NULL)
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type", visible = true)
@JsonSubTypes({
        @JsonSubTypes.Type(value = ExportBlockChildResponse.ParagraphBlockChild.class, name = "paragraph"),
        @JsonSubTypes.Type(value = ExportBlockChildResponse.ListBlockChild.class, name = "list")
})
public sealed interface ExportBlockChildResponse {

    record ParagraphBlockChild(
            String type,
            List<ExportInlineNodeResponse> children
    ) implements ExportBlockChildResponse {
        public ParagraphBlockChild(List<ExportInlineNodeResponse> children) {
            this("paragraph", children);
        }
    }

    record ListBlockChild(
            String type,
            boolean ordered,
            List<ExportListItemResponse> items
    ) implements ExportBlockChildResponse {
        public ListBlockChild(boolean ordered, List<ExportListItemResponse> items) {
            this("list", ordered, items);
        }
    }

    record ExportListItemResponse(
            String type,
            List<ExportBlockChildResponse> children
    ) {
        public ExportListItemResponse(List<ExportBlockChildResponse> children) {
            this("list-item", children);
        }
    }

    static ExportBlockChildResponse paragraph(List<ExportInlineNodeResponse> children) {
        return new ParagraphBlockChild(children);
    }

    static ExportBlockChildResponse list(boolean ordered, List<ExportListItemResponse> items) {
        return new ListBlockChild(ordered, items);
    }
}