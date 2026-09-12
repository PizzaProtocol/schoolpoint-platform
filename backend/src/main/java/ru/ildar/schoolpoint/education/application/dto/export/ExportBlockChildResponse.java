package ru.ildar.schoolpoint.education.application.dto.export;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import java.util.List;

@JsonInclude(JsonInclude.Include.NON_NULL)
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type", visible = true)
@JsonSubTypes({
        @JsonSubTypes.Type(value = ExportBlockChildResponse.ParagraphBlockChild.class, name = "paragraph")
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

    static ExportBlockChildResponse paragraph(List<ExportInlineNodeResponse> children) {
        return new ParagraphBlockChild(children);
    }
}
